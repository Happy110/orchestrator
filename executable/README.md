# Orchestrator — Executable Distribution

This folder contains everything needed to build a **self-contained executable** of the
Orchestrator Platform.  
The resulting `.exe` / binary bundles the Python backend, React frontend, and all
dependencies into a single folder you can copy to any machine — **no Python or Node.js
required** on the target.

---

## Contents

| File | Purpose |
|------|---------|
| `launcher.py` | Python entry point; reads config, runs migrations, starts uvicorn in-process |
| `orchestrator.spec` | PyInstaller spec — controls what gets bundled |
| `build.bat` | Windows build script (builds frontend → runs PyInstaller) |
| `build.sh` | Linux/macOS build script |
| `requirements-bundle.txt` | Pinned deps list for reproducible builds |

After a successful build, `dist/orchestrator/` is the distributable folder.

---

## Building (Windows)

### Prerequisites (on the **build machine**)
- Python 3.10 or later — [python.org](https://python.org)
- Node.js 18 or later — [nodejs.org](https://nodejs.org)
- Git (optional, for cloning)

### Steps

```bat
:: From the project root:
cd executable
build.bat
```

The script:
1. Runs `npm run build` → produces `frontend/dist/`
2. Installs Python deps + PyInstaller in `backend/.venv`
3. Runs `pyinstaller orchestrator.spec`
4. Copies `orchestrator.yaml` into `dist/orchestrator/`

Output: `executable/dist/orchestrator/orchestrator.exe`

---

## Building (Linux / macOS)

```bash
cd executable
chmod +x build.sh
./build.sh
```

Output: `executable/dist/orchestrator/orchestrator`

---

## Distributing

Copy the **entire** `dist/orchestrator/` folder to the target machine.  
The folder is self-contained and can live anywhere (e.g. `C:\Apps\orchestrator\`).

```
orchestrator/
  orchestrator.exe        ← run this
  orchestrator.yaml       ← edit this to configure
  _internal/              ← bundled libraries (do not delete)
  frontend_dist/          ← bundled React app (do not delete)
```

---

## Running on Another Machine

No Python or Node.js installation required.

```bat
:: Windows — double-click orchestrator.exe, or:
orchestrator.exe

:: With options:
orchestrator.exe --host 0.0.0.0 --port 8080 --workers 2

:: Custom config file:
orchestrator.exe --config D:\configs\orchestrator.yaml
```

```bash
# Linux/macOS
./orchestrator
./orchestrator --host 0.0.0.0 --port 8080
```

Then open **http://localhost:8000** in a browser.

---

## Configuration on the Target Machine

Edit `orchestrator.yaml` in the same directory as the executable:

```yaml
server:
  host: "0.0.0.0"   # expose to network
  port: 8000

database:
  url: "sqlite:///./orchestrator.db"   # default; persists in the exe directory
  # PostgreSQL:
  # url: "postgresql://user:pass@db-server:5432/orchestrator"

security:
  secret_key: "your-strong-random-key-here"

logging:
  level: "INFO"
  format: "text"
```

Restart the executable after editing.

---

## Installing as a Windows Service

Use [NSSM](https://nssm.cc/) (Non-Sucking Service Manager):

```bat
nssm install Orchestrator "C:\Apps\orchestrator\orchestrator.exe"
nssm set Orchestrator AppDirectory "C:\Apps\orchestrator"
nssm set Orchestrator AppParameters "--host 0.0.0.0 --port 8000"
nssm set Orchestrator Start SERVICE_AUTO_START
nssm start Orchestrator
```

---

## Installing as a systemd Service (Linux)

```ini
# /etc/systemd/system/orchestrator.service
[Unit]
Description=Orchestrator Job Scheduling Platform
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/orchestrator
ExecStart=/opt/orchestrator/orchestrator --host 0.0.0.0 --port 8000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable orchestrator
sudo systemctl start orchestrator
```

---

## Limitations of the Bundled Executable

| Limitation | Reason | Workaround |
|-----------|--------|-----------|
| No hot-reload | PyInstaller bundles are read-only | Dev mode: use `start.bat` instead |
| SQLite only (default) | Portable by design | Switch to PostgreSQL via `orchestrator.yaml` |
| Larger file size | All deps bundled | Expected — ~100–200 MB compressed |
| First launch is slower | Extraction on first run | Normal behavior for PyInstaller |

---

## Troubleshooting

**Missing DLL errors (Windows)**  
Install the [Visual C++ Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe).

**"App not found at port 8000"**  
Check the console window for error messages. Usually a port conflict — change `port` in `orchestrator.yaml`.

**Database errors on first run**  
The launcher runs Alembic migrations automatically. If it fails, check that the directory is writable.

**Antivirus flags the exe**  
PyInstaller bundles are sometimes flagged as false positives. Add an exclusion for the `orchestrator/` folder.
