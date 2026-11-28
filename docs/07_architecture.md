# Architecture

This document contains five architecture diagrams describing the Job Orchestrator platform from different perspectives.

---

## 1. Logical Architecture

This diagram shows the high-level logical layers of the system: how the user interacts with the UI, how that maps to the API, and how the API delegates to services and storage. The Engine subsystem is shown as a parallel concern that also interacts with the same persistence layer.

```mermaid
graph TD
    User["👤 User / Browser"]

    subgraph Frontend["React SPA (port 5173 dev / served by FastAPI prod)"]
        UI["Pages & Components"]
        Store["Zustand State Store"]
        SSE_Client["SSE Hook (live logs)"]
    end

    subgraph API["FastAPI REST API (port 8000)"]
        Router["API Router /api/v1"]
        Middleware["Request Context Middleware\n(X-Request-ID, slow-request logging)"]
        SSE_Server["SSE Event Manager"]
    end

    subgraph Services["Service Layer"]
        JobSvc["Job Service"]
        ExecSvc["Execution Service"]
        SchedSvc["Schedule Service"]
        WorkflowSvc["Workflow Service"]
        VarSvc["Variable Service\n(template rendering)"]
        CredSvc["Credential Service\n(Fernet encrypt/decrypt)"]
        AuditSvc["Audit Service"]
        DashSvc["Dashboard Service"]
    end

    subgraph Engine["Execution Engine"]
        Executor["Executor\n(async slot pool, retries)"]
        Scheduler["Scheduler\n(APScheduler)"]
        WorkflowEngine["Workflow Engine\n(DAG / topological sort)"]
        Runners["Runners\n(Shell / Command / Python / PowerShell)"]
    end

    subgraph DB["Persistence"]
        ORM["SQLAlchemy ORM"]
        SQLite["SQLite (dev)"]
        Postgres["PostgreSQL (prod)"]
    end

    User -->|"HTTP/AJAX"| UI
    UI --> Router
    SSE_Client -->|"EventSource"| SSE_Server
    Router --> Middleware
    Middleware --> Services
    Services --> Engine
    Services --> ORM
    Engine --> ORM
    Engine --> SSE_Server
    Engine --> Runners
    ORM --> SQLite
    ORM --> Postgres
    SSE_Server -->|"event stream"| SSE_Client
```

---

## 2. Technical Architecture

This diagram labels each node with the actual technology used, showing how the concrete libraries and tools connect.

```mermaid
graph LR
    subgraph Browser["Browser"]
        Vite["Vite 5 (dev server)"]
        React["React 18 + TypeScript"]
        Tailwind["Tailwind CSS 3"]
        Zustand["Zustand (state)"]
        ReactFlow["ReactFlow (DAG)"]
        Axios["Axios (HTTP)"]
    end

    subgraph Backend["Backend Process (Uvicorn + FastAPI)"]
        Uvicorn["Uvicorn ASGI Server"]
        FastAPI["FastAPI 0.111"]
        Pydantic["Pydantic v2\n(validation + settings)"]
        SQLAlchemy["SQLAlchemy 2.0 ORM"]
        Alembic["Alembic\n(migrations)"]
        APSched["APScheduler 3.10"]
        Fernet["cryptography\n(Fernet encryption)"]
        PSUtil["psutil\n(system metrics)"]
        PyYAML["PyYAML\n(config)"]
    end

    subgraph Storage["Storage"]
        SQLite[("SQLite 3")]
        Postgres[("PostgreSQL 14+")]
        FSWorkspace["File System\n(workspace, venvs, logs)"]
    end

    React --> Axios
    Axios -->|"/api/v1/* (proxied)"| FastAPI
    FastAPI --> Pydantic
    FastAPI --> SQLAlchemy
    FastAPI --> APSched
    FastAPI --> Fernet
    FastAPI --> PSUtil
    SQLAlchemy --> Alembic
    SQLAlchemy --> SQLite
    SQLAlchemy --> Postgres
    Uvicorn --> FastAPI
    PyYAML -->|"reads orchestrator.yaml"| Pydantic
    APSched -->|"subprocess"| FSWorkspace
```

---

## 3. Deployment Architecture

This diagram shows how the system is deployed in **development mode** (two separate processes) versus **production mode** (single process serving both API and frontend static files).

