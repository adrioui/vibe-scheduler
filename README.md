# Vibe Scheduler

Vibe Scheduler is a robust and scalable task scheduling system designed to manage and execute recurring tasks with precision. It leverages a monorepo architecture, separating the client (Next.js) and server (NestJS) applications, and utilizes Docker for streamlined deployment and development.

## Getting Started

These instructions will get you a copy of the project up and running on your local machine for development and testing purposes.

### Prerequisites

*   [Node.js](https://nodejs.org/en/) (v20 or higher recommended)
*   [pnpm](https://pnpm.io/installation) (for monorepo package management)
*   [Docker](https://www.docker.com/get-started) and [Docker Compose](https://docs.docker.com/compose/install/)

### Local Development

To run the client and server applications locally using pnpm:

1.  **Install Dependencies**:
    ```bash
    pnpm install
    ```

2.  **Configure Environment Variables**:
    Copy `apps/server/.env.example` to `apps/server/.env` and configure your database and other settings.

3.  **Run Server (in a separate terminal)**:
    ```bash
    pnpm -C apps/server start:dev
    ```
    The server will typically run on `http://localhost:3001`.

4.  **Run Client (in another terminal)**:
    ```bash
    pnpm -C apps/client dev
    ```
    The client will typically run on `http://localhost:3000`.

### Running with Docker Compose

For a fully containerized development environment:

1.  **Build and Run Services**:
    ```bash
    docker-compose up --build -d
    ```
    This will build the Docker images for both client and server, and start all services (PostgreSQL, Redis, Server, Client) in detached mode.

2.  **Access Applications**:
    *   Client: `http://localhost:3000`
    *   Server API: `http://localhost:3001`

### Testing

*   **Server Unit Tests**:
    ```bash
    pnpm -C apps/server test
    ```
*   **Server E2E Tests**:
    ```bash
    pnpm -C apps/server test:e2e
    ```

### Building for Production

*   **Server Build**:
    ```bash
    pnpm -C apps/server build
    ```
*   **Client Build**:
    ```bash
    pnpm -C apps/client build
    ```

## API Endpoints (High-Level)

The server exposes a RESTful API for managing tasks and logs. All protected routes require an `x-api-key` header.

*   `POST /api/tasks`: Create a new task.
*   `GET /api/tasks`: Retrieve a list of tasks (with optional filters).
*   `GET /api/tasks/:id`: Get details of a specific task.
*   `PATCH /api/tasks/:id`: Update an existing task.
*   `DELETE /api/tasks/:id`: Soft delete a task.
*   `GET /api/tasks/:id/logs`: Retrieve logs for a specific task (with optional filters).
*   `GET /api/metrics/summary`: Get summary metrics.
*   `GET /health`, `GET /ready`: Health check endpoints (no authentication required).

For detailed API specifications, refer to the OpenAPI documentation (coming soon).

## AI Tooling Usage

This project leverages AI tooling (specifically Claude Code) for various development tasks. You can find predefined commands and workflows in the `.claude/commands/` directory, which guide the AI in performing tasks like:

*   API scaffolding (`api-scaffold-tasks.md`)
*   Documentation updates (`docs-update-readme.md`)
*   Pull request creation (`pr-create.md`)
*   Project initialization and analysis (`project-init.md`)
*   Scheduler implementation planning (`scheduler-plan-implement.md`)
*   Test-driven development (`tests-tdd.md`)
*   Web UI implementation (`web-ui-forms-logs.md`)

These commands help maintain consistency and accelerate development by providing structured instructions for the AI.

## AI Development Log

This section documents key conversations and interactions with the AI (Gemini CLI / Claude Code) during the development of this project, demonstrating its utilization for various tasks.

*   **Instance 1: PRD and Brainstorm**: [https://opencode.ai/s/zcDZmGvm](https://opencode.ai/s/zcDZmGvm)
*   **Instance 2: Infra + Core API & Auth**: [https://opencode.ai/s/y2E0oEGj](https://opencode.ai/s/y2E0oEGj)
*   **Instance 3: Scheduler, Worker, Retry, Logs**: [https://opencode.ai/s/yLabMQic](https://opencode.ai/s/yLabMQic)
*   **Instance 4: Frontend UI, Metrics, Docs & PR**: [https://opencode.ai/s/6JW5hNSM](https://opencode.ai/s/6JW5hNSM)

## Project Documentation

*   **Implementation Checklist**: Track the progress of various project milestones and tasks in [docs/implementation-checklist.md](docs/implementation-checklist.md).
*   **Architectural Decisions**: Understand key architectural and design decisions made for this project in [docs/decisions.md](docs/decisions.md).