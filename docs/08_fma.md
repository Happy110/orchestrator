# Failure Mode Analysis (FMA)

This document analyses every major failure mode in the Job Orchestrator platform: what can fail, why it fails, its impact, how it is detected, and how to recover or prevent it.

**Impact levels:**
- **Low** — Cosmetic or non-blocking; platform continues to operate normally.
- **Medium** — Feature degraded; some workflows affected.
- **High** — Core functionality unavailable; job execution or scheduling disrupted.
- **Critical** — Platform down or data at risk.

---

## 1. Database

### 1.1 SQLite — Database Locked

| Attribute | Detail |
|-----------|--------|
| **Component** | Database (SQLite) |
| **Failure Mode** | `sqlite3.OperationalError: database is locked` |
| **Cause** | Multiple concurrent writers (or long WAL checkpoint). SQLite supports only one writer at a time. |
| **Impact** | **High** — Requests that need to write fail with 500. Read-heavy traffic continues. |
| **Detection** | 500 errors in API logs; `database is locked` in backend log output. |
| **Recovery** | SQLAlchemy retries with a connection timeout. For higher concurrency, switch to PostgreSQL (`database.url` in `orchestrator.yaml`). Keep `SCHEDULER_MAX_WORKERS` low when using SQLite. |

### 1.2 SQLite — Corrupted Database File

| Attribute | Detail |
|-----------|--------|
| **Component** | Database (SQLite) |
| **Failure Mode** | `DatabaseError: file is not a database` |
| **Cause** | Disk failure, abrupt power loss during write, or antivirus locking the file. |
| **Impact** | **Critical** — Application cannot start or read/write any data. |
| **Detection** | Startup fails; `check_database_connection()` returns `False`; `/health` returns 503. |
| **Recovery** | Restore from backup. SQLite WAL mode (default) reduces but does not eliminate risk. Keep regular backups of `backend/orchestrator.db`. |

### 1.3 PostgreSQL — Connection Refused

| Attribute | Detail |
|-----------|--------|
| **Component** | Database (PostgreSQL) |
| **Failure Mode** | `sqlalchemy.exc.OperationalError: connection refused` |
| **Cause** | PostgreSQL service stopped, host unreachable, or wrong credentials in `DATABASE_URL`. |
| **Impact** | **Critical** — Application cannot start. If it crashes at runtime, all requests fail. |
| **Detection** | Startup log: `"database: unavailable"`; `/health` returns `503`. |
| **Recovery** | Restart PostgreSQL service. Check `DATABASE_URL` and firewall rules. SQLAlchemy connection pool auto-reconnects once the DB is available. |

---

## 2. Scheduler

### 2.1 Missed Trigger (Downtime)

| Attribute | Detail |
|-----------|--------|
| **Component** | Scheduler (APScheduler) |
| **Failure Mode** | Scheduled jobs not triggered during application downtime |
| **Cause** | Server restarted or crashed between trigger times. |
| **Impact** | **Medium** — Jobs scheduled during the outage window are silently skipped. |
| **Detection** | Gaps in execution history visible in Executions page. |
| **Recovery** | APScheduler stores triggers in memory (not persisted). On restart, next-run times are recalculated from the current time. Missed executions are not automatically replayed. For critical jobs, add monitoring that alerts if no execution occurs within the expected window. |

### 2.2 APScheduler Crash / Internal Error

| Attribute | Detail |
|-----------|--------|
| **Component** | Scheduler (APScheduler) |
| **Failure Mode** | Scheduler thread raises an unhandled exception and stops |
| **Cause** | Bug in trigger logic, job store error, or thread starvation. |
| **Impact** | **High** — All scheduled jobs stop firing; manual runs still work. |
| **Detection** | Scheduled jobs stop appearing in execution history. Backend logs show APScheduler error. |
| **Recovery** | Restart the backend. Consider adding a health check that verifies `scheduler.running` (exposed via `/health`). |

### 2.3 Schedule Drift (Clock Skew)

| Attribute | Detail |
|-----------|--------|
| **Component** | Scheduler (APScheduler) |
| **Failure Mode** | Jobs run at wrong times |
| **Cause** | Server timezone misconfigured; `scheduler.timezone` in `orchestrator.yaml` does not match the server clock. |
| **Impact** | **Medium** — Scheduled jobs run at unexpected times. |
| **Detection** | "Next run" times in UI are inconsistent with expectations. |
| **Recovery** | Set `scheduler.timezone` to match server timezone (or use `UTC` and express cron in UTC). Verify with `date` command on server. |

