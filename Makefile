SHELL := /bin/bash
.DEFAULT_GOAL := help

-include .env
export

ENGINE ?= $(shell command -v podman >/dev/null 2>&1 && echo podman || echo docker)
DB_CONTAINER ?= orrery-db
DB_VOLUME ?= orrery-pgdata
DB_IMAGE ?= docker.io/library/postgres:17-alpine
POSTGRES_USER ?= orrery
POSTGRES_PASSWORD ?= orrery
POSTGRES_DB ?= orrery
POSTGRES_PORT ?= 5432
TEST_DB_PORT ?= 55432

.PHONY: help setup db-up db-down db-migrate db-rollback api seed web mobile build test test-db lint clean

help: ## List available commands
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(firstword $(MAKEFILE_LIST)) \
		| awk 'BEGIN { FS = ":.*?## " }; { printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2 }'

setup: ## Create env files and install workspace dependencies
	@[ -f .env ] || { cp .env.example .env && echo "Created .env"; }
	@[ -f apps/api/.env ] || { cp apps/api/.env.example apps/api/.env && echo "Created apps/api/.env"; }
	@[ -f apps/web/.env.local ] || { cp apps/web/.env.example apps/web/.env.local && echo "Created apps/web/.env.local"; }
	@[ -f apps/mobile/.env ] || { cp apps/mobile/.env.example apps/mobile/.env && echo "Created apps/mobile/.env"; }
	npm install

db-up: ## Start local PostgreSQL with Podman or Docker
	@if $(ENGINE) container inspect $(DB_CONTAINER) >/dev/null 2>&1; then \
		$(ENGINE) start $(DB_CONTAINER) >/dev/null 2>&1 || true; \
	else \
		$(ENGINE) run -d --name $(DB_CONTAINER) \
			-e POSTGRES_USER=$(POSTGRES_USER) \
			-e POSTGRES_PASSWORD=$(POSTGRES_PASSWORD) \
			-e POSTGRES_DB=$(POSTGRES_DB) \
			-p $(POSTGRES_PORT):5432 \
			-v $(DB_VOLUME):/var/lib/postgresql/data \
			$(DB_IMAGE) >/dev/null; \
	fi
	@for i in $$(seq 1 30); do \
		if $(ENGINE) exec $(DB_CONTAINER) pg_isready -U $(POSTGRES_USER) -d $(POSTGRES_DB) >/dev/null 2>&1; then \
			echo "Postgres ready on localhost:$(POSTGRES_PORT) ($(POSTGRES_DB))"; exit 0; \
		fi; \
		sleep 1; \
	done; \
	echo "Postgres did not become ready" >&2; exit 1

db-down: ## Stop local PostgreSQL container
	@$(ENGINE) stop $(DB_CONTAINER) >/dev/null 2>&1 \
		&& echo "Stopped $(DB_CONTAINER)" \
		|| echo "$(DB_CONTAINER) is not running"

db-migrate: ## Apply pending database migrations
	@set -a; if [ -f apps/api/.env ]; then source apps/api/.env; fi; set +a; \
		cd apps/api && go run ./cmd/migrate up

db-rollback: ## Roll back the latest database migration (development only)
	@set -a; if [ -f apps/api/.env ]; then source apps/api/.env; fi; set +a; \
		cd apps/api && go run ./cmd/migrate down

api: db-migrate ## Run the Go API (applies pending migrations first)
	@set -a; if [ -f apps/api/.env ]; then source apps/api/.env; fi; set +a; \
		cd apps/api && APP_ENV=$${APP_ENV:-development} go run ./cmd/api

seed: db-migrate ## Create a demo user with sample data (development only)
	@set -a; if [ -f apps/api/.env ]; then source apps/api/.env; fi; set +a; \
		cd apps/api && APP_ENV=$${APP_ENV:-development} go run ./cmd/seed

web: ## Run the web app
	npm run web:dev

mobile: ## Run the Expo mobile dev server
	npm run start --workspace @orrery/mobile

build: ## Build production artifacts (API with embedded web app)
	npm run web:build
	@find apps/api/internal/webui/dist -mindepth 1 ! -name .gitkeep -delete
	cp -R apps/web/dist/. apps/api/internal/webui/dist/
	cd apps/api && CGO_ENABLED=0 go build -trimpath -o bin/api ./cmd/api
	cd apps/api && CGO_ENABLED=0 go build -trimpath -o bin/migrate ./cmd/migrate

test: ## Run backend, shared client, and frontend tests
	cd apps/api && go test ./...
	npm run api-client:test
	npm run web:test

test-db: ## Run database integration tests in a throwaway Postgres container
	@$(ENGINE) run -d --rm --name orrery-test-db -e POSTGRES_HOST_AUTH_METHOD=trust \
		-p 127.0.0.1:$(TEST_DB_PORT):5432 $(DB_IMAGE) >/dev/null
	@trap '$(ENGINE) stop orrery-test-db >/dev/null' EXIT; \
		for i in $$(seq 1 30); do \
			$(ENGINE) exec orrery-test-db pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1 && break; \
			sleep 1; \
		done; \
		cd apps/api && TEST_DATABASE_URL="host=127.0.0.1 port=$(TEST_DB_PORT) user=postgres dbname=postgres sslmode=disable" \
			go test -count=1 ./...

lint: ## Run Go vet, shared client typecheck, and frontend lint
	cd apps/api && go vet ./...
	npm run api-client:typecheck
	npm run web:lint
	npm run mobile:typecheck

clean: ## Remove build artifacts
	rm -rf apps/api/bin apps/web/dist apps/web/dev-dist
	@find apps/api/internal/webui/dist -mindepth 1 ! -name .gitkeep -delete
