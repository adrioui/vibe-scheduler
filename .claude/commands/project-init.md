You are Claude Code working in a monorepo with Next.js client and NestJS server. Think harder and do not write code yet.

Goals:
1) Read and summarize how to run, test, and build both apps
2) Identify gaps and config mismatches (DB names, envs)
3) Create/update a living checklist and decision log

Steps:
1. Read:
   - ./README.md (if present), ./apps/server/README.md (if present), ./apps/client/README.md (if present)
   - ./apps/server/package.json and ./apps/client/package.json scripts
   - ./docker-compose.yml
   - ./apps/server/.env.example
2. Summarize:
   - Commands to run server/client locally with pnpm
   - How to run unit and e2e tests in server
   - Docker Compose services, ports, and env variables
3. Detect and list issues:
   - DB name mismatch (compose POSTGRES_DB=insignia_scheduler vs server DATABASE_URL using scheduler_scheduler vs .env.example DB_DATABASE=scheduler)
   - Any missing scripts (e.g., migrations), missing health endpoints or test instructions
4. Write (use Edit tool):
   - Create or update docs/implementation-checklist.md with phases M0–M6 and task boxes (pending by default)
   - Create or update docs/decisions.md with entries for: Timezone UTC, Lock strategy (Redis Redlock preferred), Backoff policy, Error shape, Masking policy, DB name alignment
5. Output a brief "Next actions" list for M0 and M1

Rules:
- NO code edits in this command
- Be concise, but specific
- Use bullet lists and link exact paths