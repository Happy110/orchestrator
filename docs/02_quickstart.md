# Quickstart — Up and Running in 5 Minutes

This guide gets you from zero to a running job in under five minutes.

## Prerequisites

- **Python 3.10+** — download from [python.org](https://python.org)
- **Node.js 18+** — download from [nodejs.org](https://nodejs.org)

Verify both are on your PATH:

```bash
python --version   # e.g. Python 3.12.3
node --version     # e.g. v20.11.0
```

---

## Step 1 — Get the Code

**Option A: Git clone**
```bash
git clone https://github.com/your-org/orchestrator.git
cd orchestrator
```

**Option B: Download and extract the ZIP**  
Extract to a folder such as `C:\Orchestrator` (Windows) or `~/orchestrator` (Linux/Mac).

---

## Step 2 — Start the Platform

### Windows

Double-click `start.bat`, or run from a terminal:

```bat
start.bat
```

### Linux / macOS

```bash
chmod +x start.sh
./start.sh
```

**What the start script does (automatically):**

1. Checks that Python and Node.js are available
2. Creates a Python virtual environment in `backend/.venv`
3. Installs all Python dependencies from `backend/requirements.txt`
4. Copies `backend/.env.example` → `backend/.env` if no `.env` exists
5. Runs Alembic database migrations (`alembic upgrade head`)
6. Starts the **backend** API server on `http://localhost:8000`
7. Installs Node.js dependencies (`npm install`) if `node_modules` is missing
8. Starts the **frontend** dev server on `http://localhost:5173`

> **Two windows/tabs will open** — one for the backend (shows API request logs) and one for the frontend dev server.

---

## Step 3 — Open the UI

Navigate to **[http://localhost:5173](http://localhost:5173)** in your browser.

You should see the Dashboard with zero stats — the platform is ready.

---

## Step 4 — Create Your First Job

1. Click **Jobs** in the left sidebar.
2. Click **New Job** (top-right button).
3. Fill in the form:
   - **Name:** `Hello World`
   - **Type:** `shell` (Linux/Mac) or `command` (Windows)
   - **Command:** `echo "Hello from Job Orchestrator!"`
4. Click **Save**.

Your job appears in the jobs table with status *Active*.

---

## Step 5 — Run It and Watch the Output

1. In the Jobs table, click the **▶ Run** button on the `Hello World` row.
2. A notification confirms the job started.
3. Click **Executions** in the sidebar — you'll see the execution with status *Running* or *Success*.
4. Click the execution row to open the detail page.
5. The **live log** streams in real time. You'll see:
   ```
   [SYSTEM] Starting job 'Hello World' (type=shell)
   Hello from Job Orchestrator!
   [SYSTEM] Execution finished — status: success
   ```

Congratulations — your first job ran successfully.

---

## What's Next?

| Goal | Where to look |
|------|---------------|
| Schedule the job to run on a cron | [User Manual § Schedules](05_user_manual.md#schedules) |
| Use a secret value in the command | [User Manual § Variables](05_user_manual.md#variables) |
| Chain multiple jobs into a workflow | [User Manual § Workflows](05_user_manual.md#workflows) |
| Switch to PostgreSQL | [Configuration § database](04_configuration.md#database) |
| Run in production | [Deployment Guide](09_deployment.md) |
| Build a distributable `.exe` | [Executable Guide](10_executable.md) |