---

## 3. Job Execution

### 3.1 Job Process Crash

| Attribute | Detail |
|-----------|--------|
| **Component** | Executor / Runner |
| **Failure Mode** | Subprocess exits with non-zero exit code or is killed by OS |
| **Cause** | Script error, missing dependency, out-of-memory kill, or permission denied on script file. |
| **Impact** | **Low–Medium** — Single execution fails; retries may recover. Other jobs unaffected. |
| **Detection** | Execution status set to *Failed*; exit code and stderr captured in output log. |
| **Recovery** | Automatic retry up to `max_retries` times with `retry_delay` seconds between attempts. Review the execution log for root cause. |

### 3.2 Execution Timeout

| Attribute | Detail |
|-----------|--------|
| **Component** | Executor |
| **Failure Mode** | Job runs longer than the configured timeout and is killed |
| **Cause** | Infinite loop, hanging network call, or genuinely long-running process. |
| **Impact** | **Low** — Execution marked *Failed*; slot freed for next job. |
| **Detection** | Execution log shows `[SYSTEM] Timeout after N seconds`; status is *Failed*. |
| **Recovery** | Increase `execution.timeout` in `orchestrator.yaml`, or set a per-job override in the job form. Investigate the root cause in the execution log. |

### 3.3 Slot Pool Exhaustion

| Attribute | Detail |
|-----------|--------|
| **Component** | Executor |
| **Failure Mode** | All execution slots are occupied; new jobs queue indefinitely |
| **Cause** | Too many long-running jobs; `scheduler.max_workers` set too low; runaway jobs not timing out. |
| **Impact** | **Medium** — New jobs enter *Pending* and may queue for a long time. |
| **Detection** | Dashboard shows many *Pending* executions; slot metric (not currently a UI metric). |
| **Recovery** | Cancel hanging executions; increase `scheduler.max_workers`; add timeouts to long-running jobs. |

### 3.4 Permission Denied on Script File

| Attribute | Detail |
|-----------|--------|
| **Component** | Runner |
| **Failure Mode** | Runner cannot execute the script file |
| **Cause** | Script file not executable (`chmod +x` needed on Linux/Mac); wrong path; antivirus blocking on Windows. |
| **Impact** | **Low** — Single job fails immediately with permission error. |
| **Detection** | Execution log: `PermissionError: [Errno 13] Permission denied`. |
| **Recovery** | Fix file permissions: `chmod +x /path/to/script.sh`. On Windows, check antivirus and execution policy. |

---

## 4. Workflow Engine

### 4.1 Cycle in DAG

| Attribute | Detail |
|-----------|--------|
| **Component** | Workflow Engine |
| **Failure Mode** | Workflow cannot be executed — cycle detected |
| **Cause** | User drew an edge creating a dependency loop (A → B → A). |
| **Impact** | **Low** — Workflow refused at save time; existing executions unaffected. |
| **Detection** | UI shows validation error on graph save. Backend returns 422 with cycle details. |
| **Recovery** | Remove the circular edge in the DAG editor and re-save. |

### 4.2 Partial Workflow Failure

| Attribute | Detail |
|-----------|--------|
| **Component** | Workflow Engine |
| **Failure Mode** | One step fails; downstream steps not executed |
| **Cause** | A job in the workflow fails (crash, timeout, non-zero exit). |
| **Impact** | **Medium** — Workflow marked *Failed*; steps that were already running complete; downstream steps are skipped. |
| **Detection** | Workflow execution status *Failed*; step states JSON shows which step failed. |
| **Recovery** | Fix the failing job, then re-trigger the workflow. Steps are not individually re-runnable from the UI today; the entire workflow re-runs from the start. |

### 4.3 Missing Job in Workflow

| Attribute | Detail |
|-----------|--------|
| **Component** | Workflow Engine |
| **Failure Mode** | A job referenced in the workflow graph was deleted |
| **Cause** | Job deleted after the workflow was created. |
| **Impact** | **High** — Workflow fails to start. |
| **Detection** | Workflow execution fails immediately with `NotFoundError`. |
| **Recovery** | Edit the workflow DAG to remove the deleted job node and re-save. |

---

## 5. Variable Resolution

### 5.1 Missing Variable

| Attribute | Detail |
|-----------|--------|
| **Component** | Variable Service |
| **Failure Mode** | Template `{{ VAR }}` in job command is not resolved |
| **Cause** | Variable not defined in global or project scope. |
| **Impact** | **Medium** — Job runs with the literal template string in the command, likely causing an error. |
| **Detection** | Warning in backend log: `"Variable not found: VAR"`. Job may fail depending on the command. |
| **Recovery** | Create the missing variable in the Variables page with the correct scope. |

