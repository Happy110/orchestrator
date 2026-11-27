# Orchestrator — Job Scheduling & Workflow Platform

A lightweight, production-oriented job orchestration platform inspired by Prefect and Apache Airflow. Run shell commands, Python scripts, PowerShell, and batch files on schedules or manually — with a beautiful web UI and DAG-based workflow management.

---

## Overview

Orchestrator provides:
- **Job management** — create, edit, clone, delete, and run jobs of multiple types
- **Scheduling** — cron-based and interval-based scheduling with timezone support
- **Workflow DAGs** — visual drag-and-drop dependency graphs between jobs
- **Execution monitoring** — real-time status, stdout/stderr logs, cancel/retry controls
- **Global variables & secrets** — encrypted variable storage usable across jobs
- **REST API** — full API with auto-generated docs at `/docs`
- **Real-time updates** — Server-Sent Events for live status changes

---

## Prerequisites

| Requirement | Version | Download |
|---|---|---|
| Python | 3.10 or newer | https://python.org |
| Node.js | 18 or newer | https://nodejs.org |

No Docker required. Everything runs natively.

---

## Quick Start

### Windows

Double-click `start.bat` or run it from a terminal:

```bat
start.bat
```

This script will:
1. Verify Python and Node.js are installed
2. Create a Python virtual environment in `backend/.venv`
3. Install all Python dependencies
4. Copy `backend/.env.example` → `backend/.env` (first run only)
5. Run database migrations (creates SQLite DB automatically)
6. Start the backend API server in a new window (`http://localhost:8000`)
7. Install frontend Node.js dependencies
8. Start the frontend dev server (`http://localhost:5173`)

### Linux / macOS

```bash
chmod +x start.sh
./start.sh
```

### Manual Setup (step by step)

**Backend:**

```bash
cd backend

# Create and activate virtual environment
python3 -m venv .venv
source .venv/bin/activate          # Linux/macOS
# or: .venv\Scripts\activate.bat   # Windows

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env as needed

# Run database migrations
alembic upgrade head

# Start the API server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Frontend** (in a separate terminal):

```bash
cd frontend

# Install dependencies
npm install

# Start dev server
npm run dev
```

**Access the app:**
- UI: http://localhost:5173
- API: http://localhost:8000
- API Docs (Swagger): http://localhost:8000/docs
- API Docs (ReDoc): http://localhost:8000/redoc

---

## Configuration

Edit `backend/.env` to configure the platform:

```env
# Database (SQLite for dev, PostgreSQL for production)
DATABASE_URL=sqlite:///./orchestrator.db
# PostgreSQL example:
# DATABASE_URL=postgresql://user:password@localhost:5432/orchestrator

# Security — CHANGE THIS in production
SECRET_KEY=change-me-in-production

# Application settings
DEBUG=true
LOG_LEVEL=INFO

# Scheduler
SCHEDULER_MAX_WORKERS=10

# Job execution timeout in seconds (default: 1 hour)
EXECUTION_TIMEOUT=3600

