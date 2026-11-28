# Installation Guide

## Prerequisites

| Software | Minimum Version | Download |
|----------|----------------|----------|
| Python | 3.10 | https://python.org/downloads |
| Node.js | 18.x | https://nodejs.org |
| Git (optional) | Any | https://git-scm.com |
| PostgreSQL (optional) | 13 | https://postgresql.org |

> **Windows users:** When installing Python, check **"Add Python to PATH"** in the installer.

---

## Windows Installation

### 1. Verify prerequisites

Open **Command Prompt** or **PowerShell**:

```bat
python --version
node --version
npm --version
```

All three must return a version number. If any fails, install that tool first.

### 2. Get the application

```bat
:: Option A: clone with Git
git clone https://github.com/your-org/orchestrator.git C:\Orchestrator
cd C:\Orchestrator

:: Option B: extract the downloaded ZIP to C:\Orchestrator
```

### 3. Run the start script

```bat
start.bat
```

The script:
- Creates `backend\.venv` (Python virtual environment)
- Installs Python dependencies: `pip install -r requirements.txt`
- Creates `backend\.env` from `backend\.env.example`
- Runs Alembic migrations
- Opens a background window running `uvicorn app.main:app` on port 8000
- Installs Node.js dependencies
- Starts the Vite dev server on port 5173

### 4. Verify

- Backend health: http://localhost:8000/health → `{"status":"ok"}`
- Frontend: http://localhost:5173
- API docs: http://localhost:8000/docs

---

## Linux Installation

### 1. Install Python 3.10+

**Ubuntu / Debian:**
```bash
sudo apt update
sudo apt install -y python3.12 python3.12-venv python3-pip
```

**Fedora / RHEL:**
```bash
sudo dnf install -y python3.12
```

### 2. Install Node.js 18+

```bash
# Using NodeSource (recommended)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### 3. Get and start the application

```bash
git clone https://github.com/your-org/orchestrator.git ~/orchestrator
cd ~/orchestrator
chmod +x start.sh
./start.sh
```

The start script creates the venv at `backend/.venv`, installs dependencies, runs migrations, starts the backend in a background process, and starts the frontend dev server in the foreground.

---

## macOS Installation

### 1. Install prerequisites using Homebrew

```bash
brew install python@3.12 node
```

Or install Python from [python.org](https://python.org) and Node.js from [nodejs.org](https://nodejs.org).

### 2. Get and start the application

```bash
git clone https://github.com/your-org/orchestrator.git ~/orchestrator
cd ~/orchestrator
chmod +x start.sh
./start.sh
```

---

## Switching to PostgreSQL

By default the application uses SQLite (`backend/orchestrator.db`). To use PostgreSQL:

### 1. Create a database

```sql
CREATE USER orchestrator WITH PASSWORD 'yourpassword';
CREATE DATABASE orchestrator OWNER orchestrator;
```

### 2. Update `orchestrator.yaml`

```yaml
database:
  url: "postgresql://orchestrator:yourpassword@localhost:5432/orchestrator"
```

Or set the environment variable directly in `backend/.env`:

```env
DATABASE_URL=postgresql://orchestrator:yourpassword@localhost:5432/orchestrator
```

### 3. Install the PostgreSQL driver

The driver (`psycopg2-binary`) is already listed in `requirements.txt` and installed by the start script. No additional steps needed.

### 4. Run migrations

```bash
cd backend
.venv/Scripts/activate   # Windows
# or
source .venv/bin/activate  # Linux/Mac

alembic upgrade head
```

---

## Manual Installation (without start scripts)

If you need full control, do this step by step:

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate   # Linux/Mac
# .venv\Scripts\activate    # Windows

pip install -r requirements.txt
cp .env.example .env        # then edit .env as needed
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

```bash
# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

---

## Upgrading

```bash
# Pull latest code
git pull origin main

# Re-run the start script — it handles everything
./start.sh       # Linux/Mac
start.bat        # Windows
```

The start script will:
- Skip venv creation if it already exists
- Skip npm install if `node_modules` is up to date
- Apply any new Alembic migrations automatically

If you are upgrading a production deployment, see [Deployment § Upgrading](09_deployment.md#upgrading).

---

## Uninstalling

The entire application is self-contained in its folder. To remove it:

1. Stop any running processes (close the terminal windows or kill uvicorn/vite).
2. Delete the application directory:
   ```bat
   rmdir /s /q C:\Orchestrator    :: Windows
   rm -rf ~/orchestrator          :: Linux/Mac
   ```
3. If you used PostgreSQL, drop the database:
   ```sql
   DROP DATABASE orchestrator;
   DROP USER orchestrator;
   ```

No registry entries, no system services, no global packages are created by the start scripts.

---

## Troubleshooting

### `python` not found on Windows
Reinstall Python from python.org and ensure **"Add to PATH"** is checked. Then open a **new** terminal.

### Port 8000 or 5173 already in use
Change the port in `orchestrator.yaml`:
```yaml
server:
  port: 8080
```
And update `frontend/vite.config.ts` proxy target if you change the backend port.

### `alembic upgrade head` fails
Check `DATABASE_URL` in `backend/.env`. For SQLite, ensure the backend directory is writable.

### Frontend shows blank page
- Is the backend running? Check http://localhost:8000/health
- Check the browser console (F12) for errors
- Ensure Vite proxy is pointing to the correct backend port in `frontend/vite.config.ts`