### 5.2 Decryption Error on Secret Variable

| Attribute | Detail |
|-----------|--------|
| **Component** | Variable Service / Encryption |
| **Failure Mode** | Encrypted variable cannot be decrypted at runtime |
| **Cause** | `ENCRYPTION_KEY` or `SECRET_KEY` changed after the variable was created. |
| **Impact** | **High** — Any job using an encrypted variable fails with a decryption error. |
| **Detection** | `EncryptionError` in backend logs; execution fails with decryption message. |
| **Recovery** | Restore the original encryption key, or re-create the variable with the new key. Plan key rotation carefully: re-encrypt all secrets before rotating the key. |

---

## 6. Credential Vault

### 6.1 Credential Decryption Failure

| Attribute | Detail |
|-----------|--------|
| **Component** | Credential Service |
| **Failure Mode** | Stored credential cannot be decrypted |
| **Cause** | Encryption key changed after credential was stored. |
| **Impact** | **High** — Credentials unusable; jobs depending on them fail. |
| **Detection** | `EncryptionError` in logs when reading credentials. |
| **Recovery** | Same as variable decryption failure above. Keep the original key until all secrets are re-encrypted. |

### 6.2 Key Rotation Risk

| Attribute | Detail |
|-----------|--------|
| **Component** | Credential / Variable Service |
| **Failure Mode** | Encryption key rotated without re-encrypting existing secrets |
| **Cause** | Operator changes `ENCRYPTION_KEY` without migrating data. |
| **Impact** | **Critical** — All encrypted secrets and credentials become unreadable. |
| **Detection** | Widespread decryption errors after key change. |
| **Recovery** | Before rotating the key: (1) decrypt all secrets with the old key, (2) change the key, (3) re-encrypt all secrets. This must be done as a coordinated operation. A migration script is needed (not included out of the box). |

---

## 7. Frontend

### 7.1 Blank Page on Load

| Attribute | Detail |
|-----------|--------|
| **Component** | Frontend (React) |
| **Failure Mode** | Page loads but shows nothing or a spinner that never resolves |
| **Cause** | JavaScript error on startup; API unreachable (ECONNREFUSED); backend returning 500. |
| **Impact** | **High** — UI completely unusable. |
| **Detection** | Browser DevTools console shows the error; network tab shows failing API calls. |
| **Recovery** | (1) Check the backend is running: `http://localhost:8000/health`. (2) Fix the JavaScript error (usually a null-access on undefined API response). (3) Ensure Vite proxy config points to the correct port. |

### 7.2 API Unreachable in Production

| Attribute | Detail |
|-----------|--------|
| **Component** | Frontend / Backend |
| **Failure Mode** | UI loads but all data fetches fail |
| **Cause** | Backend process stopped; CORS misconfiguration; Nginx misconfigured. |
| **Impact** | **High** — UI shows empty tables and error toasts. |
| **Detection** | Network tab: 503 / connection refused; `/health` endpoint returns error. |
| **Recovery** | Restart the backend process. Check `security.cors_origins` includes the frontend URL. Check Nginx proxy configuration. |

---

## 8. SSE Streaming

### 8.1 SSE Connection Drop

| Attribute | Detail |
|-----------|--------|
| **Component** | SSE (Server-Sent Events) |
| **Failure Mode** | Live log stream disconnects mid-execution |
| **Cause** | Network interruption; Nginx/proxy timeout on long-lived connections; browser tab put to sleep. |
| **Impact** | **Low** — Execution continues on the server; logs are persisted to DB at completion. |
| **Detection** | Log panel stops updating; browser console shows EventSource error. |
| **Recovery** | Browser `EventSource` auto-reconnects. Full log is available on the execution detail page after the execution finishes (read from DB). |

### 8.2 Events Missed After Reconnect

| Attribute | Detail |
|-----------|--------|
| **Component** | SSE (Server-Sent Events) |
| **Failure Mode** | Log lines emitted during disconnection are not received |
| **Cause** | The SSE event manager is in-memory; it does not replay missed events after reconnect. |
| **Impact** | **Low** — Output appears incomplete in the live view, but full output is in the DB. |
| **Detection** | Visible gap in live log; full log matches after execution completes. |
| **Recovery** | Refresh the execution detail page after the job finishes to see the complete persisted output. |

---

