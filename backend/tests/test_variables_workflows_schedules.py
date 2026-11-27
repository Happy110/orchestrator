"""API tests for variables, workflows and schedules."""

import time
from typing import Any, Callable, Dict

import pytest
from fastapi.testclient import TestClient

from tests.conftest import python_command, unique

API = "/api/v1"


def test_variables_are_masked_and_injected(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    greeting_name = unique("GREETING").replace("-", "_").upper()
    token_name = unique("TOKEN").replace("-", "_").upper()
    plain = client.post(f"{API}/variables", json={"name": greeting_name, "value": "hello-world"})
    assert plain.status_code == 201
    secret = client.post(
        f"{API}/variables",
        json={"name": token_name, "value": "super-secret-123", "var_type": "secret"},
    )
    assert secret.status_code == 201
    assert secret.json()["value"] == "********"
    assert secret.json()["is_encrypted"] is True

    invalid = client.post(f"{API}/variables", json={"name": unique("N").replace("-", "_"), "value": "x", "var_type": "integer"})
    assert invalid.status_code == 422

    code = (
        "import os; "
        f"print('template={{{{ var.{greeting_name} }}}}'); "
        f"print('env=' + os.environ['{greeting_name}']); "
        f"print('secret=' + os.environ['{token_name}'])"
    )
    job = make_job(command=python_command(code))
    final = wait_for_execution(client.post(f"{API}/jobs/{job['id']}/run").json()["id"])
    assert final["status"] == "success", final
    assert "template=hello-world" in final["stdout"]
    assert "env=hello-world" in final["stdout"]
    assert "super-secret-123" not in final["stdout"]
    assert "secret=********" in final["stdout"]

    # Keep secret when value omitted; converting secret -> string requires a value
    keep = client.put(f"{API}/variables/{secret.json()['id']}", json={"description": "api token"})
    assert keep.status_code == 200 and keep.json()["value"] == "********"
    downgrade = client.put(f"{API}/variables/{secret.json()['id']}", json={"var_type": "string"})
    assert downgrade.status_code == 422


def test_workflow_validation_and_runs(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_workflow_execution: Callable[..., Dict[str, Any]],
) -> None:
    first = make_job(command=python_command("print('step one')"))
    second = make_job(command=python_command("print('step two')"))
    failing = make_job(command=python_command("import sys; sys.exit(1)"))

    cyclic = client.post(
        f"{API}/workflows",
        json={
            "name": unique("cyclic"),
            "definition": {
                "nodes": [{"id": "a", "job_id": first["id"]}, {"id": "b", "job_id": second["id"]}],
                "edges": [{"source": "a", "target": "b"}, {"source": "b", "target": "a"}],
            },
        },
    )
    assert cyclic.status_code == 422

    unknown_job = client.post(
        f"{API}/workflows",
        json={"name": unique("unknown"), "definition": {"nodes": [{"id": "a", "job_id": 999999}], "edges": []}},
    )
    assert unknown_job.status_code == 422

    workflow = client.post(
        f"{API}/workflows",
        json={
            "name": unique("pipeline"),
            "definition": {
                "nodes": [
                    {"id": "extract", "job_id": first["id"], "position": {"x": 0, "y": 0}},
                    {"id": "load", "job_id": second["id"], "position": {"x": 200, "y": 0}},
                ],
                "edges": [{"source": "extract", "target": "load"}],
            },
        },
    )
    assert workflow.status_code == 201, workflow.text
    workflow_id = workflow.json()["id"]
    assert workflow.json()["node_count"] == 2

    run = client.post(f"{API}/workflows/{workflow_id}/run")
    assert run.status_code == 202
    final = wait_for_workflow_execution(run.json()["id"])
    assert final["status"] == "success", final
    assert [item["node_id"] for item in final["node_executions"]] == ["extract", "load"]
    assert all(item["status"] == "success" for item in final["node_executions"])

    # Failing upstream node -> downstream node is skipped
    updated = client.put(
        f"{API}/workflows/{workflow_id}",
        json={
            "definition": {
                "nodes": [
                    {"id": "extract", "job_id": failing["id"]},
                    {"id": "load", "job_id": second["id"]},
                ],
                "edges": [{"source": "extract", "target": "load"}],
            }
        },
    )
    assert updated.status_code == 200
    run = client.post(f"{API}/workflows/{workflow_id}/run").json()
    final = wait_for_workflow_execution(run["id"])
    assert final["status"] == "failed"
    statuses = {item["node_id"]: item for item in final["node_executions"]}
    assert statuses["extract"]["status"] == "failed"
    assert statuses["load"]["status"] == "cancelled"
    assert "Skipped" in statuses["load"]["error_message"]

    history = client.get(f"{API}/workflows/{workflow_id}/executions").json()
    assert len(history) == 2

    # Jobs used by a workflow cannot be deleted without force
    assert client.delete(f"{API}/jobs/{second['id']}").status_code == 409
    assert client.delete(f"{API}/workflows/{workflow_id}").status_code == 204


def test_schedule_crud_and_preview(client: TestClient, make_job: Callable[..., Dict[str, Any]]) -> None:
    job = make_job()
    schedule = client.post(
        f"{API}/schedules",
        json={"job_id": job["id"], "cron_expression": "*/5 * * * *", "timezone": "Asia/Kolkata"},
    )
    assert schedule.status_code == 201, schedule.text
    body = schedule.json()
    assert body["next_run"] is not None
    assert body["description"] == "Every 5 minutes"
    assert body["target_name"] == job["name"]

    bad = client.post(f"{API}/schedules", json={"job_id": job["id"], "cron_expression": "not a cron"})
    assert bad.status_code == 422
    both = client.post(
        f"{API}/schedules", json={"job_id": job["id"], "cron_expression": "* * * * *", "interval_seconds": 5}
    )
    assert both.status_code == 422

    disabled = client.post(f"{API}/schedules/{body['id']}/disable").json()
    assert disabled["is_enabled"] is False and disabled["next_run"] is None
    enabled = client.post(f"{API}/schedules/{body['id']}/enable").json()
    assert enabled["is_enabled"] is True and enabled["next_run"] is not None

    updated = client.put(f"{API}/schedules/{body['id']}", json={"interval_seconds": 120})
    assert updated.status_code == 200
    assert updated.json()["cron_expression"] is None
    assert updated.json()["description"] == "Every 2 minutes"

    preview = client.post(f"{API}/schedules/preview", json={"cron_expression": "0 9 * * 1-5", "count": 3})
    assert preview.status_code == 200
    assert len(preview.json()["next_runs"]) == 3

    timezones = client.get(f"{API}/schedules/timezones").json()
    assert "UTC" in timezones and "Asia/Kolkata" in timezones

    assert client.delete(f"{API}/schedules/{body['id']}").status_code == 204


@pytest.mark.slow
def test_interval_schedule_fires(
    client: TestClient,
    make_job: Callable[..., Dict[str, Any]],
    wait_for_execution: Callable[..., Dict[str, Any]],
) -> None:
    job = make_job(command=python_command("print('scheduled run')"))
    schedule = client.post(f"{API}/schedules", json={"job_id": job["id"], "interval_seconds": 1}).json()
    deadline = time.time() + 20
    executions: Dict[str, Any] = {"items": []}
    while time.time() < deadline:
        executions = client.get(f"{API}/executions", params={"job_id": job["id"], "trigger": "scheduled"}).json()
        if executions["items"]:
            break
        time.sleep(0.3)
    client.post(f"{API}/schedules/{schedule['id']}/disable")
    assert executions["items"], "schedule never fired"
    final = wait_for_execution(executions["items"][-1]["id"])
    assert final["status"] == "success"
    assert client.get(f"{API}/schedules/{schedule['id']}").json()["last_run"] is not None
