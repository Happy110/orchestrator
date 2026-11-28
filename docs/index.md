# Job Orchestrator — Documentation

Welcome to the Job Orchestrator documentation. Use the links below to navigate.

---

## Contents

| # | Document | Description |
|---|----------|-------------|
| — | **[Overview](01_overview.md)** | What the platform is, feature list, tech stack, and system requirements |
| — | **[Quickstart](02_quickstart.md)** | Get up and running in 5 minutes |
| — | **[Installation](03_installation.md)** | Full installation guide for Windows, Linux, and macOS |
| — | **[Configuration](04_configuration.md)** | Every `orchestrator.yaml` option explained with defaults and env var equivalents |
| — | **[User Manual](05_user_manual.md)** | How to use every page and feature of the UI |
| — | **[File Reference](06_file_reference.md)** | Purpose and key exports of every file in the project |
| — | **[Architecture](07_architecture.md)** | Five architecture diagrams: Logical, Technical, Deployment, E2E Flow, and FMA overview |
| — | **[Failure Mode Analysis](08_fma.md)** | Failure modes, impacts, detection, and mitigations for every subsystem |
| — | **[Deployment](09_deployment.md)** | Production deployment: PostgreSQL, workers, reverse proxy, systemd, Windows service |
| — | **[Executable Guide](10_executable.md)** | Building and distributing the self-contained `.exe` bundle |

---

## Quick Reference

| Task | Where to look |
|------|--------------|
| First-time setup | [Quickstart](02_quickstart.md) |
| Change database to PostgreSQL | [Configuration § database](04_configuration.md#database) |
| Use a variable in a job command | [User Manual § Variables](05_user_manual.md#variables) |
| Run in production on Linux | [Deployment](09_deployment.md) |
| Understand why a job failed | [FMA § Job Execution](08_fma.md) |
| Build a `.exe` for distribution | [Executable Guide](10_executable.md) |
| Find a specific source file | [File Reference](06_file_reference.md) |

---

> **Version:** 1.0.0  
> **Stack:** Python 3.12 + FastAPI · React 18 + TypeScript · SQLite / PostgreSQL
