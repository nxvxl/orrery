# syntax=docker/dockerfile:1

# Build the React PWA first so it can be embedded into the Go API binary.
FROM node:24-bookworm-slim AS web

WORKDIR /src

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/mobile/package.json apps/mobile/package.json
COPY packages/api-client/package.json packages/api-client/package.json

RUN npm ci --workspace @orrery/web --include-workspace-root

COPY apps/web apps/web
COPY packages/api-client packages/api-client

ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run web:build

# Build the API with the web dist baked in via go:embed.
FROM golang:1.27-alpine AS build

WORKDIR /src

COPY apps/api/go.mod apps/api/go.sum ./
RUN go mod download

COPY apps/api/ ./
COPY --from=web /src/apps/web/dist ./internal/webui/dist/

ARG VERSION=dev
RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags="-s -w -X main.version=${VERSION}" \
    -o /out/api \
    ./cmd/api
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate

FROM gcr.io/distroless/static-debian12:nonroot

COPY --from=build /out/api /api
# Run before each deployment: /migrate up (the Fly release_command does this).
COPY --from=build /out/migrate /migrate

ENV APP_ENV=production

EXPOSE 8080

USER nonroot:nonroot
# Use CMD rather than ENTRYPOINT so Fly's release_command can replace it with
# `/migrate up` while normal runs still start the API.
CMD ["/api"]
