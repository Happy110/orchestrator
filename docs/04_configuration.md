# Configuration Reference

All configuration lives in **`orchestrator.yaml`** at the project root. On startup, the backend reads this file and merges its values with any environment variables already set (environment variables always win over YAML values). You can also use `backend/.env` for environment-variable overrides.

**Precedence (highest → lowest):**
1. Shell environment variables (`export FOO=bar` or Windows `set FOO=bar`)
2. `backend/.env` file
3. `orchestrator.yaml`
4. Built-in defaults

Changes to `orchestrator.yaml` take effect after restarting the backend.

---

## server

Controls the Uvicorn HTTP server.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `server.host` | `SERVER_HOST` | `"127.0.0.1"` | string | Bind address. Use `0.0.0.0` to accept connections from other machines. |
| `server.port` | `SERVER_PORT` | `8000` | int | TCP port for the API server. |
| `server.reload` | `SERVER_RELOAD` | `false` | bool | Hot-reload on code changes. Enable for development only — restarts the server on every file save. |
| `server.workers` | `SERVER_WORKERS` | `1` | int | Number of Uvicorn worker processes. Set to CPU count for production. Not compatible with `reload: true`. |

```yaml
# Example: listen on all interfaces, 4 workers
server:
  host: "0.0.0.0"
  port: 8000
  reload: false
  workers: 4
```

---

## database

Controls the database connection.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `database.url` | `DATABASE_URL` | `"sqlite:///./orchestrator.db"` | string | SQLAlchemy connection URL. For PostgreSQL use `postgresql://user:pass@host:5432/dbname`. |
| `database.pool_size` | _(not mapped)_ | `5` | int | SQLAlchemy connection pool size (PostgreSQL only; SQLite uses a single connection). |
| `database.max_overflow` | _(not mapped)_ | `10` | int | Extra connections above `pool_size` allowed under load (PostgreSQL only). |
| `database.echo` | _(not mapped)_ | `false` | bool | Log every SQL statement to stdout. Useful for debugging, very noisy in production. |

```yaml
# SQLite (default, development)
database:
  url: "sqlite:///./orchestrator.db"

# PostgreSQL (production)
database:
  url: "postgresql://orchestrator:secret@localhost:5432/orchestrator"
  pool_size: 10
  max_overflow: 20
```

> **Note:** `AUTO_MIGRATE` (env var, default `true`) controls whether Alembic migrations are applied automatically on startup. Set to `false` if you apply migrations manually in your deploy pipeline.

---

## scheduler

Controls the APScheduler job scheduler.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `scheduler.max_workers` | `SCHEDULER_MAX_WORKERS` | `4` | int | Maximum number of jobs that can run concurrently. Jobs beyond this limit queue as *Pending* until a slot frees up. |
| `scheduler.timezone` | _(not mapped)_ | `"UTC"` | string | Default timezone for cron schedule interpretation. Use IANA timezone names (e.g. `"America/New_York"`, `"Asia/Kolkata"`). |

```yaml
scheduler:
  max_workers: 8
  timezone: "Asia/Kolkata"
```

> **Tip:** `SCHEDULER_ENABLED` env var (default `true`) can disable the scheduler entirely. Useful for running a read-only replica instance.

---

## execution

Controls job execution behaviour.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `execution.timeout` | `EXECUTION_TIMEOUT` | `3600` | int | Default execution timeout in seconds (1 hour). Jobs that exceed this limit are killed and marked *Failed*. Can be overridden per job. |
| `execution.max_output_chars` | `MAX_OUTPUT_CHARS` | `1000000` | int | Maximum characters of stdout/stderr captured per execution (1 million). Output beyond this is truncated. |
| `execution.retry_delay` | _(not mapped)_ | `60` | int | Default seconds to wait between automatic retries (can be overridden per job). |

```yaml
execution:
  timeout: 1800        # 30 minutes
  max_output_chars: 500000
  retry_delay: 30
```

---

## security

Controls encryption and CORS.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `security.encryption_key` | `ENCRYPTION_KEY` | `""` (auto-derived) | string | Fernet key for encrypting variable secrets and credentials. If empty, derived from `SECRET_KEY`. **Set a strong value in production.** |
| `security.cors_origins` | `CORS_ORIGINS` | `"http://localhost:5173,..."` | string | Comma-separated list of allowed CORS origins. In production set this to your frontend domain only. |

```yaml
# Production example
security:
  encryption_key: "your-32-byte-base64-fernet-key-here="
  cors_origins: "https://orchestrator.yourcompany.com"
```

