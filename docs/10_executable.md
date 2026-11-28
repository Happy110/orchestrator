# Executable Guide

This guide explains how to build a self-contained `.exe` for the Job Orchestrator platform (Windows), and how to run it on another machine that has neither Python nor Node.js installed.

---

## What the Executable Contains

The `.exe` is a single-file bundle created by **PyInstaller** that includes:

- The entire Python runtime (3.12)
- All backend dependencies (FastAPI, SQLAlchemy, APScheduler, cryptography, etc.)
- The pre-built React frontend (from `frontend/dist/`)
- The `orchestrator.yaml` default configuration
- A launcher that starts Uvicorn in-process and optionally opens the browser

The resulting file is typically **50–120 MB**. When run, it extracts to a temporary directory and starts the platform. The SQLite database is stored next to the `.exe`.

---

## Prerequisites for Building

You need the **build machine** to have:

- Python 3.10+ with pip
- Node.js 18+
- PyInstaller: `pip install pyinstaller`
- All backend dependencies installed in the venv

The **target machine** (where the `.exe` will run) needs **nothing installed** — just Windows 10+.

---

## Building on Windows

```bat
cd executable
build.bat
```

The build script does the following:

1. **Builds the React frontend:** `cd frontend && npm run build`
2. **Installs PyInstaller** if not already installed
3. **Runs PyInstaller** with `orchestrator.spec` to bundle everything
4. **Copies the output** `orchestrator.exe` into the `executable/` folder
5. **Copies `orchestrator.yaml`** next to the `.exe` for user configuration

Build time: typically 2–5 minutes.

---

## Building on Linux / macOS

```bash
cd executable
chmod +x build.sh
./build.sh
```

> **Note:** A Linux build produces a Linux binary; a macOS build produces a macOS binary. Cross-compilation is not supported by PyInstaller. To produce a Windows `.exe` you must build on Windows.

---

## Running on Another Machine

1. Copy the `executable/` folder to the target machine. It contains:
   ```
   executable/
     orchestrator.exe        ← the application
     orchestrator.yaml       ← configuration (edit before running)
   ```

2. *(Optional)* Edit `orchestrator.yaml` to customise the port, timezone, or other settings.

3. Double-click `orchestrator.exe`, or run from a terminal:
   ```bat
   orchestrator.exe
   ```

4. The application:
   - Extracts itself to a temporary folder (first run takes a few seconds longer)
   - Creates `orchestrator.db` (SQLite database) in the same directory as the `.exe`
   - Starts the web server on the configured port (default `8000`)
   - Opens `http://localhost:8000` in the default browser

5. Navigate to **http://localhost:8000** if the browser did not open automatically.

---

## Configuration on the Target Machine

Edit `orchestrator.yaml` (in the same folder as the `.exe`) before or after first run:

```yaml
server:
  host: "127.0.0.1"   # Use 0.0.0.0 to share with other computers on the network
  port: 8000

database:
  url: "sqlite:///./orchestrator.db"   # Relative to the exe folder

scheduler:
  max_workers: 4

security:
  encryption_key: ""   # Leave empty for auto-derive; set a fixed key to persist secrets across restarts
```

> **Important:** The encryption key is derived from `SECRET_KEY`. If you delete `orchestrator.db` and recreate it, existing encrypted variable values will not be recoverable unless you set a fixed `ENCRYPTION_KEY`.

For a **production deployment using PostgreSQL**, update:

```yaml
database:
  url: "postgresql://user:password@dbhost:5432/orchestrator"
```

The `psycopg2-binary` driver is included in the bundle.

---

## Sharing with Other Computers on the Network

Change `server.host` in `orchestrator.yaml`:

```yaml
server:
  host: "0.0.0.0"   # Accept connections from all interfaces
  port: 8000
```

Other computers on the same network can then access the platform at `http://YOUR_IP:8000`.

> **Security note:** Exposing the platform on `0.0.0.0` without authentication or a firewall allows anyone on the network to run jobs. Only do this on a trusted internal network.

---

## Limitations of the Executable Bundle

| Limitation | Explanation |
|------------|-------------|
| SQLite only (by default) | PostgreSQL requires network access to a separate PostgreSQL server — the driver is included, but the server is not bundled. |
| No hot-reload | Code changes are not reflected without rebuilding the `.exe`. |
| Slower first launch | PyInstaller one-file bundles extract to a temp folder on first run (~5–10 seconds). |
| Windows Defender / antivirus | Some antivirus tools flag PyInstaller bundles as suspicious (false positive). Add an exclusion if needed. |
| No auto-update | Updates require building and distributing a new `.exe`. |
| Python venv runner limited | The Python runner creates virtual environments in a `venvs/` subdirectory next to the `.exe`. Ensure the target directory is writable. |
| ARM Windows | PyInstaller on ARM Windows (Surface Pro X, Snapdragon X) may require a native Python ARM build. |

---

## Installer for End-Users (Optional)

For a polished end-user experience, wrap the `.exe` with **Inno Setup** (free):

1. Download [Inno Setup](https://jrsoftware.org/isinfo.php).
2. Create a script that includes `orchestrator.exe` and `orchestrator.yaml`.
3. Set the install directory to `%LOCALAPPDATA%\Orchestrator`.
4. Add a Start Menu shortcut.
5. Compile to produce a `Orchestrator-Setup.exe`.

This gives users a standard Windows installer experience with an uninstaller.

---

## Troubleshooting

### "Windows protected your PC" (SmartScreen)

The `.exe` is not code-signed. Click **More info → Run anyway**. To avoid this for distributed builds, purchase a code-signing certificate and sign the binary with `signtool.exe`.

### Application starts but browser shows "connection refused"

The server may still be starting. Wait 5 seconds and refresh. Or open `http://localhost:8000/health` to check if it is responding.

### "orchestrator.db" is locked

Another instance of the application is already running. Check the system tray or task manager for a running `orchestrator.exe` process.

### Encrypted secrets stop working after moving the `.exe`

The encryption key is derived from `SECRET_KEY`. If `SECRET_KEY` is not set in `orchestrator.yaml`, it defaults to a development value. Set a fixed `ENCRYPTION_KEY` in `orchestrator.yaml` before creating any secrets, so it is portable across machines.
