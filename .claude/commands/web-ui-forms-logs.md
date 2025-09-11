You are implementing the client UI against the API. Keep design modern, responsive, and accessible.

Targets:
- Create Task Form: name, cron, webhook URL, payload JSON (validate JSON), max retry
- Task List: name, schedule, status chip, next/last run, actions (pause/resume/edit/delete)
- Logs Viewer: filter by status/time, expandable rows, masked webhook URL
- Dashboard: KPIs (total, active, failed 24h), recent executions

Steps:
1) Read existing components in apps/client/src/app/(components):
   - CreateTaskForm.tsx, TaskList.tsx, DashboardSummary.tsx
2) Wire to API endpoints; add fetch utilities
3) Validation:
   - Cron: basic validation + tooltip
   - JSON payload: parse/pretty-print; show errors near field
4) Masking:
   - Display webhook URL masked: host + last 4 chars only
5) Dashboard:
   - Call GET /api/metrics/summary; render cards and recent logs
6) Basic smoke tests if feasible (or doc manual checks)
7) Commit in small increments

Rules:
- Error messages should be helpful and concise
- Keep styling consistent with existing codebase; avoid heavy CSS rewrites
- Never render full webhook URLs