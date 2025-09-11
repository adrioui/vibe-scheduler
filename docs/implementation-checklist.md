# Implementation Checklist

Status: pending | in_progress | completed

## Current Project State Analysis
- **DB Name Mismatch**: docker-compose.yml uses `insignia_scheduler`, SERVER_DATABASE_URL uses `scheduler_scheduler`, .env.example uses `scheduler`
- **Build Issues**: Client has ESLint errors preventing build (any types, unused vars, unescaped quotes)
- **Tests Present**: Server has 3 test files already (task.service.spec.ts, execution.processor.spec.ts, app.controller.spec.ts)
- **Dependencies**: Good foundation with NestJS, TypeORM, BullMQ, Redis, JWT, validation libraries
- **Docker**: Server Dockerfile exists but references wrong dist path

## M0 – Infra & Health (pending)
- [ ] **CRITICAL**: Align DB names across compose (`insignia_scheduler`), env (`DATABASE_URL`), and server config
- [ ] Fix server Dockerfile dist path (should be `dist/main.js` not `dist/apps/server/main.js`)
- [ ] Add health endpoints: GET /health, GET /ready
- [ ] Verify Postgres and Redis connectivity from server
- [ ] Create client Dockerfile (missing)
- [ ] Fix client ESLint errors to enable builds
- [ ] Test `docker-compose up` functionality

## M1 – Core API & Auth (pending)
- [ ] Task entity with TypeORM + migrations (id, name, schedule, webhook_url, payload as JSONB, max_retry, status, next_run_at, created_at, updated_at)
- [ ] TaskLog entity + migrations (id, task_id, execution_time, status, retry_count, http_status, response_time_ms, message, payload_snapshot as JSONB, created_at)
- [ ] Create/Update/Get/Delete task endpoints with DTO validation
- [ ] x-api-key auth middleware/guard (replace/supplement JWT for this project)
- [ ] API error shape: `{ error: string, code: string }`
- [ ] Unit tests for CRUD + auth + validation

## M2 – Scheduler, Worker, Retry, Logs (pending)
- [ ] Cron-based due task selection query (UTC, `next_run_at <= now()`)
- [ ] Redis Redlock implementation to prevent duplicate execution across instances
- [ ] BullMQ job processor for Discord webhook execution
- [ ] Discord webhook POST with timeout and error handling
- [ ] Exponential backoff algorithm (base: 60s, factor: 2, jitter: ±10%, cap: 10m)
- [ ] Handle Discord 429 status with `retry-after` header parsing
- [ ] Task execution logging with all required fields
- [ ] Unit tests for scheduler logic, retry mechanism, and webhook execution
- [ ] E2E test: create task → schedule → execute → success/failure log

## M3 – Frontend UI (pending)
- [ ] Fix existing ESLint errors in components (remove `any` types, handle unused vars, escape quotes)
- [ ] Create Task Form: cron validation, JSON payload validation, webhook URL masking in display
- [ ] Task List: status indicators, next/last run times, task actions
- [ ] Task Logs viewer: execution history, filters by status/date, masked webhook URLs
- [ ] Dashboard: KPIs (total/active/failed tasks), recent executions summary
- [ ] Error handling and loading states for all UI components

## M4 – Quality & Docs (pending)
- [ ] OpenAPI specification or Postman/Thunder Client collection
- [ ] Server README: API endpoints, env vars, run instructions
- [ ] Client README: development setup, build instructions
- [ ] Root README: project overview, docker-compose setup, AI tool usage examples
- [ ] Unit test coverage verification (CRUD, scheduler, retry, auth, webhook mocking)
- [ ] Document 3+ instances of Claude Code usage with PLAN/TODO outputs

## M5 – Deploy (pending)
- [ ] Ensure `docker-compose up` starts all services successfully
- [ ] Database migrations run automatically on server startup
- [ ] Complete .env.example with all required variables (API_KEY, CORS_ORIGINS, etc.)
- [ ] Volume persistence for PostgreSQL data
- [ ] Test full deployment flow locally

## M6 – Polish (pending)
- [ ] CORS configuration for allowed origins
- [ ] Database indexes: `next_run_at` for tasks, composite indexes for log queries
- [ ] Webhook URL masking verification (show host + last 4 chars)
- [ ] API rate limiting (optional)
- [ ] Performance monitoring endpoints (optional)

## Immediate Next Steps (Priority Order)
1. **Fix DB name alignment** - Critical blocker for any database operations
2. **Fix client build errors** - Required for docker-compose to work
3. **Fix server Dockerfile** - Required for containerization
4. **Add missing client Dockerfile** - Complete docker setup
5. **Create health endpoints** - Basic infrastructure verification

## Run/Test Commands
- **Server Development**: `pnpm -C apps/server start:dev`
- **Server Tests**: `pnpm -C apps/server test` (unit), `pnpm -C apps/server test:e2e` (e2e)
- **Server Build**: `pnpm -C apps/server build`
- **Client Development**: `pnpm -C apps/client dev`
- **Client Build**: `pnpm -C apps/client build` (currently failing - needs ESLint fixes)
- **Full Deploy**: `docker-compose up -d` (needs fixes first)

## Critical Issues Found
1. **Database name inconsistency** across config files
2. **Client build failures** due to TypeScript/ESLint issues
3. **Server Dockerfile wrong dist path**
4. **Missing client Dockerfile**
5. **No x-api-key auth implemented** (JWT exists but project requires API key)