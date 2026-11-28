# User Manual

This manual walks through every page and feature in the Job Orchestrator UI.

---

## Navigation

The **sidebar** on the left contains all navigation links. Click the **«** icon at the bottom to collapse it to icons only (compact mode). The **header** at the top contains the notification bell and the light/dark theme toggle.

| Sidebar item | Page |
|---|---|
| Dashboard | Overview stats |
| Jobs | Manage jobs |
| Executions | Execution history |
| Schedules | Manage schedules |
| Workflows | DAG workflows |
| Variables | Variable vault |
| Credentials | Credential vault |
| Settings | App settings (includes System Health and Audit Log) |

---

## Dashboard

The dashboard is your at-a-glance overview. It auto-refreshes every **15 seconds**.

### Stat Cards

| Card | Meaning | Click action |
|------|---------|--------------|
| Total Jobs | Count of all defined jobs | Goes to Jobs page |
| Running | Executions currently running | Goes to Executions filtered to *Running* |
| Success (24h) | Successful executions in the last 24 hours | Goes to Executions filtered to *Success* |
| Failed (24h) | Failed executions in the last 24 hours | Goes to Executions filtered to *Failed* |
| Scheduled | Active schedules | Goes to Schedules page |
| Workflows | Total defined workflows | Goes to Workflows page |

Clicking any stat card navigates you to the relevant filtered view — for example, clicking **Failed (24h)** opens the Executions page pre-filtered to show only failed executions.

### Recent Executions

A short table of the most recent executions with status badges, job name, trigger type, and duration. Click any row to open the execution detail.

---

## Jobs

The Jobs page lists all defined jobs. Each row shows: job name, type, project, active status, last execution status, and next scheduled run.

### Creating a Job

Click **New Job** (top right). Fill in the form:

| Field | Required | Description |
|-------|----------|-------------|
| Name | Yes | Unique name for the job. Used in workflows and variable scoping. |
| Type | Yes | `shell` (bash/sh), `python`, `command` (Windows CMD), `powershell`, `batch` |
| Command | Yes* | Inline command or script body. Mutually exclusive with Script Path. |
| Script Path | Yes* | Path to an external script file (e.g. `C:\scripts\backup.ps1`). |
| Working Directory | No | Directory to run the command in. Defaults to the application workspace. |
| Project | No | Logical grouping. Used to scope project-level variables. |
| Active | — | Toggle to enable/disable the job without deleting it. |
| Timeout (seconds) | No | Override the global default timeout for this job. |
| Max Retries | No | Automatic retries on failure (0–20). |
| Retry Delay (seconds) | No | Wait time between automatic retries. |
| Environment Variables | No | Additional KEY=VALUE pairs injected into the process environment. |

> **\*** Provide either **Command** or **Script Path**, not both.

### Variable Template Syntax

In the **Command** field (or script body), use `{{ VARIABLE_NAME }}` to inject a variable at runtime:

```bash
# Example command
echo "Starting backup to {{ BACKUP_DIR }}"
aws s3 cp /data s3://{{ S3_BUCKET }}/backup/

# Or with the var. prefix (both work)
echo {{ var.API_KEY }}
```

Variables are resolved from the global store first, then from the job's project scope. Missing variables log a warning and are left as-is in the command string.

### Running a Job Manually

Click the **▶** (Run) button on any job row. The job immediately starts (or enters *Pending* if all execution slots are full).

### Editing a Job

Click the **pencil** icon or the job name. The same form opens pre-populated with the current values.

### Bulk Operations

Check the checkboxes to select multiple jobs, then use the bulk action buttons that appear in the header:
- **Enable** — set all selected jobs to active
- **Disable** — deactivate without deleting
- **Delete** — permanently delete (runs in progress are not affected; they finish normally)
- **Run All** — trigger immediate execution of all selected jobs

### Job Detail

Click a job name to open its detail page. Shows:
- Job configuration summary
- Execution history for this job (filterable)
- Attached schedules

---

## Executions

The Executions page shows every execution across all jobs.

### Status Filter

Use the pill-button filters at the top to narrow the list:

| Filter | Shows |
|--------|-------|
| All | Every execution |
| Running | Currently executing |
| Success | Completed successfully |
| Failed | Finished with an error or non-zero exit code |
| Pending | Queued, waiting for an execution slot |
| Cancelled | Manually cancelled |

The URL updates with `?status=running` etc., so you can bookmark or share filtered views. The Dashboard stat cards link here with these URL parameters.

### Live Log Streaming

Open any execution that is *Running*. The log panel streams output in real time via Server-Sent Events — no polling or page refresh. You'll see:

```
[SYSTEM] Starting job 'backup-job' (type=shell)
[SYSTEM] Working directory: /workspace
Connecting to database...
Backup complete: 1234 files, 2.3 GB
[SYSTEM] Process exited with code 0
[SYSTEM] Execution finished — status: success
```

Lines prefixed `[SYSTEM]` are platform messages. All other lines are the job's stdout/stderr.

### Cancelling an Execution

Click the **✕ Cancel** button on a running execution. The process tree is killed and the execution is marked *Cancelled*.

### Purging Old Records

Under **Actions → Purge**, enter a number of days. All executions older than that many days are permanently deleted. This keeps the database lean.

### Bulk Delete

Select executions with the checkboxes and click **Delete Selected** to remove the records (does not affect running executions).

---

## Schedules

Schedules attach time-based triggers to jobs.

### Creating a Schedule

Click **New Schedule**. Fields:

| Field | Description |
|-------|-------------|
| Job | Which job to trigger |
| Type | `cron` or `interval` |
| Cron Expression | 5-field cron string (required for cron type) |
| Interval (seconds) | Fixed interval in seconds (required for interval type) |
| Active | Whether this schedule fires |

### Cron Expression Examples

| Cron | Meaning |
|------|---------|
| `0 * * * *` | Every hour at :00 |
| `0 9 * * 1-5` | 9:00 AM Monday–Friday |
| `*/15 * * * *` | Every 15 minutes |
| `0 0 1 * *` | Midnight on the 1st of each month |
| `0 2 * * 0` | 2:00 AM every Sunday |

Format: `minute hour day-of-month month day-of-week`

### Interval Examples

| Seconds | Meaning |
|---------|---------|
| `60` | Every 1 minute |
| `300` | Every 5 minutes |
| `3600` | Every hour |
| `86400` | Every 24 hours |

### Enabling / Disabling

Toggle the **Active** switch on any schedule row to enable or disable it without deleting it. The scheduler respects this flag immediately.

---

## Workflows

Workflows define a **Directed Acyclic Graph (DAG)** of jobs — jobs run in dependency order, with independent jobs running in parallel.

### Creating a Workflow

1. Click **New Workflow**, give it a name and optional description.
2. The workflow is created. Click it to open the DAG editor.

### DAG Editor

The DAG editor (powered by ReactFlow) is a visual canvas:

- **Add Job Nodes:** Click **Add Job** in the toolbar, select a job from the dropdown. A node appears on the canvas.
- **Draw Dependencies:** Hover over a node to see the **connection handles** (coloured dots on the edges). Drag from a source handle to a target handle to create a dependency edge — this means "run source *before* target."
- **Remove Nodes/Edges:** Select and press **Delete** or use the ✕ button on the node.
- **Save:** Click **Save Graph** to persist the layout and edges.

### Running a Workflow

Click **▶ Run** on the Workflows list page. The engine:
1. Validates the DAG (detects cycles — returns an error if found)
2. Builds a topological execution order
3. Starts all jobs with no dependencies simultaneously
4. As each job completes, starts any jobs whose dependencies are all satisfied

### Workflow Execution Status

A workflow execution record captures each step (job) with its own status. If any step fails, downstream steps are not started and the workflow is marked *Failed*. Steps that were already running complete normally.

---

## Variables

Variables are named values stored in the platform and injected into job commands at runtime.

### Scopes

| Scope | Availability |
|-------|-------------|
| Global | Available in all jobs regardless of project |
| Project | Available only to jobs whose **Project** field matches this variable's project name |

### Types

