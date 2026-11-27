"""Runner base class and process execution helpers.

Processes are started with :class:`subprocess.Popen` and their pipes are read
by background threads that forward output to the event loop. This works with
every asyncio event loop implementation - notably the Windows selector loop
that ``uvicorn --reload`` uses, which cannot spawn asyncio subprocesses.
"""

import asyncio
import codecs
import os
import re
import shlex
import signal
import subprocess
import tempfile
import threading
from abc import ABC, abstractmethod
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import (
    IO,
    Any,
    Callable,
    ClassVar,
    Dict,
    Iterator,
    List,
    Mapping,
    NamedTuple,
    Optional,
    Sequence,
    Tuple,
    Union,
)

from app.config import settings
from app.models.job import JobType
from app.utils.datetime_utils import utcnow
from app.utils.logging import get_logger

IS_WINDOWS = os.name == "nt"
SYSTEM_PREFIX = "[orchestrator]"
TRUNCATION_NOTICE = "[orchestrator] ... earlier output truncated, showing the last {limit} characters ...\n"
# Never leak orchestrator credentials into job processes.
SENSITIVE_ENV_KEYS = frozenset({"SECRET_KEY", "ENCRYPTION_KEY", "DATABASE_URL"})

OutputCallback = Callable[[str, str], None]
Command = Union[Sequence[str], str]

_TEMPLATE_RE = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?)\s*\}\}")


