# VPS deployment

This is a Docker Compose deployment template for a **new, empty PostgreSQL volume**. It is not safe to point the initial migration at a database previously created with `prisma db push` without a reviewed backup and migration baseline.

## MacBook local demo

The MacBook setup is for local development/testing only; it is not a public, always-on production server. The development Compose project uses its own `nextbracket-local-demo` database/cache volumes and binds web/database ports to loopback only. It does not touch any existing PostgreSQL database.

From the project root:

```sh
docker compose -f docker-compose.dev.yml --profile sandbox-build build sandbox-image
docker compose -f docker-compose.dev.yml run --build --rm release
docker compose -f docker-compose.dev.yml up -d --build backend ai-service caddy prometheus
```

This starts the loopback-only site/API, PostgreSQL, Redis, Mailpit, the code runner and its sandbox image, Prometheus, and database/cache exporters. Open `http://localhost:8080` or `http://localhost:8765`; both use the same Caddy API proxy. Verification mail is captured at `http://localhost:8025`, and local metrics/alerts are visible at `http://localhost:9090`. Prometheus evaluates the checked-in rules, but no alert notification route is configured.

The runner is for this local demo only. It controls the host Docker daemon through its socket; do not expose it to untrusted users or deploy it as a production isolation boundary. Production code execution needs a separately isolated, authenticated runner.

Run the complete local API journey with Node 22+ and the stack running:

```sh
node scripts/e2e-learning-journey.mjs
```

It creates a verified learner and a synthetic local ADMIN reviewer, completes the Backend Developer curriculum including a mastery failure/remediation/retry, approves the project, issues a certificate, and verifies it publicly. The test's answer oracle reads the local database directly; correct answers are still excluded from API question delivery. Test records remain in the local demo database and can be removed when no longer needed.

Create and exercise a local PostgreSQL backup without touching any other Compose project:

```sh
COMPOSE_FILE=docker-compose.dev.yml bash scripts/backup-postgres.sh ./backups
COMPOSE_FILE=docker-compose.dev.yml bash scripts/restore-drill.sh ./backups/nextbracket-YYYYMMDDTHHMMSSZ.dump
```

The restore drill creates a uniquely named temporary database in the local demo PostgreSQL container, checks restored seed data, and drops only that temporary database. These local scripts do not provide off-host storage, encryption-at-rest, scheduling, or production disaster recovery. Stop the local demo with `docker compose -f docker-compose.dev.yml down`; this preserves its isolated volumes.

## Required before launch

- A VPS with Docker Engine and the Compose plugin, a stable public IP, and inbound TCP ports 80/443 allowed through both the VPS firewall and provider firewall.
- A domain whose DNS A/AAAA records point to the VPS. Caddy obtains and renews TLS certificates automatically; do not publish the site over plain HTTP.
- A private root `.env` file copied from `.env.example`, with a unique URL-safe database password, a randomly generated JWT secret, the real HTTPS frontend origin and OAuth callback (if OAuth is enabled), and SMTP credentials. For Gmail, use an app password. Never send secrets in chat or commit `.env`.
- A separately operated, independently isolated code-execution runner with a reviewed isolation contract before enabling code execution. The local Docker-socket runner is not safe to expose in production.
- A tested off-host backup and restore process for PostgreSQL and persistent files.

Create `.env` on the VPS, fill in the real domain and secrets, and restrict access (`chmod 600 .env`). Configure matching A/AAAA records and firewall rules before starting Caddy.

## First deployment

From the project root, first build and start only PostgreSQL and Redis:

```sh
docker compose up -d postgres redis
```

For a **new empty database volume only**, run the one-time release job. It applies checked-in migrations and seeds the reviewed content/question pool:

```sh
docker compose --profile release run --build --rm release
```

Then start the API, AI helper, and HTTPS frontend/reverse proxy:

```sh
docker compose up -d --build backend ai-service caddy
docker compose ps
```

Verify the public HTTPS homepage, `/v1/auth/csrf`, email verification delivery, login/session refresh/logout, and the certificate verification page. Monitor container health and logs; do not paste logs containing personal data or secrets into tickets.

For updates, take and verify a database backup first, build the new image, run the release job, then recreate services:

```sh
docker compose --profile release run --build --rm release
docker compose up -d --build backend ai-service caddy
```

Review schema changes and migration SQL before every production release. The first migration is a baseline intended for a new database; never run it against an existing unbaselined schema.

## Operational requirements

- Keep Postgres and Redis unexposed to the public internet; only Caddy publishes ports.
- Store backups off the VPS, encrypt them, restrict access, and perform scheduled restore drills into a separate disposable database/volume.
- Deploy and verify production monitoring, notification routing, alert delivery, and log retention. The local Prometheus/exporter stack is a starting point, not production alerting.
- Use a separately provisioned, authenticated code runner with CPU, memory, wall-time, process, filesystem, and network limits. Keep hidden tests and expected output server-side.
- Rotate DB, JWT, SMTP, OAuth, and runner secrets using a planned deployment. Do not put secrets in source, image layers, shell history, or public issue reports.
- Keep the project’s production `.env` private and excluded from version control.

## Current launch blockers

No production domain/DNS or VPS has been supplied. The full learning-to-certificate E2E, local runner, local backup/restore drill, and local Prometheus scraping have been exercised, but production-grade runner isolation, off-host backups, alert notification delivery, dependency remediation, and a production release rehearsal remain outstanding. The local stack does not certify a public production launch.