| Type | Storage | Display |
|------|---------|---------|
| `string` | Plaintext | Shown in full |
| `number` | Plaintext | Shown in full |
| `secret` | Encrypted (Fernet) | Masked as `••••••••` in UI; never returned by API |

### Creating a Variable

Click **New Variable**. Fill in name, scope (and project name if project-scoped), type, and value. Encrypted secrets cannot be read back after creation — only overwritten.

### Using Variables in Jobs

In the job command field, use `{{ VARIABLE_NAME }}`:

```bash
# Assuming global variable DB_HOST = "db.internal"
pg_dump -h {{ DB_HOST }} -U admin mydb > backup.sql

# Project variable (project = "analytics")
python run_report.py --output {{ REPORT_DIR }}
```

The platform resolves global variables first, then project-scoped variables for the job's project. If a variable is not found, a warning is logged and the template placeholder is left unchanged.

---

## Credentials

The credential vault stores service credentials encrypted at rest. Credentials are never returned in plaintext through the API.

### Credential Types

- API Key
- Password
- OAuth Token
- SSH Key
- Certificate
- Other (generic)

### Creating a Credential

Click **New Credential**. Enter:
- **Service** — the name of the system (e.g. `AWS`, `GitHub`, `Postgres`)
- **Type** — one of the types above
- **Name** — a label for this credential
- **Value** — the secret value (encrypted on save)
- **Description** — optional notes

### Using Credentials in Jobs

Inject credentials by adding them as **Environment Variables** in the job form. Reference the credential by its service and name:

```
AWS_ACCESS_KEY_ID     = [inject from credential 'AWS / access_key_id']
AWS_SECRET_ACCESS_KEY = [inject from credential 'AWS / secret_access_key']
```

> This pattern is handled manually today — set the env var value in the job form to match what your credential stores. Future versions will add direct credential injection to the job runner.

---

## System Health (Monitoring)

Access via **Settings → System Health** tab.

### Health Score

A banner at the top shows an overall health score (0–100%) colour-coded:
- **Green (Healthy):** All metrics below 60%
- **Amber (Warning):** One or more metrics between 60–85%
- **Red (Critical):** One or more metrics at or above 85%

### Metric Cards

| Card | Shows |
|------|-------|
| CPU | Usage percentage across all cores, core count |
| Memory | Used / total RAM, free available |
| Disk | Used / total disk on the monitored path |
| Network | Bytes sent and received since system boot |

Each card shows an **arc gauge** with the usage percentage and colour-coded levels. The used/total/available breakdown is shown below the gauge.

---

## Audit Log

Access via **Settings → Audit Log** tab.

### What Gets Logged

Every state-changing action is recorded:
- Job created, updated, deleted, run
- Schedule created, updated, deleted
- Workflow created, updated, deleted, run
- Variable created, updated, deleted
- Credential created, updated, deleted
- Execution cancelled, purged

### Filtering

Use the **Action** and **Resource Type** dropdowns to filter the log. The log is paginated — use the page controls at the bottom.

### Expanding Details

Click any log row to expand a JSON details panel showing the full before/after state, trigger context, and any additional metadata captured at the time of the action.

---

## Settings

Access by clicking **Settings** at the bottom of the sidebar.

### Appearance Tab

- **Theme:** Choose Light, Dark, or System (follows OS preference)
- **Compact Sidebar:** Collapse the sidebar to icon-only mode (saves screen space on smaller monitors)
- **Animated Transitions:** Enable/disable page-load animations

### General Tab

- **Timezone Display:** Choose how timestamps are displayed (browser local time or UTC)
- **Execution Retention:** How many days of execution records to keep (informational — configure purge jobs separately)
- **Log Size Limit:** Maximum characters per execution log displayed in the UI

### Notifications Tab

- **Desktop Notifications:** Browser push notifications for execution completion
- **Sound Alerts:** Audible alert on job failure

### System Health Tab

Embeds the [System Health monitoring view](#system-health-monitoring) described above.

### Audit Log Tab

Embeds the [Audit Log view](#audit-log) described above.

### About Tab

Displays the application version, database type, scheduler status, and links to documentation.
