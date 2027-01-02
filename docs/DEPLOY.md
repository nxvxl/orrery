# Deploying Orrery

Orrery deploys as **one container**: the Go API serves both `/api/v1/*` and the
built React PWA from the same origin. Mobile builds stay separate (Expo/EAS)
and point at the same public origin.

The recommended personal setup is:

- **Fly.io Free plan** for the bundled API + web container (one always-on
  256 MB Machine, roughly $2/month — comfortably inside the $5/month
  allowance).
- **Neon Free Postgres** for the database (1 GB storage, scale-to-zero).

## 1. Create the database (Neon)

1. Create a project at <https://console.neon.tech> with PostgreSQL 17.
2. Copy the **direct** connection string (the host without `-pooler`), for
   example:

   ```text
   postgresql://user:password@ep-xxxx.us-east-2.aws.neon.tech/orrery?sslmode=require
   ```

   Use the direct host rather than the pooled endpoint: the same URL is used by
   the migration release command and the API connection pool.

## 2. Configure Fly

1. Install `flyctl` and sign in: `fly auth login`.
2. In [`fly.toml`](../fly.toml), set a globally unique `app` name (for example
   `orrery-noval`) and pick the closest `primary_region` (`sin`, `iad`, `fra`,
   …). Match the Neon region where possible.
3. Create the app, store the database URL as a secret, and deploy:

   ```bash
   fly apps create your-app-name
   fly secrets set DATABASE_URL='postgresql://…@ep-xxxx.…neon.tech/orrery?sslmode=require'
   fly deploy
   ```

`fly deploy` builds the root [`Dockerfile`](../Dockerfile), which builds the web
PWA, embeds it into the Go binary, and runs `release_command = "/migrate up"`
before switching traffic to the new release. The root image uses `CMD ["/api"]`
(not `ENTRYPOINT`) so Fly can substitute `/migrate up` for the release machine
while normal Machines start `/api`.

Open `https://<your-app-name>.fly.dev`, register a user, and verify
`https://<your-app-name>.fly.dev/api/v1/health`.

### Environment notes

| Variable | Needed | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Set as a Fly secret; Neon direct connection string. |
| `APP_ENV` | in `fly.toml` | Must not be `development`, so the refresh cookie keeps `Secure`. |
| `PORT` | in `fly.toml` | Matches `internal_port = 8080`. |
| `CORS_ALLOWED_ORIGINS` | no | Same-origin web calls need no CORS entry. Set it only for additional browser origins (for example an Expo web build). |
| `TRUSTED_PROXIES` | optional | Set to Fly's proxy ranges if per-client rate limiting needs `X-Forwarded-For`; otherwise rate limiting keys on the proxy address. |

### Mobile

Point builds at the Fly origin so the app uses the deployed API:

```bash
EXPO_PUBLIC_API_BASE_URL=https://<your-app-name>.fly.dev npx expo ... # or EAS env var
```

Users can also change the server in-app from the sign-in screen. Native mobile
uses `X-Client-Type: mobile` body tokens, so it does not depend on cookies or
CORS.

## 3. Operations

- **Deploy updates:** `fly deploy` again from `master`. Migrations run
  automatically as the release command.
- **Logs:** `fly logs`.
- **Rollback:** `fly releases` then `fly deploy --image <previous-image>` or
  `fly releases rollback`; roll back the database only with a matching
  migration down (development/emergency only).
- **Single Machine:** `fly scale count 1 --yes` keeps one Machine running.
  Fly may create a second Machine for high availability on first deploy;
  scaling down keeps usage within the Free plan allowance.
- **Backups:** keep Neon point-in-time history enabled and take an occasional
  `pg_dump "$DATABASE_URL" > orrery-$(date +%F).sql` if you want an
  independent copy.
- **Free-plan limits:** Fly's Free plan includes a $5 monthly usage allowance
  (a card is required on the account); monitor usage in the Fly dashboard and
  upgrade only if you outgrow it. Neon Free includes 1 GB storage and monthly
  compute hours; a personal ledger uses very little.

## Local production check

Build the same bundled artifact locally:

```bash
make build   # builds web into apps/api/internal/webui/dist, then the API binary
# with apps/api/.env pointing at a local Postgres:
cd apps/api && set -a && source .env && set +a && ./bin/api
# open http://localhost:8080
```

Or test the container image directly:

```bash
docker build -t orrery --build-arg VERSION=0.1.0 .
docker run --rm -p 8080:8080 -e DATABASE_URL='postgres://orrery:orrery@host.docker.internal:5432/orrery?sslmode=disable' orrery
```

Run migrations against that database first with
`docker run --rm --entrypoint /migrate -e DATABASE_URL='…' orrery up`.
