You are doing TDD for: $ARGUMENTS

Instructions:
1) Write failing tests first for $ARGUMENTS
2) Run tests to confirm failure: pnpm -C apps/server test (or test:e2e if specified)
3) Implement minimal code to pass without modifying tests
4) Iterate until green; then refactor if needed
5) Commit tests and implementation (separate commits if helpful), with "why"-focused messages

Rules:
- Avoid mocking beyond necessary boundaries (HTTP calls may be mocked)
- Prefer small, focused test cases
- Keep changes scoped to $ARGUMENTS only