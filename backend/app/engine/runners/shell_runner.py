"""Shell runner: bash/sh scripts, PowerShell scripts and Windows batch files."""

import os
import shutil
import subprocess
from pathlib import Path
from typing import List, Mapping, Optional, Sequence

from app.config import settings
from app.engine.runners.base import (
    IS_WINDOWS,
    BaseRunner,
    ExecutionContext,
    JobSpec,
    RunnerUnavailableError,
    RunResult,
)
from app.models.job import JobType


def _windows_bash_candidates() -> List[Path]:
    roots = [
        os.environ.get("ProgramW6432"),
        os.environ.get("ProgramFiles"),
        os.environ.get("ProgramFiles(x86)"),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs") if os.environ.get("LOCALAPPDATA") else None,
    ]
    candidates: List[Path] = []
    for root in roots:
        if not root:
            continue
        candidates.append(Path(root) / "Git" / "bin" / "bash.exe")
        candidates.append(Path(root) / "Git" / "usr" / "bin" / "bash.exe")
    return candidates


def find_bash() -> Optional[str]:
    """Locate a POSIX shell. On Windows Git Bash is preferred over the WSL launcher."""
    if settings.SHELL_EXECUTABLE:
        return settings.SHELL_EXECUTABLE
    if IS_WINDOWS:
        for candidate in _windows_bash_candidates():
            if candidate.is_file():
                return str(candidate)
        found = shutil.which("bash")
        if found and "system32" not in found.lower() and "windowsapps" not in found.lower():
            return found
        return None
    return shutil.which("bash") or shutil.which("sh")


def find_powershell() -> Optional[str]:
    """Locate PowerShell 7 (pwsh) or Windows PowerShell."""
    if settings.POWERSHELL_EXECUTABLE:
        return settings.POWERSHELL_EXECUTABLE
    found = shutil.which("pwsh")
    if found:
        return found
    if IS_WINDOWS:
        return shutil.which("powershell")
    return None


def cmd_command_line(script: Path, args: Sequence[str]) -> str:
    """Build a ``cmd.exe /c`` command line that runs a batch file with arguments."""
    comspec = os.environ.get("COMSPEC") or "cmd.exe"
    inner = f'"{script}"'
    if args:
        inner += " " + subprocess.list2cmdline(list(args))
    return f'"{comspec}" /d /s /c "{inner}"'


def _posix_path(path: Path) -> str:
    # Git Bash understands C:/Users/... style paths.
    return path.as_posix() if IS_WINDOWS else str(path)


class ShellRunner(BaseRunner):
    """Runs shell (.sh/.bash), PowerShell (.ps1) and batch (.bat/.cmd) jobs.

    Each job either points to a script file (``script_path``) or contains an
    inline script body (``command``) which is written to a temporary file.
    """

    job_types = (JobType.SHELL, JobType.POWERSHELL, JobType.BATCH)

    async def run(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> RunResult:
        if job.job_type == JobType.POWERSHELL:
            return await self._run_powershell(job, execution, variables)
        if job.job_type == JobType.BATCH:
            return await self._run_batch(job, execution, variables)
        return await self._run_shell(job, execution, variables)

    async def _run_shell(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> RunResult:
        shell = find_bash()
        if not shell:
            raise RunnerUnavailableError(
                "No POSIX shell found. Install bash (Git for Windows provides one) "
                "or set SHELL_EXECUTABLE."
            )
        script, args = self.resolve_script(job, execution, variables)
        cwd = self.resolve_working_dir(job, execution, variables, script)
        env = self.build_env(job, execution, variables)
        if script is not None:
            return await self.run_process(
                [shell, _posix_path(script), *args], cwd=cwd, env=env, timeout=self.timeout
            )
        body = self.render(job.command or "", job, execution, variables)
        with self.temp_script(body, ".sh", execution, newline="\n") as path:
            return await self.run_process(
                [shell, _posix_path(path)], cwd=cwd, env=env, timeout=self.timeout
            )

    async def _run_powershell(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> RunResult:
        powershell = find_powershell()
        if not powershell:
            raise RunnerUnavailableError(
                "PowerShell was not found. Install PowerShell 7 (pwsh) or set POWERSHELL_EXECUTABLE."
            )
        base = [powershell, "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass"]
        script, args = self.resolve_script(job, execution, variables)
        cwd = self.resolve_working_dir(job, execution, variables, script)
        env = self.build_env(job, execution, variables)
        if script is not None:
            return await self.run_process(
                [*base, "-File", str(script), *args], cwd=cwd, env=env, timeout=self.timeout
            )
        body = self.render(job.command or "", job, execution, variables)
        # A UTF-8 BOM makes Windows PowerShell 5.1 read the script as UTF-8.
        with self.temp_script(
            body,
            ".ps1",
            execution,
            newline="\r\n" if IS_WINDOWS else "\n",
            encoding="utf-8-sig",
        ) as path:
            return await self.run_process(
                [*base, "-File", str(path)], cwd=cwd, env=env, timeout=self.timeout
            )

    async def _run_batch(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> RunResult:
        if not IS_WINDOWS:
            raise RunnerUnavailableError("Batch jobs can only run on Windows hosts")
        script, args = self.resolve_script(job, execution, variables)
        cwd = self.resolve_working_dir(job, execution, variables, script)
        env = self.build_env(job, execution, variables)
        if script is not None:
            return await self.run_process(
                cmd_command_line(script, args), cwd=cwd, env=env, timeout=self.timeout
            )
        body = self.render(job.command or "", job, execution, variables)
        with self.temp_script(body, ".cmd", execution, newline="\r\n") as path:
            return await self.run_process(
                cmd_command_line(path, []), cwd=cwd, env=env, timeout=self.timeout
            )
