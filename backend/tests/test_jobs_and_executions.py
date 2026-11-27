"""API tests for jobs and executions (runs, retries, timeouts, cancellation)."""

import time
from typing import Any, Callable, Dict

import pytest
from fastapi.testclient import TestClient

from app.engine.runners.base import IS_WINDOWS
from app.engine.runners.shell_runner import find_bash, find_powershell
from tests.conftest import python_command, unique

API = "/api/v1"


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["database"] == "ok"
    assert response.headers.get("X-Request-ID")


def test_job_crud_and_validation(client: TestClient, make_job: Callable[..., Dict[str, Any]]) -> None:
    job = make_job(description="first", env_vars={"MODE": "test", "COUNT": 3})
    assert job["env_vars"] == {"MODE": "test", "COUNT": "3"}
    assert job["last_execution"] is None

    # duplicate name
    duplicate = client.post(f"{API}/jobs", json={"name": job["name"], "job_type": "command", "command": "echo"})
    assert duplicate.status_code == 409

    # neither command nor script_path
    invalid = client.post(f"{API}/jobs", json={"name": unique("bad"), "job_type": "shell"})
    assert invalid.status_code == 422

    updated = client.put(f"{API}/jobs/{job['id']}", json={"description": "changed", "max_retries": 2})
    assert updated.status_code == 200
    assert updated.json()["description"] == "changed"
    assert updated.json()["max_retries"] == 2

    listing = client.get(f"{API}/jobs", params={"search": job["name"], "page_size": 5}).json()
    assert listing["total"] == 1 and listing["items"][0]["id"] == job["id"]

    clone = client.post(f"{API}/jobs/{job['id']}/clone")
    assert clone.status_code == 201
    assert clone.json()["name"] == f"{job['name']} (copy)"

    assert client.delete(f"{API}/jobs/{clone.json()['id']}").status_code == 204
    assert client.get(f"{API}/jobs/{clone.json()['id']}").status_code == 404


def test_run_job_success(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job()
    response = client.post(f"{API}/jobs/{job['id']}/run")
    assert response.status_code == 202
    execution = response.json()
    assert execution["status"] in {"pending", "running"}

    final = wait_for_execution(execution["id"])
    assert final["status"] == "success", final
    assert final["exit_code"] == 0
    assert "hello from job" in final["stdout"]
    assert final["duration_seconds"] is not None

    logs = client.get(f"{API}/executions/{execution['id']}/logs").json()
    assert logs["is_live"] is False and "hello from job" in logs["stdout"]

    job_after = client.get(f"{API}/jobs/{job['id']}").json()
    assert job_after["last_execution"]["status"] == "success"


def test_failed_job_retries_and_manual_retry(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job(
        command=python_command("import sys; print('boom'); sys.exit(3)"),
        max_retries=1,
        retry_delay=0,
    )
    execution = client.post(f"{API}/jobs/{job['id']}/run").json()
    final = wait_for_execution(execution["id"])
    assert final["status"] == "failed"
    assert final["exit_code"] == 3
    assert final["retry_count"] == 1
    assert "Retrying" in final["stdout"]

    retry = client.post(f"{API}/executions/{execution['id']}/retry")
    assert retry.status_code == 202
    assert retry.json()["retry_of_id"] == execution["id"]
    wait_for_execution(retry.json()["id"])

    failed = client.get(f"{API}/executions", params={"job_id": job["id"], "status": "failed"}).json()
    assert failed["total"] == 2


def test_timeout_and_cancel(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    slow = make_job(command=python_command("import time; time.sleep(30)"), timeout=1)
    execution = client.post(f"{API}/jobs/{slow['id']}/run").json()
    final = wait_for_execution(execution["id"], timeout=30)
    assert final["status"] == "failed"
    assert "timed out" in (final["error_message"] or "").lower()

    long_job = make_job(command=python_command("import time; print('started', flush=True); time.sleep(60)"))
    execution = client.post(f"{API}/jobs/{long_job['id']}/run").json()
    deadline = time.time() + 20
    while client.get(f"{API}/executions/{execution['id']}").json()["status"] != "running":
        assert time.time() < deadline, "execution never started"
        time.sleep(0.1)
    started = time.time()
    cancelled = client.post(f"{API}/executions/{execution['id']}/cancel")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert time.time() - started < 15
    assert client.post(f"{API}/executions/{execution['id']}/cancel").status_code == 409


def test_inactive_job_cannot_run(client: TestClient, make_job: Callable[..., Dict[str, Any]]) -> None:
    job = make_job(is_active=False)
    assert client.post(f"{API}/jobs/{job['id']}/run").status_code == 409


@pytest.mark.skipif(not IS_WINDOWS, reason="batch jobs require Windows")
def test_batch_job(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job(job_type="batch", command="@echo off\r\necho hello batch\r\nexit /b 0")
    final = wait_for_execution(client.post(f"{API}/jobs/{job['id']}/run").json()["id"])
    assert final["status"] == "success", final
    assert "hello batch" in final["stdout"]


@pytest.mark.skipif(find_powershell() is None, reason="PowerShell not installed")
def test_powershell_job(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job(job_type="powershell", command='Write-Output "hello $env:ORCH_JOB_NAME"')
    final = wait_for_execution(client.post(f"{API}/jobs/{job['id']}/run").json()["id"], timeout=90)
    assert final["status"] == "success", final
    assert f"hello {job['name']}" in final["stdout"]


@pytest.mark.skipif(find_bash() is None, reason="bash not installed")
def test_shell_job(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job(job_type="shell", command='echo "attempt $ORCH_ATTEMPT"\nexit 0')
    final = wait_for_execution(client.post(f"{API}/jobs/{job['id']}/run").json()["id"])
    assert final["status"] == "success", final
    assert "attempt 1" in final["stdout"]


@pytest.mark.slow
def test_python_job_runs_in_venv(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job(
        job_type="python",
        command="import sys, os\nprint('venv:', os.environ.get('VIRTUAL_ENV'))\nprint(sys.prefix)",
    )
    final = wait_for_execution(client.post(f"{API}/jobs/{job['id']}/run").json()["id"], timeout=240)
    assert final["status"] == "success", final
    assert f"job_{job['id']}" in final["stdout"]
    assert "Creating virtual environment" in final["stdout"]


def test_dashboard_and_system_info(client: TestClient) -> None:
    stats = client.get(f"{API}/dashboard/stats")
    assert stats.status_code == 200
    body = stats.json()
    assert len(body["executions_by_day"]) == 7
    assert body["total_jobs"] >= 1

    info = client.get(f"{API}/system/info").json()
    assert info["scheduler_running"] is True
    assert {runner["job_type"] for runner in info["runners"]} == {
        "shell",
        "python",
        "command",
        "powershell",
        "batch",
    }
