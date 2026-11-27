"""Command runner: arbitrary system commands.

* Inline ``command`` values run through the platform shell
  (``/bin/sh -c`` on POSIX, ``cmd.exe /c`` on Windows), so pipes, redirects
  and ``&&`` work as expected. Multi-line commands on Windows are executed as
  a temporary ``.cmd`` script.
* ``script_path`` values are executed directly (an executable file, or a
  program on PATH, followed by arguments).
"""

import os
import shutil
from pathlib import Path
from typing import List, Mapping, Tuple

from app.engine.runners.base import (
    IS_WINDOWS,
    BaseRunner,
    ExecutionContext,
    JobSpec,
    RunnerError,
    RunResult,
    split_command_line,
)
from app.engine.runners.shell_runner import cmd_command_line
from app.models.job import JobType


class CommandRunner(BaseRunner):
    job_types = (JobType.COMMAND,)

    async def run(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> RunResult:
        env = self.build_env(job, execution, variables)
        cwd = self.resolve_working_dir(job, execution, variables, None)

        if job.script_path:
            executable, args = self._resolve_executable(job, execution, variables)
            return await self.run_process(
                [str(executable), *args], cwd=cwd, env=env, timeout=self.timeout
            )

        command = self.render(job.command or "", job, execution, variables).strip()
        if not command:
            raise RunnerError("Command is empty")

        if IS_WINDOWS:
            if "\n" in command:
                with self.temp_script(command, ".cmd", execution, newline="\r\n") as path:
                    return await self.run_process(
                        cmd_command_line(path, []), cwd=cwd, env=env, timeout=self.timeout
                    )
            comspec = os.environ.get("COMSPEC") or "cmd.exe"
            return await self.run_process(
                f'"{comspec}" /d /s /c "{command}"', cwd=cwd, env=env, timeout=self.timeout
            )

        shell = "/bin/sh" if os.path.exists("/bin/sh") else (shutil.which("sh") or "sh")
        return await self.run_process([shell, "-c", command], cwd=cwd, env=env, timeout=self.timeout)

    def _resolve_executable(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> Tuple[Path, List[str]]:
        try:
            script, args = self.resolve_script(job, execution, variables)
            if script is not None:
                return script, args
        except RunnerError:
            pass
        raw = self.render(job.script_path or "", job, execution, variables).strip()
        try:
            tokens = split_command_line(raw)
        except ValueError as exc:
            raise RunnerError(f"Unable to parse script_path: {exc}") from exc
        if not tokens:
            raise RunnerError("script_path is empty")
        found = shutil.which(tokens[0])
        if found is None:
            raise RunnerError(f"Executable not found: {tokens[0]}")
        return Path(found), tokens[1:]