> **SECRET_KEY** (`SECRET_KEY` env var, default `"change-me-in-production"`) is the master secret used by the application. Set this to a random 32+ character string in production. Generate one with:
> ```bash
> python -c "import secrets; print(secrets.token_urlsafe(32))"
> ```

> **ENCRYPTION_KEY** must be a valid URL-safe base64-encoded 32-byte Fernet key. Generate one with:
> ```bash
> python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
> ```

---

## logging

Controls log output.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `logging.level` | `LOG_LEVEL` | `"INFO"` | string | Log level: `DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`. |
| `logging.format` | `LOG_FORMAT` | `"json"` | string | Log format: `json` (structured, for log aggregators) or `text` (human-readable). |
| `logging.file` | `LOG_FILE` | `""` | string | Path to write logs to a file. Leave empty to log to stdout only. |

```yaml
# Development
logging:
  level: "DEBUG"
  format: "text"

# Production
logging:
  level: "INFO"
  format: "json"
  file: "/var/log/orchestrator/app.log"
```

---

## monitoring

Controls the system health metrics endpoint.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `monitoring.metrics_interval` | _(not mapped)_ | `5` | int | Cache TTL in seconds for psutil metrics. Prevents blocking on every request. |
| `monitoring.disk_path` | _(not mapped)_ | `"/"` | string | Filesystem path to measure disk usage. On Windows use `"C:\\"`. |

```yaml
monitoring:
  metrics_interval: 10
  disk_path: "C:\\"   # Windows
```

---

## credentials

Controls the credential vault.

| YAML key | Env var | Default | Type | Description |
|----------|---------|---------|------|-------------|
| `credentials.max_per_service` | _(not mapped)_ | `50` | int | Maximum number of credentials stored per service name. Prevents runaway data growth. |

```yaml
credentials:
  max_per_service: 100
```

---

## Full Example `orchestrator.yaml`

```yaml
# orchestrator.yaml — full configuration reference
# Edit and restart the backend for changes to take effect.

server:
  host: "127.0.0.1"      # Use 0.0.0.0 to expose on network
  port: 8000
  reload: false           # true = hot reload (development only)
  workers: 1              # Increase for production (match CPU count)

database:
  url: "sqlite:///./orchestrator.db"
  # PostgreSQL: "postgresql://user:password@localhost:5432/orchestrator"
  pool_size: 5
  max_overflow: 10
  echo: false

scheduler:
  max_workers: 4          # Max concurrent job executions
  timezone: "UTC"         # IANA timezone (e.g. Asia/Kolkata)

execution:
  timeout: 3600           # Seconds; per-job override available in job form
  max_output_chars: 1000000
  retry_delay: 60

security:
  encryption_key: ""      # Leave empty to derive from SECRET_KEY
  cors_origins: "http://localhost:5173,http://127.0.0.1:5173"

logging:
  level: "INFO"           # DEBUG | INFO | WARNING | ERROR
  format: "json"          # json | text
  file: ""                # e.g. "/var/log/orchestrator/app.log"

monitoring:
  metrics_interval: 5
  disk_path: "/"          # Windows: "C:\\"

credentials:
  max_per_service: 50
```

---

## Environment Variable Reference

All settings can also be set as environment variables, which take priority over `orchestrator.yaml`. Useful for CI/CD pipelines and container deployments.

| Env var | Maps to | Notes |
|---------|---------|-------|
| `DATABASE_URL` | `database.url` | Full SQLAlchemy URL |
| `SECRET_KEY` | (security) | Master secret; derive encryption key from this |
| `ENCRYPTION_KEY` | `security.encryption_key` | Fernet key for secrets |
| `CORS_ORIGINS` | `security.cors_origins` | Comma-separated or JSON array |
| `LOG_LEVEL` | `logging.level` | |
| `LOG_FORMAT` | `logging.format` | |
| `SCHEDULER_MAX_WORKERS` | `scheduler.max_workers` | |
| `SCHEDULER_ENABLED` | — | Set `false` to disable scheduler |
| `EXECUTION_TIMEOUT` | `execution.timeout` | |
| `MAX_OUTPUT_CHARS` | `execution.max_output_chars` | |
| `AUTO_MIGRATE` | — | Set `false` to skip auto-migration |
| `SERVE_FRONTEND` | — | Set `false` to disable SPA serving |
| `DEBUG` | — | Set `true` for FastAPI debug mode |
