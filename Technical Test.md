```markdown
# Technical Test: Full Stack Developer (R&D)

## Overview

This document outlines the requirements for a technical test for a Full Stack Developer (R&D) position at Insignia. The objective is to build a full-stack web application that allows users to create, manage, and monitor scheduled tasks. These tasks will send messages to a Discord channel using Discord Webhooks. [1]

## General Requirements

The application must include a frontend, backend, and database integration.

### 1. Frontend

*   **Framework:** Next.js or Vite with TypeScript.
*   **UI:** Modern and clean, inspired by designs from Dribbble.
*   **Layout:** Responsive.
*   **Pages/Sections:**
    *   **Create Task Form:** Should include fields for task name, schedule, Discord webhook URL, and a payload template.
    *   **Task List:** Display a list of tasks with their current status indicators.
    *   **Task Execution Log Viewer:** A view to inspect the logs of task executions.
    *   **Dashboard Summary:** An overview showing total tasks, active tasks, and failed tasks.

### 2. Backend

*   **Language:** TypeScript (using NestJS, HonoJS, or ExpressJS) or Python (using FastAPI or Flask).
*   **Database:** PostgreSQL as the primary database. Redis can be used for caching or asynchronous tasks.
*   **Task Scheduling:** A scheduling engine (e.g., cron-like libraries) must be implemented.
*   **Error Handling:** Implement a retry logic for failed tasks, configurable on a per-task basis.
*   **Security:** API authentication is required to prevent public access, using an API key or token.
*   **Task Execution:**
    *   On task execution, a HTTP POST request should be sent to the provided Discord Webhook URL.
    *   The request body must be a JSON payload.

### 3. Discord Payload Format

*   The payload must be stored in the database as JSONB.
*   It must adhere to the Discord Webhook API format.
*   **Example Payload:**
    ```json
    {
      "content": "Task executed successfully!",
      "username": "Task Bot",
      "embeds": [
        {
          "title": "Task Completed",
          "description": "Task #123 has been completed",
          "color": 3066993
        }
      ]
    }
    ```

### 4. Database

*   **Schema Migrations:** All database schema must be created using migrations from the backend code (no manual SQL).
*   **Tables:**
    *   **`tasks`:** Must contain `task ID`, `name`, `schedule`, `webhook URL`, `payload JSON`, `max retry`, `status`, `created/updated timestamps`, etc.
    *   **`task_logs`:** Must contain `log ID`, `linked task ID`, `execution time`, `status`, `retry count`, `message`, `created timestamp`, etc.

### 5. Unit Testing

*   **Minimum Coverage:**
    *   CRUD operations for tasks.
    *   Scheduler execution logic.
    *   Retry mechanism.
    *   API authentication middleware.
    *   Mocked Discord webhook request handling.
*   **AI Tool Usage:** You are encouraged to use Gemini CLI, Claude Code, or any other coding agent (must be CLI-based) to generate initial test cases.

### 6. Deployment

*   The application must be deployable in a containerized environment using Docker (e.g., Docker Compose).
*   **Bonus:** Deploying to a personal server with DNS Management will be considered a bonus.
*   The project will be evaluated on its ability to run locally within containers with minimal setup.

## Expectation

Your implementation will be evaluated based on the following criteria:

*   **Code Quality:**
    *   Clean, maintainable, and modular code.
    *   Proper error handling and logging.
*   **Functionality:**
    *   Schedulers must execute tasks at their defined schedules.
    *   The retry mechanism must work as expected.
    *   Discord payloads must be sent according to the stored template.
    *   Logs must be persisted in the database and be viewable from the UI.
*   **Security:**
    *   API endpoints must be protected from public access.
*   **Database Migrations:**
    *   No manual SQL; only migrations.
*   **AI Tool Utilization:**
    *   Must use Gemini CLI, Claude Code, or another CLI-based coding agent during development.
    *   Demonstrate `PLAN` and `TODO` usage for:
        *   Initial project setup.
        *   Database schema design.
        *   API endpoint planning.
        *   Unit test generation.
*   **Deployment:**
    *   Must be containerized and runnable with a single command (e.g., `docker-compose up`).

## Deliverables

1.  **Source Code (Github/Gitlab):**
    *   Frontend and backend can be in separate repositories or a monorepo.
    *   Include migration scripts.
    *   Provide an `.env.example` file for configuration.

2.  **Documentation (`README.md`):**
    *   Instructions on how to run the application locally.
    *   A list of API endpoints (e.g., for Postman or Thunder Client).
    *   Instructions on how to run unit tests.
    *   Steps showing the usage of Gemini CLI, Claude Code, or another CLI-based coding agent with `PLAN`/`TODO` outputs.
    *   Instructions on how to run the application in Docker.

## Additional Notes

*   You must demonstrate at least **3 instances** of using Gemini CLI, Claude Code, or another CLI-based coding agent to improve development speed or code quality.
*   The UI should be user-friendly and visually appealing, referencing Dribbble for design inspiration.
*   Background jobs must be resilient, with failed executions triggering retries according to the `max_retry` setting.
*   Open-source libraries are allowed but must be listed in the documentation.

```
