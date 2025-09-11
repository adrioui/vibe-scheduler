# Decisions

1) Timezone: UTC for all scheduling and logs
   - Rationale: Consistency and easier ops
   - Status: Confirmed

2) Locking Strategy: Redis Redlock for duplicate dispatch prevention
   - Rationale: Existing deps (redlock, ioredis) and Redis in compose
   - Status: Confirmed

3) Backoff Policy: Exponential base 60s, factor 2, jitter ±10%, cap 10m
   - Rationale: Simple and robust; tunable
   - Status: Confirmed

4) Error Shape: { "error": string, "code": string }
   - Rationale: Consistent API UX
   - Status: Confirmed

5) Secret Masking: Show webhook host + last 4 chars only; never log full URLs
   - Rationale: Prevent secret exposure
   - Status: Confirmed

6) Database Names: Use `insignia_scheduler` consistently (compose, env, server)
   - Rationale: Avoid confusion and migration failures
   - Status: **CRITICAL** - Currently misaligned across files
   - Action Required: Fix before any DB operations

7) Authentication Strategy: Use x-api-key middleware for API protection
   - Rationale: Project requires API key auth; JWT exists but not needed for this scope
   - Status: Confirmed

8) Tech Stack Validation:
   - Backend: NestJS + TypeORM + BullMQ + Redis (confirmed in package.json)
   - Frontend: Next.js + TypeScript + Tailwind (confirmed in package.json)
   - Database: PostgreSQL with JSONB for payload storage
   - Status: Confirmed

9) Docker Strategy: Multi-stage builds for both server and client
   - Server Dockerfile exists but needs dist path fix
   - Client Dockerfile missing - needs creation
   - Status: Partially implemented

10) Testing Framework: Jest for both unit and e2e tests
    - Server has existing test structure (3 test files found)
    - Test commands confirmed in package.json
    - Status: Foundation exists, needs expansion