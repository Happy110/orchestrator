# Production Deployment Guide

This guide walks through deploying Job Orchestrator in a production environment: PostgreSQL, multiple workers, TLS via Nginx, and running as a system service.

---

## Production Checklist

Before going live, complete every item in this checklist:

- [ ] Switch database to PostgreSQL
- [ ] Set a strong `SECRET_KEY` (32+ random characters)
- [ ] Set a strong `ENCRYPTION_KEY` (Fernet key)
- [ ] Build the React frontend (`npm run build`)
- [ ] Set `SERVE_FRONTEND=true` (default) so FastAPI serves the built frontend
- [ ] Set `CORS_ORIGINS` to your production domain only
- [ ] Set `LOG_FORMAT=json` for log aggregation
- [ ] Run with multiple Uvicorn workers
- [ ] Configure a reverse proxy (Nginx recommended)
- [ ] Set up TLS (HTTPS)
- [ ] Configure the application as a system service (auto-start, auto-restart)
- [ ] Set up regular database backups
- [ ] Test `/health` endpoint returns `{"status":"ok"}`

---

## Step 1 — Build the Frontend

```bash
cd frontend
npm install
npm run build
```

This creates `frontend/dist/` containing the optimised React application. FastAPI serves these files when `SERVE_FRONTEND=true` (the default).

---

## Step 2 — Configure `orchestrator.yaml` for Production

```yaml
server:
  host: "127.0.0.1"    # Listen on loopback; Nginx proxies from outside
  port: 8000
  reload: false
  workers: 4            # Match CPU core count

database:
  url: "postgresql://orchestrator:STRONG_PASSWORD@localhost:5432/orchestrator"
  pool_size: 10
  max_overflow: 20

scheduler:
  max_workers: 8        # Adjust to your workload
  timezone: "UTC"

execution:
  timeout: 3600

security:
  encryption_key: ""    # Set via environment variable instead (see below)
  cors_origins: "https://orchestrator.yourcompany.com"

logging:
  level: "INFO"
  format: "json"
  file: "/var/log/orchestrator/app.log"

monitoring:
  disk_path: "/"
```

---

## Step 3 — Set Production Environment Variables

Set these in `backend/.env` (or as actual shell environment variables in your service definition):

```env
SECRET_KEY=<generate with: python -c "import secrets; print(secrets.token_urlsafe(32))">
ENCRYPTION_KEY=<generate with: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())">
DATABASE_URL=postgresql://orchestrator:STRONG_PASSWORD@localhost:5432/orchestrator
```

**Never commit `.env` to source control.**

Generate the keys:

```bash
# SECRET_KEY
python -c "import secrets; print(secrets.token_urlsafe(32))"

# ENCRYPTION_KEY (Fernet)
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

---

## Step 4 — Prepare the Database

```bash
# Create PostgreSQL database (as postgres superuser)
sudo -u postgres psql -c "CREATE USER orchestrator WITH PASSWORD 'STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE orchestrator OWNER orchestrator;"

# Run migrations
cd backend
source .venv/bin/activate
alembic upgrade head
```

---

## Step 5 — Run Multiple Workers

For production, run Uvicorn with multiple worker processes:

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 4
```

> **Important:** With multiple workers, the in-memory SSE event manager is per-process. For fully reliable SSE with multiple workers, all workers would need a shared message bus (e.g. Redis pub/sub). For most workloads, a single worker with asyncio concurrency (or 2 workers with sticky sessions on the proxy) is sufficient.

---

## Linux — Systemd Service

Create a systemd service file so the application starts automatically and restarts on failure.

```ini
# /etc/systemd/system/orchestrator.service

[Unit]
Description=Job Orchestrator Platform
After=network.target postgresql.service
Requires=postgresql.service

[Service]
Type=exec
User=orchestrator
Group=orchestrator
WorkingDirectory=/opt/orchestrator/backend
Environment="PATH=/opt/orchestrator/backend/.venv/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin"
EnvironmentFile=/opt/orchestrator/backend/.env
ExecStart=/opt/orchestrator/backend/.venv/bin/uvicorn app.main:app \
    --host 127.0.0.1 \
    --port 8000 \
    --workers 4
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal
SyslogIdentifier=orchestrator

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable orchestrator
sudo systemctl start orchestrator
sudo systemctl status orchestrator

# View logs
sudo journalctl -u orchestrator -f
```