```mermaid
graph TB
    subgraph Dev["Development Mode"]
        direction LR
        DevBrowser["Browser\n:5173"]
        ViteDev["Vite Dev Server\n:5173\n(HMR + proxy)"]
        UvicornDev["Uvicorn\n:8000\n(--reload)"]
        SQLiteDB[("SQLite\norchestrator.db")]

        DevBrowser -->|"page requests"| ViteDev
        ViteDev -->|"proxy /api/* →"| UvicornDev
        DevBrowser -->|"SSE /api/v1/executions/:id/events"| UvicornDev
        UvicornDev --> SQLiteDB
    end

    subgraph Prod["Production Mode (single process)"]
        direction LR
        ProdBrowser["Browser\n:8000"]
        UvicornProd["Uvicorn\n:8000\n(SERVE_FRONTEND=true)"]
        FrontendDist["frontend/dist/\n(built static files)"]
        PgDB[("PostgreSQL")]

        ProdBrowser -->|"page requests"| UvicornProd
        UvicornProd -->|"serves index.html"| FrontendDist
        ProdBrowser -->|"API calls /api/v1/*"| UvicornProd
        UvicornProd --> PgDB
    end

    subgraph ProxyProd["Production with Nginx (recommended)"]
        direction LR
        NgBrowser["Browser\n:443 (HTTPS)"]
        Nginx["Nginx\n(TLS termination\n+ reverse proxy)"]
        UvicornProxy["Uvicorn\n:8000 (127.0.0.1)"]

        NgBrowser --> Nginx
        Nginx -->|"proxy_pass http://127.0.0.1:8000"| UvicornProxy
    end
```

**Development mode** runs two processes: Vite handles hot-module replacement and proxies API calls to Uvicorn. **Production mode** runs a single Uvicorn process that serves the pre-built React bundle at `/` and handles API calls at `/api/v1/`. **Nginx** is recommended in production for TLS termination and static file caching.

---

## 4. End-to-End Flow Diagram

This sequence diagram traces the complete lifecycle of a manually triggered job execution, from the user clicking "Run" to the browser displaying the result.

```mermaid
sequenceDiagram
    actor User
    participant UI as React UI
    participant API as FastAPI /jobs/:id/run
    participant ExecSvc as Execution Service
    participant Executor as Executor (engine)
    participant Runner as Runner (subprocess)
    participant SSE as SSE Event Manager
    participant DB as Database
    participant AuditSvc as Audit Service

    User->>UI: Click "Run Job"
    UI->>API: POST /api/v1/jobs/{id}/run
    API->>ExecSvc: start_execution(job, trigger=manual)
    ExecSvc->>DB: INSERT execution (status=pending)
    ExecSvc->>Executor: enqueue(execution_id)
    API-->>UI: 202 Accepted {execution_id}
    UI->>SSE: Open EventSource /executions/{id}/events

    Note over Executor: Slot available?
    alt Slot available (< max_workers)
        Executor->>DB: UPDATE execution (status=running)
        Executor->>SSE: emit("status", "running")
        SSE-->>UI: event: status running
        Executor->>Runner: run(job_spec, context)
        loop Stdout/stderr lines
            Runner-->>Executor: output line
            Executor->>SSE: emit("log", line)
            SSE-->>UI: event: log — render in real time
        end
        Runner-->>Executor: exit_code=0
        Executor->>DB: UPDATE execution (status=success, output=...)
        Executor->>SSE: emit("status", "success")
        SSE-->>UI: event: status success
        Executor->>AuditSvc: log(action=execution_complete, ...)
        AuditSvc->>DB: INSERT audit_log
    else All slots busy
        Executor->>SSE: emit("status", "pending")
        SSE-->>UI: event: status pending
        Note over Executor: Wait until a slot frees
    end

    UI-->>User: Execution complete — show result
```

---

## 5. Failure Mode Overview (System Resilience Diagram)

This diagram shows major failure points in the system and the recovery paths available. For detailed failure mode analysis see [Failure Mode Analysis](08_fma.md).

```mermaid
flowchart TD
    subgraph Failures["Potential Failure Points"]
        F1["Database unreachable\nor locked"]
        F2["Scheduler misfire\nor APScheduler crash"]
        F3["Job process crash\nor timeout"]
        F4["DAG cycle or\npartial workflow failure"]
        F5["Variable / credential\ndecryption error"]
        F6["Frontend blank page\nor API unreachable"]
        F7["SSE connection drop"]
        F8["File system full\nor permission denied"]
    end

    subgraph Recovery["Recovery Mechanisms"]
        R1["Auto-reconnect;\nSQLite WAL mode;\nretry with backoff"]
        R2["APScheduler persists\ntriggers in memory;\nrestart re-loads schedules from DB"]
        R3["max_retries config;\nexecution marked Failed;\nalert via dashboard"]
        R4["Cycle detection at save;\nfailed step halts downstream;\npartial state preserved"]
        R5["Error logged;\nencryption key rotation;\nsecret re-encryption tool"]
        R6["Health endpoint /health;\nbrowser console logs;\ncheck backend is running"]
        R7["Browser auto-reconnects\nEventSource; missed events\nseen on page refresh"]
        R8["Disk usage shown in\nSystem Health;\nworkspace path configurable"]
    end

    F1 --> R1
    F2 --> R2
    F3 --> R3
    F4 --> R4
    F5 --> R5
    F6 --> R6
    F7 --> R7
    F8 --> R8
```
