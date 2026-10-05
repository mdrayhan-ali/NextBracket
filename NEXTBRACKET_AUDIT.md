# NextBracket project audit and implementation report

Audit date: 2026-10-05

## 1. Current architecture

- **Frontend:** 16 static pages in `Frontend/`, 17 stylesheets in `CSS/`, and 16 vanilla JavaScript files in `JS/`; no frontend framework. Existing logo, iconography, purple palette, typography, card system, and responsive app shell are reusable.
- **API:** NestJS REST API under `/v1` in `backend/src/`, with global validation and JWT/role guards.
- **Persistence:** PostgreSQL through Prisma; Redis for OTP/queue support. The schema models roles/enrollments, topics/dependencies, tasks/resources, roadmaps/plans, diagnostic/quick-check/mastery/final exams, projects/submissions, badges, certificates, notes, and activity.
- **AI:** Optional FastAPI/Groq service. The API has a reviewed question-pool path and deterministic effort calculation; AI should remain optional and non-authoritative.
- **Local orchestration:** Docker Compose defines PostgreSQL, Redis, AI, and backend. Checked-in Prisma migrations are deployed before seeding; the execution runner is configured separately.

## 2. Existing pages

`home`, `signup`, `login`, `verify`, `goal`, `goal-overview`, `assessment`, `result`, `roadmap`, `dashboard`, `learning`, `coding`, `project`, `achievements`, `certificate`, and `profile`.

The certificate verifier is a separate public page at `verify.html`.

## 3. Existing backend and API surface

Nest modules cover auth/profile, goals/target roles, curriculum, diagnostic/mastery exams, skill gaps, time commitment, roadmaps, daily plans, learning/notes, remediation, code execution, projects, achievements, certificates, dashboard, and AI usage. Current APIs include goal listing/details/selection, exam start/answer/complete/history, topic resources/notes, plans/task completion, roadmap generation/status/replanning, project submission/evaluation, achievements, certificate issuance/listing/public verification, and profile/dashboard.

## 4. Existing database and seed state

- PostgreSQL Prisma schema now has an initial baseline plus additive migrations for goal enrollment, personalized topic effort, quick checks, final goal/certificate lifecycle, and persisted remediation plans. Existing `db push` databases still require schema comparison/baselining before deployment.
- `TargetRole`, `Topic`, `RoleTopicMap`, dependencies, learning tasks/resources, roadmap/plans, exams/answers, projects/submissions, badges, certificates, notes, and events are modeled.
- The seed now maps a Backend Developer reference path (five core topics) and writes a reviewed question pool with per-topic diagnostic/mastery coverage; other unsupported goals remain hidden by the goal catalog API.
- Backend Developer has verified curated resources, learning/practice/check tasks, and a required project. The broader ML curriculum still has partial learning/resource/question coverage.
- A unique per-user/per-goal enrollment state is persisted. Final goal assessment uses the shared server-scored exam system; every project assigned to the goal is currently treated as required. Certificates have eligibility checks, idempotent issuance, and revocation state. A richer project-requirement model is still absent.

## 5. Reusable components

| Existing feature | Decision | Notes |
|---|---|---|
| Vanilla HTML/CSS/JS pages, NextBracket brand and assets | **REUSE** | Preserve page structure, colors, logo, navigation, and useful responsive layouts. |
| NestJS module structure, DTO validation, Prisma and Redis wiring | **REUSE / REFACTOR** | Extend existing modules and establish production-safe auth, migrations, and lifecycle rules. |
| Goal catalog, topic/dependency graph, effort estimates | **REUSE / REFACTOR** | Keep data-driven; complete one Backend Developer reference curriculum and retain other roles as incomplete until supported. |
| Diagnostic/mastery exam tables and server grading | **REUSE / REFACTOR** | Preserve attempts and hidden answers; fix answer update/idempotency behavior, secure delivery, and mastery eligibility. |
| Roadmap, daily plan, resource and note UI/API | **REUSE / REFACTOR** | Replace topic-only progress assumptions with task/practice/mastery gates and adaptive planning. |
| Public certificate verifier | **REUSE / REFACTOR** | Keep public route/page; add revocation state and minimal response contract. |
| Code Sandbox UI | **REUSE** | Keep editor and language selector; replace execution transport and hide tests/expected outputs. |
| Existing public Piston integration | **REPLACE** | It returns 401 in the current environment and accepts caller-supplied test cases/expected output. Never run untrusted code in NestJS. |
| Browser token fragment and storage transport | **REPLACE** | Use HttpOnly access/refresh cookies plus CSRF protection; selected by user. |
| Legacy `/v1/target-role` aliases and certificate `/issue` route | **DEPRECATE** | Keep compatibility only while frontend migrates to canonical endpoints. |
| Unused prototype UI/files | **DELETE** | None identified for immediate deletion; avoid removing useful pages. |