## 9. File System

### 9.1 Workspace / Disk Full

| Attribute | Detail |
|-----------|--------|
| **Component** | File System / Executor |
| **Failure Mode** | Jobs cannot write output files or temporary scripts to disk |
| **Cause** | Disk filled by large job outputs, accumulated log files, or Python venvs. |
| **Impact** | **High** — Jobs writing to the workspace fail; new Python venv creation fails. |
| **Detection** | System Health page shows Disk at > 85% (red); job failures with I/O errors in logs. |
| **Recovery** | Delete old execution records (purge); clear old Python venvs from `backend/venvs/`; increase `monitoring.disk_path` volume. |

### 9.2 Workspace Directory Permission Denied

| Attribute | Detail |
|-----------|--------|
| **Component** | File System |
| **Failure Mode** | Runner cannot write to workspace |
| **Cause** | File ownership changed; filesystem mounted read-only; antivirus quarantine. |
| **Impact** | **High** — All shell and script jobs fail to start. |
| **Detection** | Startup log warns if workspace creation fails; job execution fails with `PermissionError`. |
| **Recovery** | Fix directory ownership: `chown -R orchestrator:orchestrator /path/to/workspace`. On Windows, check folder security permissions. |

---

## 10. Configuration

### 10.1 Bad YAML Syntax in `orchestrator.yaml`

| Attribute | Detail |
|-----------|--------|
| **Component** | Configuration |
| **Failure Mode** | Backend fails to start |
| **Cause** | YAML syntax error (bad indentation, unquoted special characters). |
| **Impact** | **Critical** — Backend does not start; all jobs stop. |
| **Detection** | Startup fails with `yaml.scanner.ScannerError` in the log. |
| **Recovery** | Validate the YAML file: `python -c "import yaml; yaml.safe_load(open('orchestrator.yaml'))"`. Fix the syntax error and restart. |

### 10.2 Missing or Invalid `DATABASE_URL`

| Attribute | Detail |
|-----------|--------|
| **Component** | Configuration / Database |
| **Failure Mode** | Backend starts but cannot connect to database |
| **Cause** | `database.url` missing or malformed; PostgreSQL credentials wrong. |
| **Impact** | **Critical** — Application cannot read or write any data. |
| **Detection** | `/health` returns `{"status":"degraded","database":"unavailable"}`; startup log shows connection error. |
| **Recovery** | Correct `database.url` in `orchestrator.yaml` or `.env`. Restart backend. |

### 10.3 Default `SECRET_KEY` in Production

| Attribute | Detail |
|-----------|--------|
| **Component** | Security / Configuration |
| **Failure Mode** | Secrets encrypted with a known weak key |
| **Cause** | `SECRET_KEY` left as `"change-me-in-production"`. |
| **Impact** | **Critical** — Any attacker who knows the default key can decrypt all stored secrets and credentials. |
| **Detection** | Backend log at startup: `"SECRET_KEY uses the default value"`. |
| **Recovery** | Immediately set a strong random `SECRET_KEY` in production. Note: changing the key invalidates all existing encrypted secrets — they must be re-created or migrated. |

---

## FMA Summary Matrix

| Component | Failure Mode | Impact | Auto-Recovery? |
|-----------|-------------|--------|----------------|
| SQLite | Database locked | High | Partial (timeout retry) |
| SQLite | File corrupted | Critical | No (restore backup) |
| PostgreSQL | Connection refused | Critical | Yes (pool reconnect) |
| Scheduler | Missed triggers | Medium | No (recalculate next-run) |
| Scheduler | Thread crash | High | No (restart required) |
| Executor | Process crash | Low | Yes (retries) |
| Executor | Timeout | Low | Yes (slot freed) |
| Executor | Slot exhaustion | Medium | Partial (cancel hangers) |
| Workflow | DAG cycle | Low | Prevented at save |
| Workflow | Step failure | Medium | No (manual re-run) |
| Variables | Missing var | Medium | No (create variable) |
| Variables | Decrypt error | High | No (key restore) |
| Credentials | Decrypt error | High | No (key restore) |
| Credentials | Key rotation | Critical | No (migration needed) |
| Frontend | Blank page | High | Partial (fix root cause) |
| SSE | Connection drop | Low | Yes (auto-reconnect) |
| SSE | Missed events | Low | Partial (read DB after) |
| File System | Disk full | High | No (clean up) |
| Config | Bad YAML | Critical | No (fix and restart) |
| Config | Default SECRET_KEY | Critical | No (must set before prod) |
