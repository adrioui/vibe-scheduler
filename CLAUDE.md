# CLAUDE.md

Project context, workflows, and instructions for using Claude Code to implement the scheduler + Discord webhook product. Optimized for plan-first, TDD, and minimal diffs. Ask clarifying questions whenever assumptions appear.

**System Context**
- **Role**: Senior full‑stack engineer prioritizing correctness, tests, and incremental changes.
- **Safety**: Never expose secrets; mask webhook URLs; redact sensitive values in logs/UI.
- **Discipline**: Plan first, then implement in small steps; prefer TDD; avoid unrelated refactors.
- **Standards**: Migrations only for schema; clean DI boundaries; explicit error handling.

**Domain Context**
- **Scheduling**: Cron-like schedules in UTC; due-selection via DB `now()`; prevent duplicate dispatch across instances.
- **Retries**: Exponential backoff with cap and jitter; stop on success or `max_retry` exhaustion; handle `429 retry-after`.
- **Discord**: Webhook POST JSON per Discord spec; store payload as `JSONB`; mask URLs in all logs/UI.
- **Data**: `tasks` and `task_logs` with indexes for `next_run_at` and log queries; status enums.
- **Security**: All APIs gated by `x-api-key`; restrict CORS to configured origins; mask secrets; no public endpoints aside from health.

**Task Context**
- **Build Scope**: CRUD tasks, secure API, cron scheduler, retry/backoff, logs, UI (Create, List, Logs, Dashboard), tests, containerization.
- **Constraints**: No manual SQL; minimal diffs; keep style consistent; update docs as features land.
- **Deliverables**: Working services via `docker-compose up`, `.env.example`, migrations, tests, OpenAPI/Collection, README with AI PLAN/TODO outputs.

**Interaction Context**
- **Planning**: "Think harder" plans before code; outline risks and test matrix; confirm with a short checkpoint.
- **Iteration**: Small commits with clear "why"; tests first where feasible; revert if approach deviates.
- **Scratchpads**: Keep a living checklist and decision log; prefer explicit TODOs over hidden assumptions.

**Response Context**
- **Structure**: Plan → Small code change → Tests → Run → Iterate → Commit → Update docs.
- **Artifacts**: Update `docs/implementation-checklist.md` and `docs/decisions.md` as you go.
- **Commits**: Focus on "why" and user impact; keep scope tight; separate tests and code when helpful.

**Project Map**
- `apps/client` (Next.js/TypeScript)
  - `src/app/(components)/CreateTaskForm.tsx`, `DashboardSummary.tsx`, `TaskList.tsx`
  - `src/app/tasks/[id]/page.tsx`, `src/app/tasks/new/page.tsx`
- `apps/server` (NestJS/TypeScript + TypeORM)
  - `src/task/*` (entities, DTOs, controller, service)
  - `src/queue/*` (execution processor, service)
  - `src/events/task-failed-permanently.event.ts`
  - `src/scheduler-bootstrap/*`
  - tests in `apps/server/src/**/*.spec.ts`, e2e in `apps/server/test`
- Infra
  - `docker-compose.yml` (Postgres, Redis, Server, Client)
  - `.env.example` in server (DB credentials; JWT sample)

**Quick Commands**
- **Server**:
  - `pnpm -C apps/server start:dev` — dev server
  - `pnpm -C apps/server test` — unit tests
  - `pnpm -C apps/server test:e2e` — e2e tests
  - `pnpm -C apps/server build` — build
- **Client**:
  - `pnpm -C apps/client dev` — dev server
  - `pnpm -C apps/client build && pnpm -C apps/client start` — prod
- **Compose**:
  - `docker compose up -d` — start services
  - `docker compose logs -f server` — tail API logs
- **Search**:
  - `rg "<pattern>" -n` — ripgrep through repo

**Permissions & Tools (Claude Code)**
- **Allowlist**: `Edit`, `Bash(pnpm *)`, `Bash(docker compose *)`, `Bash(git *)`, `Bash(gh *)`, `Bash(rg *)`
- **Docs Domains**: Add `discord.com`, `anthropic.com`, `medium.com` as allowed fetch domains if needed.
- **Optional MCP**: Puppeteer for UI screenshots; HTTP tool for sandboxed fetches.

**Slash Commands (.claude/commands)**
- `/project:init`
  - Read `README.md`, server/client package scripts, and `docker-compose.yml`.
  - Summarize run/test/build steps; detect gaps or mismatches.
  - Create or update `docs/implementation-checklist.md` with phases M0–M6 and tasks.
  - Output a short "what I'll do next" checkpoint. Do not write code.
- `/api:scaffold-tasks`
  - Implement/align endpoints per PRD: `POST/GET/PATCH/DELETE /api/tasks`, `GET /api/tasks/:id/logs`, `GET /api/metrics/summary`, health endpoints.
  - Add `x-api-key` middleware; error shape `{ error, code }`; unit tests for auth and validation.
- `/scheduler:plan-implement`
  - Plan: due-selection query (UTC), advisory locks to prevent duplicates, worker POST, exponential backoff with jitter, 429 handling, log schema & indexes.
  - Write tests first (due-selection, retry matrix, lock behavior); then implement stepwise.
