You are implementing secure Task + Log APIs. Use TDD where feasible.

Objectives:
- Endpoints per PRD, secured by x-api-key
- Error shape { error, code }
- JSONB payload for Discord
- Unit tests for CRUD, validation, and auth middleware

Scope:
- Implement or align:
  - POST /api/tasks
  - GET /api/tasks?status=&name=&page=
  - GET /api/tasks/:id
  - PATCH /api/tasks/:id
  - DELETE /api/tasks/:id (soft archive preferred)
  - GET /api/tasks/:id/logs?status=&from=&to=
  - GET /api/metrics/summary
  - GET /health and GET /ready (no auth)
- Auth: Require header x-api-key=process.env.API_KEY for all protected routes

Steps:
1) Tests first:
   - Task CRUD service and controller paths
   - DTO validation (cron string, JSON payload)
   - API key middleware happy/deny paths
   - Error shape checks
2) Implement minimal code to pass tests:
   - Entities with JSONB for payload, indexes (next_run_at, logs)
   - DTO validation
   - Controller routes
   - API key guard/middleware
3) Run: pnpm -C apps/server test
4) Commit tests and implementation with "why"-focused messages

Requirements:
- Do NOT store full webhook URLs in logs; mask when logging
- Reject invalid JSON payloads with helpful error
- Use UTC; document it