## 6. Missing, incomplete, or broken features

The following items are the initial audit gap snapshot; see Section 15 for changes completed afterward and remaining work.

1. **Auth/session:** access tokens are stored in session storage, refresh tokens in local storage, and Google OAuth returns tokens in URL fragments. Logout only reports success; JWT strategy has a `"secret"` fallback. Cookie/CSRF session handling and `/auth/session` are absent.
2. **Goal flow:** goal selection updates `Profile.currentTargetRoleId` but creates no enrollment/history; the selected goal reaches the overview through session storage. Only ML has mapped curriculum.
3. **Diagnostic:** answers and attempts persist and correct answers are not returned, but duplicate answers are ignored rather than updated. Diagnostic results are skill/topic-based only where the question bank covers the topic; diagnostic completion currently permits unanswered questions.
4. **Learning/quick checks:** the Learning page loads topic resources and notes, but seed coverage is partial, practice completion is a self-reported daily-plan tick, and the UI can show “No theory content available yet.” There is no independent quick-quiz workflow.
5. **Mastery/remediation:** the current schema exposes only `LOCKED`, `IN_PROGRESS`, and `MASTERED`; mastery depends on daily-plan task counts and passes can unlock topics. Remediation returns suggested in-memory tasks rather than a persisted plan; failures are tracked, but detailed subtopic diagnosis/retry UX is missing.
6. **Roadmap/commitment:** effort calculation is deterministic, but the frontend computes estimates locally, custom commitment/date persistence is incomplete, and replan uses full seed hours rather than remaining personalized effort/observed pace.
7. **Code execution:** public Piston calls are made directly by NestJS; caller-supplied tests and expected output are reflected in results. No isolated execution service/resource limits exist.
8. **Projects:** API supports catalog, submissions, and admin evaluation, but only an ML capstone is seeded; project status/metadata and UI fields do not align fully with the schema. Project completion is not part of goal eligibility.
9. **Achievements:** backend criteria support only a few simple cases, evaluation is an exposed mutation, and issuing based on final goal/project requirements is incomplete.
10. **Certificates:** issuance verifies core topic mastery but not final assessment or required projects. There is no revocation state, final eligibility checklist, canonical ID format, or generation idempotency constraint; the public route already avoids exposing email/private history.
11. **Security/configuration:** no Helmet, general rate limiting, CSRF defense, cookie session, or explicit code-execution isolation. Development secret fallbacks exist; Compose runs schema push and requires the AI API key even for the core platform.
12. **Testing:** `npm run build`, Prisma validation, and lint pass (lint reports unused-code warnings). Unit test command finds no tests. E2E smoke test fails because configured PostgreSQL database `nextbracket` does not exist.
13. **Navigation/frontend reliability:** most internal links are relative, but auth-related token handling is repeated across pages; frontend-generated HTML uses API/user content in `innerHTML` in several places, requiring safe text rendering/escaping.

## 7. Files/components to modify

- **Frontend:** `Frontend/*.html`, `CSS/*.css`, `JS/api.js`, `JS/router.js`, and the page scripts for auth, goals, assessment/results, roadmap, dashboard, learning, coding, projects, achievements, certificates, and profile. Preserve existing layout and update only affected flows/styles.
- **Backend:** `backend/src/main.ts`, auth strategy/service/controller/DTOs, relevant feature controllers/services/DTOs, Prisma module/schema/seed, `backend/package.json`, Dockerfiles, and `docker-compose.yml`.
- **Tests/docs:** `backend/test/`, Vitest configuration, and this audit report.

## 8. Files/components to create or finish

- Deploy and validate the checked-in migrations against a dedicated test database; complete the persisted remediation and project-requirement data needed for a richer reference path.
- Provision the separately deployed isolated code-runner service and verify its execution/resource-limit contract.
- Add focused integration/E2E coverage against the seeded Backend Developer path.
- Complete affected frontend pages using existing vanilla JS/API patterns; do not add a framework.

## 9. Files/components to deprecate or delete

