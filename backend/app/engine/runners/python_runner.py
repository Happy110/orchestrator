"""Python runner: executes scripts inside a per-job virtual environment.

* The venv lives in ``VENV_BASE_DIR/job_<id>`` and is created on first use.
* If a ``requirements.txt`` exists next to the script (or in the configured
  working directory for inline code) it is installed, and re-installed
  whenever its content changes (tracked with a SHA-256 marker file).
"""

import asyncio
import hashlib
import os
import shutil
import sys
from pathlib import Path
from typing import ClassVar, Dict, Mapping, Optional

from app.config import settings
from app.engine.runners.base import (
    IS_WINDOWS,
    SENSITIVE_ENV_KEYS,
    BaseRunner,
    ExecutionContext,
    JobSpec,
    RunnerError,
    RunResult,
)
from app.models.job import JobType

REQUIREMENTS_MARKER = ".requirements.sha256"
# Written once a venv has been created completely; venvs without it are rebuilt
# (e.g. when the server was stopped while the venv was being created).
READY_MARKER = ".orchestrator-venv-ready"


def venv_path_for(job_id: int) -> Path:
    return settings.venv_base_path / f"job_{job_id}"


def venv_bin_dir(venv_dir: Path) -> Path:
    return venv_dir / ("Scripts" if IS_WINDOWS else "bin")


def venv_python(venv_dir: Path) -> Path:
    return venv_bin_dir(venv_dir) / ("python.exe" if IS_WINDOWS else "python")


def remove_job_venv(job_id: int) -> None:
    """Delete a job's virtual environment (best effort)."""
    shutil.rmtree(venv_path_for(job_id), ignore_errors=True)


class PythonRunner(BaseRunner):
    job_types = (JobType.PYTHON,)
    setup_timeout: ClassVar[float] = 1800.0
    _venv_locks: ClassVar[Dict[str, asyncio.Lock]] = {}

    async def run(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> RunResult:
        script, args = self.resolve_script(job, execution, variables)
        cwd = self.resolve_working_dir(job, execution, variables, script)

        requirements: Optional[Path] = None
        if script is not None:
            requirements = script.parent / "requirements.txt"
        elif job.working_dir:
            requirements = cwd / "requirements.txt"
        if requirements is not None and not requirements.is_file():
            requirements = None

        venv_dir = venv_path_for(job.id)
        python = await self.ensure_venv(venv_dir, requirements)

        env = self.build_env(job, execution, variables)
        env.pop("PYTHONHOME", None)
        env["VIRTUAL_ENV"] = str(venv_dir)
        env["PATH"] = str(venv_bin_dir(venv_dir)) + os.pathsep + env.get("PATH", "")

        if script is not None:
            return await self.run_process(
                [str(python), "-u", str(script), *args], cwd=cwd, env=env, timeout=self.timeout
            )
        body = self.render(job.command or "", job, execution, variables)
        with self.temp_script(body, ".py", execution) as path:
            return await self.run_process(
                [str(python), "-u", str(path)], cwd=cwd, env=env, timeout=self.timeout
            )

    def _setup_env(self) -> Dict[str, str]:
        env = {
            key: value
            for key, value in os.environ.items()
            if key.upper() not in SENSITIVE_ENV_KEYS
        }
        env.pop("PYTHONHOME", None)
        env["PYTHONUNBUFFERED"] = "1"
        env["PIP_DISABLE_PIP_VERSION_CHECK"] = "1"
        env["PIP_NO_INPUT"] = "1"
        return env

    async def ensure_venv(self, venv_dir: Path, requirements: Optional[Path]) -> Path:
        """Create (or reuse) the venv and install requirements when they changed."""
        lock = self._venv_locks.setdefault(str(venv_dir), asyncio.Lock())
        async with lock:
            python = venv_python(venv_dir)
            ready_marker = venv_dir / READY_MARKER
            if not python.exists() or not ready_marker.exists():
                venv_dir.parent.mkdir(parents=True, exist_ok=True)
                if venv_dir.exists():
                    self.system_message("Removing incomplete virtual environment")
                    shutil.rmtree(venv_dir, ignore_errors=True)
                self.system_message(f"Creating virtual environment at {venv_dir}")
                result = await self.run_process(
                    [sys.executable, "-m", "venv", str(venv_dir)],
                    cwd=venv_dir.parent,
                    env=self._setup_env(),
                    timeout=self.setup_timeout,
                )
                if result.exit_code != 0 or not python.exists():
                    shutil.rmtree(venv_dir, ignore_errors=True)
                    raise RunnerError(
                        f"Failed to create virtual environment (exit code {result.exit_code})"
                    )
                ready_marker.write_text("ok", encoding="utf-8")

            if requirements is not None:
                digest = hashlib.sha256(requirements.read_bytes()).hexdigest()
                marker = venv_dir / REQUIREMENTS_MARKER
                current = marker.read_text(encoding="utf-8").strip() if marker.exists() else ""
                if current != digest:
                    self.system_message(f"Installing dependencies from {requirements}")
                    result = await self.run_process(
                        [
                            str(python),
                            "-m",
                            "pip",
                            "install",
                            "--disable-pip-version-check",
                            "--no-input",
                            "-r",
                            str(requirements),
                        ],
                        cwd=requirements.parent,
                        env=self._setup_env(),
                        timeout=self.setup_timeout,
                    )
                    if result.exit_code != 0:
                        raise RunnerError(
                            f"Installing requirements failed (pip exit code {result.exit_code})"
                        )
                    marker.write_text(digest, encoding="utf-8")
                    self.system_message("Dependencies installed")
            return python
