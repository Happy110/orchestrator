# Orchestrator — Job Scheduling & Workflow Platform

A production-ready job orchestration platform (like Prefect / Apache Airflow) with a
visual web UI. Run shell commands, Python scripts, PowerShell, and batch files on
schedules or manually — with encrypted credentials, DAG-based workflows, live log
streaming, and an audit trail.

> **Full documentation**: see the [`docs/`](docs/) folder.

---

## At a Glance

| Feature | Description |
|---------|-------------|
| **Jobs** | Shell, Python, PowerShell, Batch, Command — any executable |
| **Schedules** | Cron and interval triggers with timezone support |
| **Workflows** | Visual DAG editor; jobs run in dependency order |
| **Executions** | Live log streaming via SSE; cancel, retry, purge |
| **Variables** | Global/project-scoped; Fernet-encrypted secrets |
| **Credentials** | Encrypted vault for API keys, passwords, certificates |
| **Monitoring** | CPU, RAM, disk, network gauges with health score |
| **Audit Log** | Tamper-evident record of every action |
| **REST API** | Full OpenAPI spec at `/docs` |
| **Config** | Single `orchestrator.yaml` file — no .env juggling |

---

## Prerequisites

| Tool | Minimum version | Download |
|------|-----------------|----------|
| Python | 3.10 | https://python.org |
| Node.js | 18 | https://nodejs.org |

No Docker. Everything runs natively.

---

## Quick Start (60 seconds)

### Windows
```bat
start.bat
```

### Linux / macOS
```bash
chmod +x start.sh && ./start.sh
```

The script installs all dependencies, runs DB migrations, and opens two servers:
- **Frontend (dev):** http://localhost:5173
- **Backend API:** http://localhost:8000
- **Swagger UI:** http://localhost:8000/docs

---

## Configuration

All settings live in **`orchestrator.yaml`** at the project root.  
The file is fully commented — open it and edit what you need:

```yaml
server:
  host: "127.0.0.1"   # change to 0.0.0.0 to expose on network
  port: 8000

database:
  url: "sqlite:///./orchestrator.db"
  # PostgreSQL: "postgresql://user:pass@localhost:5432/orchestrator"

security:
  secret_key: "change-me-in-production"   # ← MUST change before storing real secrets

scheduler:
  max_workers: 4

logging:
  level: "INFO"
  format: "text"   # or "json" for log aggregators
```

> Environment variables and `backend/.env` override YAML values.  
> See [`docs/04_configuration.md`](docs/04_configuration.md) for the full reference.

---

## Manual Setup

<details>
<summary>Step-by-step (backend)</summary>

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Linux/Mac
# .venv\Scripts\activate.bat     # Windows
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
</details>

<details>
<summary>Step-by-step (frontend)</summary>

```bash
cd frontend
npm install
npm run dev      # dev server on :5173
# or:
npm run build    # production build → frontend/dist/
```
</details>

---

## Project Structure

```
Project/
├── orchestrator.yaml          ← MASTER CONFIG (edit this)
├── start.bat                  ← Windows one-click start
├── start.sh                   ← Linux/Mac one-click start
│
├── backend/
│   ├── app/
│   │   ├── config.py          ← reads orchestrator.yaml + .env
│   │   ├── main.py            ← FastAPI app + lifespan
│   │   ├── api/v1/            ← REST route handlers (one file per domain)
│   │   ├── services/          ← business logic layer
│   │   ├── models/            ← SQLAlchemy ORM models
│   │   ├── schemas/           ← Pydantic request/response schemas
│   │   ├── engine/            ← scheduler, executor, runners
│   │   └── utils/             ← encryption, logging, DAG utilities
│   ├── alembic/               ← database migrations
│   └── requirements.txt
│
├── frontend/
│   └── src/
│       ├── pages/             ← route-level components
│       ├── components/        ← reusable UI (Layout, JobForm, WorkflowBuilder…)
│       ├── api/               ← typed Axios client modules
│       └── store/             ← Zustand state (theme, sidebar, notifications)
│
├── docs/                      ← full documentation
│   ├── index.md
│   ├── 01_overview.md
│   ├── 02_quickstart.md
│   ├── 03_installation.md
│   ├── 04_configuration.md    ← every config option
│   ├── 05_user_manual.md
│   ├── 06_file_reference.md   ← every file explained
│   ├── 07_architecture.md     ← 5 architecture diagrams
│   ├── 08_fma.md              ← Failure Mode Analysis
│   ├── 09_deployment.md       ← production deployment
│   └── 10_executable.md       ← .exe distribution guide
│
└── executable/                ← build a distributable .exe
    ├── build.bat              ← Windows build script
    ├── build.sh               ← Linux/Mac build script
    ├── launcher.py            ← exe entry point
    ├── orchestrator.spec      ← PyInstaller spec
    └── README.md              ← exe build & distribution guide
```

---

## Switching to PostgreSQL

1. Create database: `CREATE DATABASE orchestrator;`
2. Edit `orchestrator.yaml`:
   ```yaml
   database:
     url: "postgresql://user:password@localhost:5432/orchestrator"
   ```
3. Restart — migrations run automatically.

---

## Building a Distributable .exe

```bat
cd executable
build.bat
```

Produces `executable/dist/orchestrator/` — copy to any Windows machine (no Python/Node needed).  
See [`executable/README.md`](executable/README.md) for full instructions.

---

## API Quick Reference

Base URL: `http://localhost:8000/api/v1`  
Interactive docs: `http://localhost:8000/docs`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/jobs` | List / create jobs |
| POST | `/jobs/{id}/run` | Trigger a job |
| GET/POST | `/schedules` | List / create schedules |
| GET/POST | `/workflows` | List / create DAG workflows |
| POST | `/workflows/{id}/run` | Run a workflow |
| GET | `/executions` | List executions (filter by status) |
| POST | `/executions/{id}/cancel` | Cancel a running execution |
| GET/POST | `/variables` | Manage variables |
| GET/POST | `/credentials` | Manage credentials |
| GET | `/monitoring/metrics` | System health metrics |
| GET | `/audit-logs` | Audit log |
| GET | `/dashboard/stats` | Dashboard stats |
| GET | `/events` | SSE stream (live updates) |
| GET | `/health` | Health check |

---

## Documentation

| Doc | Contents |
|-----|----------|
| [Overview](docs/01_overview.md) | Features, tech stack, requirements |
| [Quickstart](docs/02_quickstart.md) | Up in 5 minutes |
| [Installation](docs/03_installation.md) | Windows / Linux / Mac |
| [Configuration](docs/04_configuration.md) | Every setting explained |
| [User Manual](docs/05_user_manual.md) | Every UI page walkthrough |
| [File Reference](docs/06_file_reference.md) | What every file does |
| [Architecture](docs/07_architecture.md) | 5 diagrams (Logical, Technical, Deployment, E2E, FMA) |
| [FMA](docs/08_fma.md) | Failure Mode Analysis |
| [Deployment](docs/09_deployment.md) | Production setup |
| [Executable](docs/10_executable.md) | Build & distribute .exe |
