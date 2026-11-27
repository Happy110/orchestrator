"""Runner registry.

Each job type maps to a :class:`BaseRunner` subclass. To add a new job type,
add the enum member to :class:`app.models.job.JobType`, implement a runner and
register it with :func:`register_runner` (see README "Adding new job types").
"""

import sys
from typing import Dict, Iterable, List, Optional, Type

from app.engine.runners.base import (
    IS_WINDOWS,
    BaseRunner,
    ExecutionContext,
    JobSpec,
    OutputBuffer,
    RunnerError,
    RunnerTimeoutError,
    RunnerUnavailableError,
    RunResult,
)
from app.engine.runners.command_runner import CommandRunner
from app.engine.runners.python_runner import PythonRunner
from app.engine.runners.shell_runner import ShellRunner, find_bash, find_powershell
from app.models.job import JobType

RUNNER_REGISTRY: Dict[JobType, Type[BaseRunner]] = {}


def register_runner(runner_cls: Type[BaseRunner], job_types: Optional[Iterable[JobType]] = None) -> None:
    """Register ``runner_cls`` for the given job types (defaults to ``runner_cls.job_types``)."""
    for job_type in job_types or runner_cls.job_types:
        RUNNER_REGISTRY[JobType(job_type)] = runner_cls


def get_runner_class(job_type: JobType) -> Type[BaseRunner]:
    try:
        return RUNNER_REGISTRY[JobType(job_type)]
    except (KeyError, ValueError) as exc:
        raise RunnerError(f"No runner registered for job type '{job_type}'") from exc


def runner_availability() -> List[Dict[str, object]]:
    """Report which job types can run on this host (used by /system/info)."""
    bash = find_bash()
    powershell = find_powershell()
    return [
        {
            "job_type": JobType.SHELL.value,
            "available": bash is not None,
            "executable": bash,
            "note": None if bash else "Install bash (Git for Windows on Windows) or set SHELL_EXECUTABLE",
        },
        {
            "job_type": JobType.PYTHON.value,
            "available": True,
            "executable": sys.executable,
            "note": "Each job runs in its own virtual environment",
        },
        {
            "job_type": JobType.COMMAND.value,
            "available": True,
            "executable": "cmd.exe" if IS_WINDOWS else "/bin/sh",
            "note": None,
        },
        {
            "job_type": JobType.POWERSHELL.value,
            "available": powershell is not None,
            "executable": powershell,
            "note": None if powershell else "Install PowerShell 7 (pwsh) or set POWERSHELL_EXECUTABLE",
        },
        {
            "job_type": JobType.BATCH.value,
            "available": IS_WINDOWS,
            "executable": "cmd.exe" if IS_WINDOWS else None,
            "note": None if IS_WINDOWS else "Batch jobs require a Windows host",
        },
    ]


register_runner(ShellRunner)
register_runner(PythonRunner)
register_runner(CommandRunner)

__all__ = [
    "BaseRunner",
    "CommandRunner",
    "ExecutionContext",
    "JobSpec",
    "OutputBuffer",
    "PythonRunner",
    "RUNNER_REGISTRY",
    "RunResult",
    "RunnerError",
    "RunnerTimeoutError",
    "RunnerUnavailableError",
    "ShellRunner",
    "get_runner_class",
    "register_runner",
    "runner_availability",
]