- **Deprecate:** `/v1/target-role` in favor of `/v1/goals`; `/v1/certificates/issue` in favor of `POST /v1/certificates`; session/local storage tokens and URL-fragment token parsing.
- **Replace:** Piston implementation and `db push` deployment behavior.
- **Delete:** no existing UI or source files selected for immediate deletion. Remove obsolete code only after all callers have migrated and compatibility has been checked.

## 10. Database migration plan

1. Add checked-in Prisma migration history and migrate existing schema/data without destructive reset; update Compose/deployment to run `prisma migrate deploy`.
2. Keep existing entities where sound. Add only state needed for enrollment/history, durable learning/practice completion, final assessment, remediation, project requirements/submission history, certificate revocation, and idempotent operations.
3. Seed a coherent reference goal with verified URLs and coverage across the full unit loop; do not mark incomplete goals complete.
4. Retain old assessment/project/certificate attempts and enforce appropriate unique constraints/transactions for retries and duplicate issuance.

## 11. API implementation plan

1. Secure cookie auth/session, logout/revocation, CSRF, and consistent public/private route policy.
2. Canonical goal enrollment/overview, diagnostic session/answers/completion/result, skill gap, deterministic effort, and persisted time commitment/deadline feasibility.
3. Adaptive roadmap/daily plan, learning resources/tasks/practice/quick checks/notes, then mastery/remediation/retry/unlock.
4. Isolated code-runner integration, project catalog/submission/review, final assessment, backend-issued achievements, certificate eligibility/generation/revocation, and privacy-safe public verification.
5. Keep AI optional and schema-validated; it must not control authoritative scoring/progression/eligibility.

## 12. Frontend integration plan

- Keep the existing static pages and shared visual identity.
- Replace browser storage as an authority with credentialed API calls and server-checked session state.
- Render loading, empty, success, and error states from persisted API responses; do not manufacture progress/success on failures.
- Integrate the complete goal → diagnostic → effort/commitment → roadmap → learning/practice/quick check → mastery/remediation/retry → project/final assessment → achievement/certificate/verifier path.
- Preserve public verification without login and expose only certificate-safe fields.

## 13. Testing plan

- Unit: effort and duration, answer grading/update, mastery eligibility/unlock, remediation selection, project requirements, achievement idempotency, certificate eligibility/idempotency/revocation, and safe verifier output.
- Integration: auth cookies/CSRF, goal enrollment, exam history, task/practice completion, roadmap, project workflow, and public certificate verification.
- E2E: seeded Backend Developer reference path from registration and verification to certificate verification, including a mastery fail → remediation → retry branch.
- Validate build, lint, Prisma schema/migrations, and targeted tests. E2E requires a provisioned test database; never reset a shared or developer database without explicit approval.

## 14. Implementation order and decisions

Implement foundation/auth/migrations first, then goal/diagnostic/planning, adaptive learning, mastery/remediation/projects, completion/certificates, and full frontend/E2E integration. Use PostgreSQL/Prisma, retain Redis for ephemeral support, and use HttpOnly access/refresh cookies with CSRF protection. Keep user-code execution in a separate bounded, network-restricted sandbox; if a defensible runner cannot be configured, report it unavailable rather than falling back to an unsafe public executor.

## 15. Implementation status at this checkpoint

The baseline observations above are retained for audit traceability; the following records changes made after that initial inspection:

- Auth now uses HttpOnly access/refresh cookies, CSRF validation, token-version invalidation on logout, no browser token storage/URL-fragment parsing, a configured JWT secret, and conditional Google sign-in. Helmet and rate limiting were added.
- Versioned Prisma migrations exist; Compose runs `migrate deploy`. `GoalEnrollment` now records a user's selection and progression state, and selection plus profile update are transactional. Diagnostic completion advances the enrollment to planning; roadmap generation advances it to active.
- The seeded Backend Developer goal now has five core curriculum topics, dependency edges, learning/practice/quick-check tasks, vetted resource URLs, ten reviewed questions per core topic, a production-style project, and a badge definition. The seed refreshes existing records rather than suppressing errors. Goal listing/details/selection reject unsupported curricula. On the isolated local demo database, all six migrations were applied and the seed ran twice successfully.
- Goal overview now renders server-provided effort, curriculum, and project descriptions using text nodes. Profile responses omit password hashes, provider IDs, and token-version data; profile updates can no longer bypass the goal-selection endpoint.
- Assessment answer updates and completion behavior are idempotent; deadline feasibility and effort display are server-driven. Daily task completion now uses a transaction and a pending-state conditional update so retries do not double-count learning time or activity.
- Quick checks now use reviewed server-scored questions, persist attempts separately from mastery, and can complete their scheduled task; quiz completion alone does not unlock a topic. Mastery uses the topic's configured threshold and prerequisite state.
- Failed mastery attempts can create an idempotently persisted, topic-focused remediation plan with reviewed resources/practice activities. Task completion is stored, and the backend blocks a mastery retry until all tasks in the latest plan are completed. The learner sees and completes the plan in the Learning workspace. These checklist steps remain self-reported; granular subtopic diagnosis and verifiable practice submissions are not yet implemented.
- Final goal assessment is available only after core topics are mastered and every role project has a latest approved submission. A pass rechecks those gates, marks the enrollment mastered, and issues the matching badge. Certificate eligibility/generation rechecks requirements, uses a unique user/goal constraint, and exposes VALID/REVOKED/NOT_FOUND through a privacy-safe public verifier.
- The NestJS process no longer calls public Piston or accepts caller-provided tests. The local Compose stack now has an authenticated runner for Python, JavaScript, Java, and C++, with per-run containers, disabled networking, read-only root filesystems, non-root execution, resource/time limits, and temporary filesystems. All four languages and timeout handling were exercised. The runner mounts the host Docker socket and is explicitly local-only; production requires an independently isolated execution boundary and further threat review.
- VPS production deployment files now include a private-by-default Compose stack, Caddy HTTPS/static serving/API proxy, non-root/read-only backend container, health check, a one-shot migration/seed release image, and shared read-only curated question data. Production startup requires an HTTPS origin, JWT secret, and SMTP values; cookies are secure in production. A Redis-backed general API limit and stricter code-execution limit are enabled. Domain and real secrets are intentionally not committed.
- The frontend proxy mounts `Frontend/`, `CSS/`, `JS/`, and `images/` at the paths expected by existing relative URLs. Both Caddyfiles now route API requests before the static SPA fallback. Production API and release images build; Caddyfile validation passes; local Compose syntax validates. The Node 22 lockfile was synchronized after clean image builds exposed npm lock drift.
- Nodemailer and Firebase Admin were upgraded to patched current major versions; Firebase Admin usage was migrated to modular imports. Backend build, 28 unit tests, Prisma validation, and frontend JavaScript syntax checks pass. Lint exits successfully with existing warnings.
- `npm audit --omit=dev` still reports 5 runtime dependency findings (3 high, 2 moderate), largely Prisma CLI/config transitively present through Prisma Client, plus Google request dependencies. The safe audit fix proposes a Prisma version downgrade/major change; further compatibility work is required.
- A loopback-only Mac demo stack runs the backend, isolated PostgreSQL/Redis, Mailpit, sandbox runner, Prometheus, and PostgreSQL/Redis exporters. The full API E2E exercises signup/OTP/login, goal enrollment, code execution, 20-question diagnostic, effort/roadmap, topic learning and quick checks, all five mastery gates, failed-mastery remediation/retry, project submission/reviewer approval, final assessment, badge/goal mastery, certificate issuance, and public verification. It asserts correct answers are not delivered to the learner API. The test creates synthetic accounts and completion records in the local demo database.
- A custom-format PostgreSQL backup was restored into a uniquely named temporary database; restored Backend Developer seed data was verified and the drill database was dropped. Prometheus health, backend readiness, PostgreSQL exporter, Redis exporter, and alert-rule evaluation were checked; all scrape targets were UP and no active alert was firing. There is no Alertmanager/notification delivery route.
- The local stack is verified, but the service is **not production-ready or ready for public launch**: no production domain/VPS, separate runner trust boundary, off-host encrypted/scheduled backups, alert delivery, production dependency remediation, or full release rehearsal has been provided or completed.

### Remaining high-priority work

- Replace self-reported practice/remediation checklist completion with persisted, verifiable practice attempts and add granular subtopic diagnostics.
- Make roadmap generation/replanning fully transactional and capacity/observed-pace aware.
- Add explicit project requirements/evaluation criteria and harden submission history/idempotency.
- Add focused coverage for certificate revocation and any remaining failure paths not exercised by the full local API E2E.
- Finish frontend integration/accessibility/security review across every page; current E2E is API-level and does not replace visual/browser accessibility testing.
- Provision a separately isolated production execution service and review its threat boundary.
- Finish real VPS/domain/DNS/SMTP configuration, production dependency remediation, off-host encrypted/scheduled backups, alert notification routing, and a complete production release rehearsal before launch.