# Directory for Python job virtual environments
VENV_BASE_DIR=./venvs
```

### Switching to PostgreSQL

1. Install PostgreSQL and create a database
2. Update `DATABASE_URL` in `.env`:
   ```
   DATABASE_URL=postgresql://user:password@localhost:5432/orchestrator
   ```
3. Run migrations: `alembic upgrade head`

---

## Usage Guide

### Creating a Job

1. Navigate to **Jobs** in the sidebar
2. Click **New Job**
3. Fill in:
   - **Name** — unique job identifier
   - **Job Type** — Command, Shell Script, Python Script, PowerShell, or Batch File
   - **Command / Script Path** — the command to run or path to the script file
   - **Working Directory** — optional directory to run from
   - **Environment Variables** — key-value pairs injected at runtime
   - **Timeout** — maximum execution time in seconds (0 = no limit)
   - **Max Retries** — automatic retry count on failure
4. Click **Create Job**
5. Click the **Run** (▶) button to execute immediately

**Job Type Examples:**

| Type | Command/Script field |
|---|---|
| Command | `echo "Hello World"` |
| Shell | `/home/user/scripts/backup.sh` |
| Python | `/home/user/scripts/etl.py` |
| PowerShell | `C:\scripts\report.ps1` |
| Batch | `C:\scripts\deploy.bat` |

### Creating a Schedule

1. Navigate to **Schedules**
2. Click **New Schedule**
3. Select a job and enter a cron expression:
   - `0 * * * *` — every hour
   - `0 9 * * 1-5` — weekdays at 9:00 AM
   - `*/15 * * * *` — every 15 minutes
   - `0 0 * * *` — daily at midnight
4. Set timezone (e.g., `UTC`, `America/New_York`, `Asia/Kolkata`)
5. Toggle the schedule on/off with the toggle button

### Creating a Workflow

1. Navigate to **Workflows**
2. Click **New Workflow**
3. Enter a name and description, then click **Next: Build DAG**
4. In the DAG builder:
   - Select a job from the dropdown and click **Add Job** to add nodes
   - Drag from one node's handle to another to create a dependency edge (source runs before target)
   - Drag nodes to rearrange the layout
5. Click **Save Workflow**
6. Click **Run Workflow** to execute the entire DAG

### Managing Variables

1. Navigate to **Variables**
2. Click **New Variable**
3. Set name, value, type, and scope (Global or Project)
4. Check **Encrypt value** for sensitive data (passwords, API keys)
5. Encrypted values are stored using Fernet symmetric encryption and masked in the UI

### Monitoring Executions

- **Executions** page — full execution history with status filters
- Click any execution row to see **detailed logs** (stdout/stderr), timing, exit code
- Use **Cancel** to stop a running job
- Use **Retry** to re-run a failed or cancelled job

---

## Architecture Overview

```
Project/
├── backend/                    # Python + FastAPI
│   ├── app/
│   │   ├── main.py             # FastAPI app entrypoint, lifespan setup
│   │   ├── config.py           # Centralized config (pydantic-settings)
│   │   ├── database.py         # SQLAlchemy engine and session
│   │   ├── models/             # SQLAlchemy ORM models
│   │   ├── schemas/            # Pydantic request/response schemas
│   │   ├── api/v1/             # REST API route handlers
│   │   ├── services/           # Business logic layer
│   │   ├── engine/             # Scheduler + execution engine
│   │   │   ├── scheduler.py    # APScheduler wrapper
│   │   │   ├── executor.py     # Job dispatch and lifecycle management
│   │   │   └── runners/        # Pluggable job runners (shell, python, command)
│   │   └── utils/              # DAG, encryption, logging utilities
│   ├── alembic/                # Database migrations
│   └── requirements.txt
│
├── frontend/                   # React + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── App.tsx             # Router and route definitions
│   │   ├── api/                # Axios API client modules per entity
│   │   ├── components/         # Reusable UI components
│   │   │   ├── ui/             # Design system primitives (Button, Card, Modal...)
│   │   │   ├── Layout/         # Sidebar, Header, Layout wrapper
│   │   │   ├── JobForm.tsx     # Job create/edit form
│   │   │   ├── WorkflowBuilder # ReactFlow DAG editor
│   │   │   └── ExecutionLog    # Real-time log viewer
│   │   ├── pages/              # Route-level page components
│   │   ├── hooks/              # Custom React hooks (SSE, jobs, executions)
│   │   ├── store/              # Zustand global state
│   │   └── types/              # TypeScript interfaces
│   └── package.json
│
├── start.bat                   # Windows one-click startup
├── start.sh                    # Linux/macOS one-click startup
└── README.md
```

**Data flow:**
1. User interacts with React UI
2. Axios sends REST requests to FastAPI backend (`/api/v1/...`)
3. API handlers call service layer (business logic)
4. Services interact with SQLAlchemy models and the execution engine
5. Executor spawns runners as subprocesses, captures output
6. Status changes broadcast via SSE to connected frontend clients
7. Frontend updates UI in real-time

---

## Adding New Job Types

1. Create a new runner in `backend/app/engine/runners/`:

```python
# backend/app/engine/runners/my_runner.py
from .base import BaseRunner
from app.models.job import Job
from app.models.execution import Execution

class MyRunner(BaseRunner):
    async def run(self, job: Job, execution: Execution, variables: dict) -> tuple[int, str, str]:
        # Build your command
        cmd = build_my_command(job, variables)
        # Execute and return (exit_code, stdout, stderr)
        return await self._run_subprocess(cmd, job.working_dir, job.env_vars)
```

2. Register it in `backend/app/engine/executor.py`:

```python
from .runners.my_runner import MyRunner

RUNNERS = {
    "command": CommandRunner(),
    "shell": ShellRunner(),
    "python": PythonRunner(),
    "my_type": MyRunner(),   # add this
}
```

3. Add the new type to the `JobType` enum in `backend/app/models/job.py`:

```python
class JobType(str, enum.Enum):
    shell = "shell"
    python = "python"
    command = "command"
    powershell = "powershell"
    batch = "batch"
    my_type = "my_type"   # add this
```

4. Update the frontend type list in `frontend/src/components/JobForm.tsx`:

```tsx
const jobTypeOptions = [
  { value: 'command', label: 'Command' },
  // ...
  { value: 'my_type', label: 'My Custom Type' },
]
```

5. Create and run a migration:

```bash
cd backend
alembic revision --autogenerate -m "add my_type job type"
alembic upgrade head
```

---

## API Reference Summary

Base URL: `http://localhost:8000/api/v1`

Interactive docs: `http://localhost:8000/docs`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/jobs` | List jobs (paginated, searchable) |
| POST | `/jobs` | Create a job |
| GET | `/jobs/{id}` | Get job details |
| PUT | `/jobs/{id}` | Update a job |
| DELETE | `/jobs/{id}` | Delete a job |
| POST | `/jobs/{id}/run` | Run a job immediately |
| POST | `/jobs/{id}/clone` | Clone a job |
| GET | `/schedules` | List schedules |
| POST | `/schedules` | Create a schedule |
| POST | `/schedules/{id}/enable` | Enable a schedule |
| POST | `/schedules/{id}/disable` | Disable a schedule |
| GET | `/workflows` | List workflows |
| POST | `/workflows` | Create a workflow |
| POST | `/workflows/{id}/run` | Run a workflow |
| GET | `/executions` | List executions (filterable by status, job) |
| GET | `/executions/{id}` | Get execution with logs |
| POST | `/executions/{id}/cancel` | Cancel a running execution |
| POST | `/executions/{id}/retry` | Retry a failed execution |
| GET | `/variables` | List variables |
| POST | `/variables` | Create a variable |
| GET | `/dashboard/stats` | Dashboard statistics |
| GET | `/events` | SSE stream for real-time updates |