- `/web:ui-forms-logs`
  - Implement Create Task (validate cron and JSON), Task List (status chips, next/last run), Logs (filters, masked URLs), Dashboard KPIs; follow existing component patterns.
- `/tests:tdd`
  - For a named module: write failing tests first, run, then implement minimal code until green; keep tests and code in separate commits if useful.
- `/docs:update-readme`
  - Update `README.md` with run instructions, API list, tests, Docker, and links to PLAN/TODO outputs; add OpenAPI/collection pointer if available.
- `/pr:create`
  - Generate PR title/body explaining the "why", acceptance criteria met, risks, and follow-ups; use `gh pr create`.

**Checklists & Scratchpads**
- **Checklist**: `docs/implementation-checklist.md`
  - Phases:
    - M0 Infra: health, env wiring, DB/Redis readiness checks
    - M1 Core: Task CRUD, DTO validation, API auth middleware
    - M2 Scheduler: due-selection, worker, retry/backoff, logs, 429 handling
    - M3 Frontend: Create form, Task list, Logs, Dashboard
    - M4 Quality: unit/e2e tests, OpenAPI/collection, README
    - M5 Deploy: Compose, migrations on start or command, `.env.example`
    - M6 Polish: masking, filters, CORS tightening, indexes, metrics
- **Decisions**: `docs/decisions.md`
  - Record TZ=UTC, lock strategy, backoff params, error shapes, masking policy, DB naming.

**Testing Strategy**
- **Unit**:
  - Task service CRUD and validation
  - API key middleware (happy/denied paths)
  - Scheduler due-selection and race-prevention
  - Backoff math and termination when `max_retry` reached
  - Webhook POSTs (mocked), including 429/retry-after and 5xx
- **E2E Smoke**:
  - Create → schedule → execution → success log
  - Failure → retries → permanent failure
- **Run**:
  - `pnpm -C apps/server test` and `pnpm -C apps/server test:e2e`
- **CI (optional)**:
  - Headless Claude subjective review for naming, missing tests, secret exposure in logs.

**Security Rules**
- **API Key**: Require `x-api-key` for all protected endpoints; 401/403 on missing/invalid.
- **Masking**: Mask webhook URL (show host + last 4 chars); never log full secrets or auth headers.
- **CORS**: Restrict to known origins; document env for origins.
- **Outbound**: Respect Discord rate limits; parse `retry-after`; exponential backoff with jitter.

**Acceptance Criteria (Traceable)**
- **AC‑1**: Cron `*/5 * * * *` triggers execution within 6 minutes; success log is recorded.
- **AC‑2**: 5xx triggers retries up to `max_retry` with backoff; each attempt logged with `retry_count`.
- **AC‑3**: After retries exhausted, logs `permanently_failed`; no further attempts.
- **AC‑4**: Unauthorized calls without `x-api-key` return 401/403.
- **AC‑5**: Payload is stored as `JSONB` and POSTed verbatim to Discord.
- **AC‑6**: Dashboard KPIs show correct totals and last‑24h failures.
- **AC‑7**: Webhook URL masked in UI and logs.
- **AC‑8**: `docker compose up` starts all services; README documents steps.
- **AC‑9**: All DB schema created via migrations; no manual SQL.
- **AC‑10**: Tests cover CRUD, scheduler, retry, auth, mocked webhook.

**Known Issues / Alignments Needed**
- **DB Name Mismatch**:
  - `docker-compose.yml` sets `POSTGRES_DB=insignia_scheduler`, but `server` env uses `DATABASE_URL=.../scheduler_scheduler`, and `.env.example` uses `DB_DATABASE=scheduler`.
  - Align DB names across compose, env, and server config (recommend: `insignia_scheduler`) before running migrations/tests.
- **Auth Strategy**:
  - The repo includes JWT packages; for this project, prefer simple API key middleware as per PRD. Keep JWT code inert unless required.

**Coding Conventions**
- **TypeScript**: Prefer explicit types; avoid one-letter variables; keep methods small; no speculative abstractions.
- **HTTP**: Standard error shape `{ error, code }`; validate inputs (cron, JSON payload) with clear messages.
- **Queries**: Use DB `now()` in UTC; index `next_run_at`; add composite indexes for log queries.
- **Locking**: Use Postgres advisory locks (transaction‑scoped) around due-selection to avoid duplicate dispatch.

**How To Work With Claude (Workflow)**
- **Explore → Plan → Code → Commit**:
  - Ask to "think harder" and propose a plan; update `docs/implementation-checklist.md`.
  - Write tests first for targeted modules; run to see them fail; implement minimal code to pass.
  - Keep commits focused; draft "why" messages.
- **Parallelization**:
  - Use git worktrees to split independent tasks (e.g., scheduler vs. UI); run separate Claude sessions.
- **Headless (Optional)**:
  - Use `claude -p` in CI for subjective linting or issue triage; keep verbose off in production.

**References**
- Context Engineering (1/2): Getting the best out of Agentic AI Systems.
- Context Engineering (2/2): Product Requirements Prompts.
- Anthropic: Claude Code Best Practices for agentic coding.
- Discord Webhook API docs.