---

## Windows — Windows Service with NSSM

[NSSM](https://nssm.cc/) (Non-Sucking Service Manager) installs any application as a Windows service.

```powershell
# Download NSSM from https://nssm.cc/download
# Then (from an elevated prompt):

nssm install Orchestrator "C:\Orchestrator\backend\.venv\Scripts\uvicorn.exe"
nssm set Orchestrator AppParameters "app.main:app --host 127.0.0.1 --port 8000 --workers 2"
nssm set Orchestrator AppDirectory "C:\Orchestrator\backend"
nssm set Orchestrator AppEnvironmentExtra "PATH=C:\Orchestrator\backend\.venv\Scripts;%PATH%"
nssm set Orchestrator AppStdout "C:\Logs\orchestrator\stdout.log"
nssm set Orchestrator AppStderr "C:\Logs\orchestrator\stderr.log"
nssm set Orchestrator Start SERVICE_AUTO_START
nssm start Orchestrator
```

---

## Nginx Reverse Proxy

Place this in your Nginx sites-available:

```nginx
# /etc/nginx/sites-available/orchestrator

upstream orchestrator_backend {
    server 127.0.0.1:8000;
    keepalive 32;
}

server {
    listen 80;
    server_name orchestrator.yourcompany.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name orchestrator.yourcompany.com;

    # TLS — replace with your cert paths or use certbot
    ssl_certificate     /etc/letsencrypt/live/orchestrator.yourcompany.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/orchestrator.yourcompany.com/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    # SSE: disable buffering for event streams
    location /api/v1/executions/ {
        proxy_pass         http://orchestrator_backend;
        proxy_http_version 1.1;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_buffering    off;
        proxy_cache        off;
        proxy_read_timeout 86400s;    # Keep SSE alive
        chunked_transfer_encoding on;
    }

    # All other requests
    location / {
        proxy_pass         http://orchestrator_backend;
        proxy_http_version 1.1;
        proxy_set_header   Connection "";
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        client_max_body_size 50M;
    }
}
```

Enable and reload:

```bash
sudo ln -s /etc/nginx/sites-available/orchestrator /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## TLS with Let's Encrypt

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d orchestrator.yourcompany.com
```

Certbot auto-renews via a systemd timer or cron. Test renewal:

```bash
sudo certbot renew --dry-run
```

---

## Database Backups

### SQLite

```bash
# Simple file copy (safe because WAL mode)
cp /opt/orchestrator/backend/orchestrator.db /backups/orchestrator-$(date +%Y%m%d).db

# Cron: daily at 2am
0 2 * * * cp /opt/orchestrator/backend/orchestrator.db /backups/orchestrator-$(date +%Y\%m\%d).db
```

### PostgreSQL

```bash
# pg_dump
pg_dump -U orchestrator -h localhost orchestrator | gzip > /backups/orchestrator-$(date +%Y%m%d).sql.gz

# Cron: daily at 2am
0 2 * * * pg_dump -U orchestrator orchestrator | gzip > /backups/orchestrator-$(date +\%Y\%m\%d).sql.gz
```

---

## Upgrading

```bash
# 1. Pull latest code
cd /opt/orchestrator
git pull origin main

# 2. Activate venv and install new dependencies
cd backend
source .venv/bin/activate
pip install -r requirements.txt --upgrade

# 3. Build new frontend
cd ../frontend
npm install
npm run build

# 4. Apply new migrations
cd ../backend
alembic upgrade head

# 5. Restart the service
sudo systemctl restart orchestrator
```

---

## Monitoring in Production

- **Health endpoint:** `GET /health` — returns `{"status":"ok"}` or `{"status":"degraded"}`. Use this with an uptime monitoring tool (UptimeRobot, Pingdom, Datadog, etc.).
- **Logs:** With `LOG_FORMAT=json`, pipe logs to a log aggregator (ELK stack, Loki, Splunk, CloudWatch).
- **System Health:** Use the built-in System Health page (Settings → System Health) to monitor CPU, RAM, disk, and network.
- **Execution metrics:** Use the Dashboard page; build automated alerts if the Failed (24h) count exceeds your threshold.
