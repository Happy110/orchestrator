# Overview

## What is Job Orchestrator?

Job Orchestrator is a production-grade job scheduling and workflow automation platform built for teams that need reliable, observable automation without the complexity of cloud-native orchestration tools. It runs entirely on-premises — no containers, no cloud accounts, no external dependencies — using a standard Python virtual environment and Node.js for the frontend.

The platform lets you define **jobs** (shell commands, Python scripts, PowerShell scripts, or batch files), schedule them on **cron expressions or fixed intervals**, chain them into **DAG workflows** with declared dependencies, and monitor every execution in real time through live log streaming. All secrets — variable values and credentials — are **encrypted at rest** using industry-standard Fernet symmetric encryption.

Whether you are replacing scheduled Task Scheduler / cron jobs, building a lightweight CI pipeline, automating data pipelines, or simply want a central pane of glass for all your scripts, Job Orchestrator provides a modern React UI backed by a FastAPI REST API that can be integrated with any other tooling via its documented HTTP endpoints.

---

## Feature List

### Jobs
- Define jobs as shell commands, inline Python scripts, PowerShell scripts, Windows batch commands, or external script files
- Per-job working directory, environment variables, timeout, and automatic retry with configurable delay
- Bulk enable, disable, delete, and run operations
- Variable template substitution: write `{{ MY_VAR }}` in any command and the platform resolves it at runtime

### Schedules
- Attach one or more cron schedules to any job (standard 5-field cron syntax)
- Interval-based schedules (run every N seconds/minutes/hours)
- Enable and disable individual schedules without deleting them
- Next-run time is computed and displayed in the UI

### Workflows (DAG)
- Build directed acyclic graphs of jobs using the visual ReactFlow canvas
- Declare dependencies between jobs by drawing edges
- The engine executes jobs in topological order, running independent jobs in parallel
- Failed steps halt downstream jobs; the workflow execution record captures each step's status

### Executions
- Every job run (manual, scheduled, or workflow-triggered) produces an execution record
- Filter by status: Running, Success, Failed, Pending, Cancelled
- Live output streaming via Server-Sent Events — no page refresh needed
- Cancel running executions; bulk delete historical records; purge records older than N days

### Variables
- Store reusable values at **global** scope (available to all jobs) or **project** scope (available to jobs in a named project)
- Three types: `string`, `number`, `secret` (secrets are encrypted at rest and masked in the UI)
- Reference in job commands with `{{ VARIABLE_NAME }}` or `{{ var.VARIABLE_NAME }}`

### Credential Vault
- Store service credentials (API keys, passwords, SSH keys, tokens, certificates) encrypted with Fernet
- Credentials are never returned in plaintext through the API after creation
- Reference credentials by injecting them into a job's environment variables at run time

### System Health Monitoring
- Real-time CPU, memory, disk, and network metrics collected via `psutil`
- Arc-gauge UI with colour-coded health levels (green < 60 %, amber < 85 %, red ≥ 85 %)
- Overall health score banner summarising system status at a glance
- Metrics collected non-blocking on every request

### Audit Log
- Every create, update, delete, and run action is logged with actor, timestamp, resource type, resource ID, and a JSON details blob
- Paginated and filterable by action type and resource type
- Click any row to expand the full JSON details

---

## Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Backend language | Python | 3.12 |
| Web framework | FastAPI + Uvicorn | 0.111 / 0.29 |
| Data validation | Pydantic v2 (pydantic-settings) | 2.x |
| ORM | SQLAlchemy | 2.0 |
| Migrations | Alembic | 1.13 |
| Scheduler | APScheduler | 3.10 |
| Encryption | cryptography (Fernet) | 42.x |
| System metrics | psutil | 5.9 |
| Config parsing | PyYAML + python-dotenv | 6.0 / 1.0 |
| Frontend framework | React + TypeScript | 18 / 5.4 |
| Build tool | Vite | 5.2 |
| Styling | Tailwind CSS | 3.4 |
| State management | Zustand | 4.5 |
| DAG visualisation | ReactFlow | 11.11 |
| HTTP client | Axios | 1.7 |
| Icon set | Lucide React | 0.379 |
| Database (dev) | SQLite | 3.x (built-in) |
| Database (prod) | PostgreSQL | 14+ recommended |

---

## System Requirements

| Requirement | Minimum | Recommended |
|-------------|---------|-------------|
| Operating System | Windows 10 (build 19041+), Ubuntu 20.04, macOS 12 | Windows 11, Ubuntu 22.04, macOS 14 |
| Python | 3.10 | 3.12 |
| Node.js | 18.x | 20.x LTS |
| RAM | 512 MB | 2 GB |
| Disk | 500 MB (application + venv) | 2 GB (logs and workspace) |
| CPU | 1 core | 2+ cores |
| PostgreSQL (optional) | 13 | 15+ |
| Browser | Chrome 110+, Firefox 115+, Edge 110+ | Latest Chrome or Edge |

> **Note:** No Docker, no Kubernetes, no cloud account required. The application installs and runs entirely from a local directory.
