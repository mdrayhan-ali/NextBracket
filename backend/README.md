# NextBracket backend

NestJS REST API for the static HTML/CSS/vanilla-JavaScript learning platform.
The API uses PostgreSQL through Prisma and Redis for OTP storage and rate
limits. The separate FastAPI service is optional; assessment, effort, and
progress rules remain authoritative in the backend.

## Current API areas

- Authentication, profile, goal catalog/selection, curriculum and skill-gap
- Diagnostic/mastery exams, roadmap and daily plan
- Learning resources/notes, projects and submissions
- Dashboard, achievements, certificates and public certificate verification
- Code execution via a separately deployed isolated runner

## Local development

1. Start PostgreSQL and Redis, then copy `.env.example` to `.env`.
2. Set a unique `JWT_SECRET` with at least 32 characters, `DATABASE_URL`,
   `REDIS_URL`, and the frontend origin. Google OAuth and email delivery are
   optional; Google sign-in is disabled unless all OAuth configuration is set.
3. Install dependencies and generate the Prisma client:

   ```bash
   npm ci
   npm run prisma:generate
   ```

4. For a new database, apply checked-in migrations and seed the curriculum:

   ```bash
   npx prisma migrate deploy
   npm run seed
   ```

5. Start the API:

   ```bash
   npm run start:dev
   ```

The Docker Compose backend applies migrations and runs the idempotent seed
before starting the API. It no longer uses `prisma db push`.

### Existing databases

The project previously used `prisma db push` and has no recorded migration
history. Back up an existing database and verify its schema before using
`migrate deploy`. Do not mark the initial migration as applied until the schema
has been compared and reconciled; do not reset a database to make migrations
pass. New Compose volumes can apply the initial migration normally.

## Session and security behavior

- Access and refresh JWTs are HttpOnly, SameSite cookies; production cookies
  are Secure. Unsafe API methods require a double-submit CSRF token obtained
  from `GET /v1/auth/csrf`.
- `POST /v1/auth/logout` increments the user's token version and clears the
  cookies, invalidating existing access and refresh tokens.
- JWT signing requires a configured secret of at least 32 characters. No
  frontend code receives or persists auth tokens.
- Helmet response headers and DTO validation are enabled. CORS is restricted
  to the configured frontend origin.
- The API never executes learner code in its own process and does not call the
  public Piston endpoint. Configure `CODE_EXECUTION_SERVICE_URL` and, when
  supported by the runner, `CODE_EXECUTION_SERVICE_TOKEN`. The runner must
  enforce CPU, memory, process, filesystem, network, and wall-clock limits.
  Its `POST /v1/execute` contract accepts `{ language, source, timeoutMs }`
  and returns `{ stdout, stderr, exitCode, timedOut }`. The API fails closed
  when the runner is unavailable or unconfigured; it never accepts caller-
  supplied test cases or returns hidden tests.

## Commands and verification

```bash
npm run build
npm run lint
npm test
npm run test:e2e
npx prisma validate --schema prisma/schema.prisma
```

E2E tests require a provisioned test PostgreSQL database. The test must not
reset or mutate a shared developer database.
