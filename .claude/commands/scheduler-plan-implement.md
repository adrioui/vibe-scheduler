You are implementing the scheduler, execution worker, retry/backoff, and logging. Think harder and plan first.

Architecture:
- Scheduling: Use cron parser and/or @nestjs/schedule as bootstrap
- Due selection: Query tasks where next_run_at <= now() and status=active (UTC)
- Locking: Prefer Redis Redlock (redlock + ioredis) to prevent duplicate dispatch across instances
- Queue/worker: Use bullmq for job dispatch if present; otherwise a worker loop
- HTTP execution: axios POST to Discord, timeout and retry handling
- Backoff: Exponential with jitter; cap at max; respect 429 retry-after
- Logs: Persist attempt logs with status, retry_count, http_status, response_time_ms, message, payload_snapshot

Plan Steps (no code yet):
1) Confirm existing modules in apps/server/src:
   - scheduler-bootstrap, queue, task, events
2) Decide:
   - Backoff base (e.g., 60s), factor (2), jitter (±10%), cap (10m)
   - Max retry default (3) unless overridden per task
   - Lock granularity (per-task key) using Redlock
3) Test matrix (write tests first):
   - Due selection (time boundaries, UTC)
   - No duplicates under concurrent runners (simulate with mock lock)
   - Retry progression (0→1→...→max), stop on success
   - 429 handling with retry-after; 5xx handling
   - Logs capture all attempts with retry_count
4) Implement:
   - Due-selection loop and enqueue
   - Worker that executes HTTP POST, records time/status
   - Backoff scheduling updates
   - Permanent failure event on exhaustion
5) Run: pnpm -C apps/server test && pnpm -C apps/server test:e2e
6) Commit with concise "why" message

Rules:
- Use DB now() in UTC for due-selection
- Mask webhook URL in any log message
- Keep implementations minimal and composable; avoid sweeping refactors