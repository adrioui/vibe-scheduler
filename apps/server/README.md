# Vibe Scheduler Server

This is the NestJS server application for the Vibe Scheduler, responsible for managing tasks, executing webhooks, and handling scheduling logic.

## Project Setup

To set up the server application locally within the monorepo:

1.  **Install Dependencies** (from the project root):
    ```bash
    pnpm install
    ```

2.  **Configure Environment Variables**:
    Copy `apps/server/.env.example` to `apps/server/.env`.
    The following environment variables are crucial for the server's operation:
    *   `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE`: PostgreSQL database connection details.
    *   `REDIS_HOST`, `REDIS_PORT`: Redis connection details (used for BullMQ and Redlock).
    *   `JWT_SECRET`: Secret for JWT authentication (if used, though `x-api-key` is preferred for this project).
    *   `API_KEY`: The API key required for authenticated routes.
    *   `CORS_ORIGINS`: Comma-separated list of allowed origins for CORS.

## Running the Server

*   **Development Mode** (with watch for hot-reloading, from project root):
    ```bash
    pnpm -C apps/server start:dev
    ```

*   **Production Mode** (from project root):
    ```bash
    pnpm -C apps/server start:prod
    ```

    The server will typically run on `http://localhost:3001`.

## API Endpoints

The server exposes a RESTful API for task management and monitoring. All protected routes require an `x-api-key` header for authentication.

**Authentication**: All protected API routes require an `x-api-key` header. The value should match the `API_KEY` configured in the server's environment variables.

**Error Shape**: API errors follow a consistent shape: `{ "error": string, "code": string }`.

### Task Management

*   `POST /api/tasks`: Create a new task.
*   `GET /api/tasks?status=&name=&page=`: Retrieve a list of tasks, with optional filtering by status and name, and pagination.
*   `GET /api/tasks/:id`: Get details of a specific task by its ID.
*   `PATCH /api/tasks/:id`: Update an existing task by its ID.
*   `DELETE /api/tasks/:id`: Soft delete a task by its ID (tasks are archived, not permanently removed).

### Task Logs

*   `GET /api/tasks/:id/logs?status=&from=&to=`: Retrieve execution logs for a specific task, with optional filtering by status and date range.

### Metrics

*   `GET /api/metrics/summary`: Get a summary of key metrics, such as total tasks, active tasks, and failed tasks.

### Health Checks

*   `GET /health`: Basic health check endpoint.
*   `GET /ready`: Readiness probe endpoint.

## Core Architecture & Logic

*   **Scheduling**: Tasks are scheduled based on cron expressions. The system selects due tasks where `next_run_at <= now()` (UTC).
*   **Concurrency Control**: [Redis Redlock](https://redis.io/topics/dist-lock) is used to prevent duplicate task dispatches across multiple server instances.
*   **Job Queue**: [BullMQ](https://docs.bullmq.io/) is utilized for dispatching jobs to workers for asynchronous execution of Discord webhooks.
*   **Retry & Backoff**: Failed webhook executions are retried using an exponential backoff algorithm (base: 60s, factor: 2, jitter: ±10%, cap: 10m). The system handles Discord's `429 Too Many Requests` responses by respecting the `retry-after` header.
*   **Logging**: Detailed execution logs are persisted, capturing status, retry count, HTTP status, response time, and masked payload snapshots. **Webhook URLs are masked in logs to prevent sensitive information exposure.**
*   **Timezone**: All scheduling and logging operations adhere to UTC for consistency.

## Running Tests

*   **Unit Tests** (from project root):
    ```bash
    pnpm -C apps/server test
    ```

*   **End-to-End (E2E) Tests** (from project root):
    ```bash
    pnpm -C apps/server test:e2e
    ```

## Building for Production

To build the server application for production (from project root):

```bash
pnpm -C apps/server build
```