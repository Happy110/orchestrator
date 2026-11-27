"""Test configuration.

Environment variables must be set before the application is imported, so the
whole app runs against a throw-away SQLite database and temp directories.
"""

import os
import shutil
import sys
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, Iterator

_TMP_DIR = Path(tempfile.mkdtemp(prefix="orchestrator-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TMP_DIR / 'test.db').as_posix()}"
os.environ["VENV_BASE_DIR"] = str(_TMP_DIR / "venvs")
os.environ["WORKSPACE_DIR"] = str(_TMP_DIR / "workspace")
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest"
os.environ["LOG_LEVEL"] = "WARNING"
os.environ["EXECUTION_RETENTION_DAYS"] = "0"
os.environ["SERVE_FRONTEND"] = "false"
os.environ["SCHEDULER_MAX_WORKERS"] = "4"

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

PYTHON = sys.executable
TERMINAL = {"success", "failed", "cancelled"}


def python_command(code: str) -> str:
    """A cross-platform 'command' job running ``code`` with the test interpreter."""
    return f'"{PYTHON}" -c "{code}"'


def unique(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


@pytest.fixture(scope="session")
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client
    shutil.rmtree(_TMP_DIR, ignore_errors=True)


def _wait(fetch: Callable[[], Dict[str, Any]], timeout: float) -> Dict[str, Any]:
    deadline = time.time() + timeout
    data = fetch()
    while data["status"] not in TERMINAL:
        if time.time() > deadline:
            raise AssertionError(f"Timed out waiting for completion, last state: {data}")
        time.sleep(0.2)
        data = fetch()
    return data


@pytest.fixture()
def wait_for_execution(client: TestClient) -> Callable[..., Dict[str, Any]]:
    def _inner(execution_id: int, timeout: float = 60.0) -> Dict[str, Any]:
        return _wait(lambda: client.get(f"/api/v1/executions/{execution_id}").json(), timeout)

    return _inner


@pytest.fixture()
def wait_for_workflow_execution(client: TestClient) -> Callable[..., Dict[str, Any]]:
    def _inner(workflow_execution_id: int, timeout: float = 60.0) -> Dict[str, Any]:
        return _wait(
            lambda: client.get(f"/api/v1/workflow-executions/{workflow_execution_id}").json(), timeout
        )

    return _inner


@pytest.fixture()
def make_job(client: TestClient) -> Callable[..., Dict[str, Any]]:
    def _inner(**overrides: Any) -> Dict[str, Any]:
        payload: Dict[str, Any] = {
            "name": unique("job"),
            "job_type": "command",
            "command": python_command("print('hello from job')"),
        }
        payload.update(overrides)
        response = client.post("/api/v1/jobs", json=payload)
        assert response.status_code == 201, response.text
        return response.json()

    return _inner
