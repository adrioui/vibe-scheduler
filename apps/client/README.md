# Vibe Scheduler Client

This is the Next.js client application for the Vibe Scheduler, providing a user interface to manage and monitor scheduled tasks.

## Getting Started

To run the client application locally within the monorepo:

1.  **Install Dependencies** (from the project root):
    ```bash
    pnpm install
    ```

2.  **Run Development Server** (from the project root):
    ```bash
    pnpm -C apps/client dev
    ```

    The client application will be accessible at `http://localhost:3000`.

## Features

The client UI is designed to be modern, responsive, and accessible, providing the following key functionalities:

*   **Create Task Form**: Allows users to define new tasks with fields for name, cron schedule, webhook URL, JSON payload, and maximum retry attempts. Includes client-side validation for cron strings and JSON payloads.
*   **Task List**: Displays a list of all scheduled tasks, showing their name, schedule, current status, next/last run times, and actions (pause/resume/edit/delete).
*   **Logs Viewer**: Provides a detailed view of task execution logs, with filtering options by status and time. Webhook URLs are masked for security (only host and last 4 characters are displayed).
*   **Dashboard**: Offers key performance indicators (KPIs) such as total, active, and failed tasks within a 24-hour period, along with a summary of recent executions.

## UI/UX Considerations

*   **Validation**: Cron strings and JSON payloads are validated with helpful error messages and tooltips.
*   **Masking Policy**: Webhook URLs are never fully displayed in the UI or logs; only the host and the last four characters are shown to prevent sensitive information exposure.

## Building for Production

To build the client application for production (from the project root):

```bash
pnpm -C apps/client build
```