class RunnerError(Exception):
    """A job could not be executed (bad configuration, missing interpreter...)."""

    def __init__(self, message: str, exit_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.exit_code = exit_code


class RunnerUnavailableError(RunnerError):
    """The interpreter required by a job type is not installed on this host."""


class RunnerTimeoutError(RunnerError):
    """The job exceeded its timeout and was terminated."""


class RunResult(NamedTuple):
    exit_code: int
    stdout: str
    stderr: str


@dataclass(frozen=True)
class JobSpec:
    """Immutable snapshot of a job, detached from the database session."""

    id: int
    name: str
    job_type: JobType
    command: Optional[str] = None
    script_path: Optional[str] = None
    working_dir: Optional[str] = None
    env_vars: Dict[str, str] = field(default_factory=dict)
    project: Optional[str] = None
    timeout: Optional[int] = None
    max_retries: int = 0
    retry_delay: int = 0

    @classmethod
    def from_model(cls, job: Any) -> "JobSpec":
        return cls(
            id=job.id,
            name=job.name,
            job_type=JobType(job.job_type),
            command=job.command,
            script_path=job.script_path,
            working_dir=job.working_dir,
            env_vars={
                str(key): "" if value is None else str(value)
                for key, value in (job.env_vars or {}).items()
            },
            project=job.project,
            timeout=job.timeout,
            max_retries=job.max_retries or 0,
            retry_delay=job.retry_delay or 0,
        )


@dataclass(frozen=True)
class ExecutionContext:
    """Information about the execution a runner is working on."""

    id: int
    trigger: str = "manual"
    workflow_execution_id: Optional[int] = None
    node_id: Optional[str] = None
    retry_count: int = 0


class OutputBuffer:
    """Accumulates a text stream, keeping at most ``limit`` trailing characters."""

    def __init__(self, limit: int) -> None:
        self.limit = max(1024, int(limit))
        self._chunks: List[str] = []
        self._size = 0
        self.total = 0
        self.truncated = False

    def append(self, text: str) -> None:
        if not text:
            return
        self._chunks.append(text)
        self._size += len(text)
        self.total += len(text)
        if self._size > self.limit * 2:
            self._compact()

    def _compact(self) -> None:
        joined = "".join(self._chunks)
        if len(joined) > self.limit:
            joined = joined[-self.limit:]
            self.truncated = True
        self._chunks = [joined] if joined else []
        self._size = len(joined)

    def getvalue(self) -> str:
        self._compact()
        text = self._chunks[0] if self._chunks else ""
        if self.truncated:
            return TRUNCATION_NOTICE.format(limit=self.limit) + text
        return text

    def __len__(self) -> int:
        return self._size


def render_template(
    text: str,
    variables: Mapping[str, str],
    job: JobSpec,
    execution: ExecutionContext,
) -> str:
    """Replace ``{{ var.NAME }}`` and built-in placeholders.

    Built-ins: ``job.id``, ``job.name``, ``job.project``, ``execution.id``,
    ``execution.trigger``, ``execution.attempt``, ``ds`` (YYYY-MM-DD, UTC),
    ``ds_nodash`` (YYYYMMDD) and ``ts`` (ISO timestamp, UTC). Unknown
    placeholders are left untouched.
    """
    if not text or "{{" not in text:
        return text
    now = utcnow()
    builtins = {
        "job.id": str(job.id),
        "job.name": job.name,
        "job.project": job.project or "",
        "execution.id": str(execution.id),
        "execution.trigger": execution.trigger,
        "execution.attempt": str(execution.retry_count + 1),
        "ds": now.strftime("%Y-%m-%d"),
        "ds_nodash": now.strftime("%Y%m%d"),
        "ts": now.isoformat(timespec="seconds") + "Z",
    }

    def _replace(match: "re.Match[str]") -> str:
        key = match.group(1)
        # {{ var.NAME }} — explicit prefix
        if key.startswith("var."):
            name = key[4:]
            return variables[name] if name in variables else match.group(0)
        # {{ NAME }} — built-in first, then fall through to any global variable
        if key in builtins:
            return builtins[key]
        if key in variables:
            return variables[key]
        return match.group(0)

    return _TEMPLATE_RE.sub(_replace, text)


def split_command_line(command: str) -> List[str]:
    """Split a command line into tokens using the host platform's rules."""
    if not IS_WINDOWS:
        return shlex.split(command)
    tokens = shlex.split(command, posix=False)
    return [
        token[1:-1] if len(token) >= 2 and token[0] == token[-1] and token[0] in "\"'" else token
        for token in tokens
    ]


def describe_command(command: Command) -> str:
    if isinstance(command, str):
        return command
    return subprocess.list2cmdline([str(part) for part in command])


def format_seconds(seconds: Optional[float]) -> str:
    if seconds is None:
        return "-"
    if float(seconds).is_integer():
        return f"{int(seconds)}s"
    return f"{seconds:.1f}s"


class BaseRunner(ABC):
    """Executes one attempt of a job and returns ``(exit_code, stdout, stderr)``.

    Subclasses implement :meth:`run` and typically delegate to
    :meth:`run_process`, which streams output through ``on_output`` and
    enforces the timeout. Cancellation is handled by cancelling the asyncio
    task awaiting :meth:`run`; the process tree is then terminated.
    """

    job_types: ClassVar[Tuple[JobType, ...]] = ()
    poll_interval: ClassVar[float] = 0.1
    kill_grace_seconds: ClassVar[float] = 5.0

    def __init__(
        self,
        timeout: Optional[float] = None,
        on_output: Optional[OutputCallback] = None,
        max_output_chars: Optional[int] = None,
    ) -> None:
        self.timeout: Optional[float] = float(timeout) if timeout and timeout > 0 else None
        self.on_output = on_output
        self.max_output_chars = int(max_output_chars or settings.MAX_OUTPUT_CHARS)
        # True once process output has been delivered through on_output.
        self.streamed = False
        self.logger = get_logger(f"app.engine.runners.{type(self).__name__}")

    @abstractmethod
    async def run(
        self,
        job: JobSpec,
        execution: ExecutionContext,
        variables: Mapping[str, str],
    ) -> RunResult:
        """Run the job once and return ``(exit_code, stdout, stderr)``."""

    # ------------------------------------------------------------------ output
    def emit(self, stream: str, text: str, *, system: bool = False) -> None:
        """Forward output to the executor. Must be called on the event loop thread."""
        if not text or self.on_output is None:
            return
        if not system:
            self.streamed = True
        try:
            self.on_output(stream, text)
        except Exception:  # noqa: BLE001 - output callbacks must never break a run
            self.logger.exception("Output callback failed")

    def system_message(self, message: str, stream: str = "stdout") -> None:
        self.emit(stream, f"{SYSTEM_PREFIX} {message}\n", system=True)

    # ----------------------------------------------------------- configuration
    def render(
        self, text: str, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> str:
        return render_template(text, variables, job, execution)

    def build_env(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> Dict[str, str]:
        """Environment for the job: host env + variables + job env_vars + ORCH_* metadata."""
        env = {
            key: value
            for key, value in os.environ.items()
            if key.upper() not in SENSITIVE_ENV_KEYS
        }
        for name, value in variables.items():
            env[name] = value
        for key, value in (job.env_vars or {}).items():
            env[str(key)] = self.render(str(value), job, execution, variables)
        env.update(
            {
                "ORCH_EXECUTION_ID": str(execution.id),
                "ORCH_JOB_ID": str(job.id),
                "ORCH_JOB_NAME": job.name,
                "ORCH_TRIGGER": execution.trigger,
                "ORCH_ATTEMPT": str(execution.retry_count + 1),
            }
        )
        if job.project:
            env["ORCH_PROJECT"] = job.project
        if execution.workflow_execution_id is not None:
            env["ORCH_WORKFLOW_EXECUTION_ID"] = str(execution.workflow_execution_id)
            env["ORCH_WORKFLOW_NODE_ID"] = execution.node_id or ""
        env["PYTHONUNBUFFERED"] = "1"
        env.setdefault("PYTHONIOENCODING", "utf-8")
        return env

    def configured_working_dir(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> Optional[Path]:
        if not job.working_dir:
            return None
        rendered = self.render(job.working_dir, job, execution, variables).strip()
        path = Path(os.path.expanduser(rendered))
        if not path.is_absolute():
            path = settings.workspace_path / path
        if not path.is_dir():
            raise RunnerError(f"Working directory does not exist: {path}")
        return path.resolve()

    def resolve_working_dir(
        self,
        job: JobSpec,
        execution: ExecutionContext,
        variables: Mapping[str, str],
        script: Optional[Path] = None,
    ) -> Path:
        """Explicit working_dir, else the script's directory, else the workspace."""
        configured = self.configured_working_dir(job, execution, variables)
        if configured is not None:
            return configured
        if script is not None:
            return script.parent
        workspace = settings.workspace_path
        workspace.mkdir(parents=True, exist_ok=True)
        return workspace

    def resolve_script(
        self, job: JobSpec, execution: ExecutionContext, variables: Mapping[str, str]
    ) -> Tuple[Optional[Path], List[str]]:
        """Resolve ``script_path`` into ``(absolute script path, extra arguments)``.

        ``script_path`` may contain arguments (``etl.py --date {{ ds }}``).
        Relative paths are resolved against the working directory (or the
        workspace directory when no working directory is configured).
        """
        if not job.script_path:
            return None, []
        raw = self.render(job.script_path, job, execution, variables).strip()
        if not raw:
            return None, []
        base = self.configured_working_dir(job, execution, variables) or settings.workspace_path

        def _locate(candidate: str) -> Optional[Path]:
            path = Path(os.path.expanduser(candidate))
            if not path.is_absolute():
                path = base / path
            return path.resolve() if path.is_file() else None

        found = _locate(raw)
        if found is not None:
            return found, []
        try:
            tokens = split_command_line(raw)
        except ValueError as exc:
            raise RunnerError(f"Unable to parse script_path: {exc}") from exc
        if tokens:
            found = _locate(tokens[0])
            if found is not None:
                return found, tokens[1:]
        raise RunnerError(f"Script file not found: {tokens[0] if tokens else raw}")

    @contextmanager
    def temp_script(
        self,
        content: str,
        suffix: str,
        execution: ExecutionContext,
        *,
        newline: str = "\n",
        encoding: str = "utf-8",
    ) -> Iterator[Path]:
        """Write inline script content to a temporary file that is removed afterwards."""
        fd, name = tempfile.mkstemp(prefix=f"orch_exec{execution.id}_", suffix=suffix)
        try:
            with os.fdopen(fd, "w", encoding=encoding, newline=newline) as handle:
                handle.write(content)
                if not content.endswith("\n"):
                    handle.write("\n")
            yield Path(name)
        finally:
            try:
                os.unlink(name)
            except OSError:
                pass

    # --------------------------------------------------------------- processes
    async def run_process(
        self,
        command: Command,
        *,
        cwd: Path,
        env: Mapping[str, str],
        timeout: Optional[float] = None,
    ) -> RunResult:
        """Run a process, stream its output and enforce ``timeout`` (seconds)."""
        if isinstance(command, str) and not IS_WINDOWS:
            raise RunnerError("String command lines are only supported on Windows")
        loop = asyncio.get_running_loop()
        stdout_buffer = OutputBuffer(self.max_output_chars)
        stderr_buffer = OutputBuffer(self.max_output_chars)

        popen_kwargs: Dict[str, Any] = {
            "cwd": str(cwd),
            "env": dict(env),
            "stdin": subprocess.DEVNULL,
            "stdout": subprocess.PIPE,
            "stderr": subprocess.PIPE,
        }
        if IS_WINDOWS:
            popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP | getattr(
                subprocess, "CREATE_NO_WINDOW", 0
            )
        else:
            popen_kwargs["start_new_session"] = True

        try:
            process = subprocess.Popen(command, **popen_kwargs)  # noqa: S603 - commands are user defined jobs
        except FileNotFoundError as exc:
            missing = exc.filename or describe_command(command)
            raise RunnerUnavailableError(f"Executable not found: {missing}") from exc
        except PermissionError as exc:
            raise RunnerError(f"Permission denied starting process: {exc}") from exc
        except (OSError, ValueError) as exc:
            raise RunnerError(f"Failed to start process: {exc}") from exc

        self.logger.debug("Process started", extra={"pid": process.pid, "command": describe_command(command)})
        readers = [
            threading.Thread(
                target=self._pump,
                args=(process.stdout, "stdout", stdout_buffer, loop),
                name=f"orch-stdout-{process.pid}",
                daemon=True,
            ),
            threading.Thread(
                target=self._pump,
                args=(process.stderr, "stderr", stderr_buffer, loop),
                name=f"orch-stderr-{process.pid}",
                daemon=True,
            ),
        ]
        for reader in readers:
            reader.start()

        deadline = loop.time() + timeout if timeout else None
        try:
            while process.poll() is None:
                if deadline is not None and loop.time() >= deadline:
                    self.system_message(
                        f"Timed out after {format_seconds(timeout)}; terminating process tree",
                        stream="stderr",
                    )
                    await self._terminate(process)
                    await self._join_readers(readers)
                    raise RunnerTimeoutError(f"Execution timed out after {format_seconds(timeout)}")
                await asyncio.sleep(self.poll_interval)
        except asyncio.CancelledError:
            self.system_message("Cancellation requested; terminating process tree", stream="stderr")
            await asyncio.shield(self._terminate_and_drain(process, readers))
            raise

        await self._join_readers(readers, timeout=2.0)
        exit_code = process.returncode if process.returncode is not None else -1
        return RunResult(exit_code, stdout_buffer.getvalue(), stderr_buffer.getvalue())

    def _pump(
        self,
        pipe: Optional[IO[bytes]],
        stream: str,
        buffer: OutputBuffer,
        loop: asyncio.AbstractEventLoop,
    ) -> None:
        """Reader thread: decode bytes incrementally and forward text to the loop."""
        if pipe is None:
            return
        decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
        pending_cr = ""
        read = getattr(pipe, "read1", None) or pipe.read
        try:
            while True:
                chunk = read(65536)
                if not chunk:
                    break
                text = pending_cr + decoder.decode(chunk)
                pending_cr = ""
                if text.endswith("\r"):
                    pending_cr = "\r"
                    text = text[:-1]
                text = text.replace("\r\n", "\n")
                if text:
                    self._deliver(loop, stream, buffer, text)
            tail = pending_cr + decoder.decode(b"", final=True)
            if tail:
                self._deliver(loop, stream, buffer, tail.replace("\r\n", "\n"))
        except (OSError, ValueError):
            pass
        finally:
            try:
                pipe.close()
            except OSError:
                pass

    def _deliver(
        self, loop: asyncio.AbstractEventLoop, stream: str, buffer: OutputBuffer, text: str
    ) -> None:
        buffer.append(text)
        if self.on_output is None:
            return
        try:
            loop.call_soon_threadsafe(self.emit, stream, text)
        except RuntimeError:
            pass  # event loop closed (server shutting down)

    async def _terminate_and_drain(self, process: subprocess.Popen, readers: List[threading.Thread]) -> None:
        await self._terminate(process)
        await self._join_readers(readers)

    async def _terminate(self, process: subprocess.Popen) -> None:
        """Terminate the process and all of its children."""
        if process.poll() is not None:
            return
        if IS_WINDOWS:
            try:
                await asyncio.to_thread(
                    subprocess.run,
                    ["taskkill", "/F", "/T", "/PID", str(process.pid)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                    timeout=30,
                    check=False,
                )
            except Exception:  # noqa: BLE001
                pass
        else:
            try:
                os.killpg(process.pid, signal.SIGTERM)
            except ProcessLookupError:
                return
            except OSError:
                process.terminate()
            if await self._wait_exit(process, self.kill_grace_seconds):
                return
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except OSError:
                pass
        if not await self._wait_exit(process, 5.0):
            try:
                process.kill()
            except OSError:
                pass
            await self._wait_exit(process, 5.0)

    @staticmethod
    async def _wait_exit(process: subprocess.Popen, timeout: float) -> bool:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while process.poll() is None:
            if loop.time() >= deadline:
                return False
            await asyncio.sleep(0.05)
        return True

    @staticmethod
    async def _join_readers(readers: List[threading.Thread], timeout: float = 5.0) -> None:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        for reader in readers:
            while reader.is_alive() and loop.time() < deadline:
                await asyncio.sleep(0.02)
        # Let output callbacks queued with call_soon_threadsafe run first.
        await asyncio.sleep(0)
        await asyncio.sleep(0)
