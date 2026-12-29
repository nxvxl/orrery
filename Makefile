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

.PHONY: help setup db-up db-down db-migrate db-rollback api web build test lint clean

help: ## List available commands
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(firstword $(MAKEFILE_LIST)) \
		| awk 'BEGIN { FS = ":.*?## " }; { printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2 }'

setup: ## Create env files and install web dependencies
	@[ -f .env ] || { cp .env.example .env && echo "Created .env"; }
	@[ -f apps/api/.env ] || { cp apps/api/.env.example apps/api/.env && echo "Created apps/api/.env"; }
	@[ -f apps/web/.env.local ] || { cp apps/web/.env.example apps/web/.env.local && echo "Created apps/web/.env.local"; }
	cd apps/web && npm install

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
		cd apps/api && go run ./cmd/api

web: ## Run the web app
	cd apps/web && npm run dev

build: ## Build production artifacts
	cd apps/api && CGO_ENABLED=0 go build -trimpath -o bin/api ./cmd/api
	cd apps/api && CGO_ENABLED=0 go build -trimpath -o bin/migrate ./cmd/migrate
	cd apps/web && npm run build

test: ## Run backend and frontend tests
	cd apps/api && go test ./...
	cd apps/web && npm test

lint: ## Run Go vet and frontend lint
	cd apps/api && go vet ./...
	cd apps/web && npm run lint

clean: ## Remove build artifacts
	rm -rf apps/api/bin apps/web/dist apps/web/dev-dist
