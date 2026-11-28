"""Infrastructure monitoring endpoints — system metrics via psutil."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter

router = APIRouter()


def _safe_import_psutil():
    try:
        import psutil
        return psutil
    except ImportError:
        return None


@router.get("", summary="Get infrastructure metrics")
def get_metrics() -> Dict[str, Any]:
    psutil = _safe_import_psutil()
    if psutil is None:
        return {"error": "psutil not installed — run: pip install psutil"}

    # CPU — interval=0 returns non-blocking instant reading (accurate on repeated calls)
    cpu_percent = psutil.cpu_percent(interval=0)
    cpu_count = psutil.cpu_count(logical=True)
    cpu_count_physical = psutil.cpu_count(logical=False)

    # Memory
    mem = psutil.virtual_memory()
    swap = psutil.swap_memory()

    # Disk — root partition
    try:
        import os
        disk_path = "/" if os.name != "nt" else "C:\\"
        disk = psutil.disk_usage(disk_path)
        disk_data = {
            "total_gb": round(disk.total / 1e9, 2),
            "used_gb": round(disk.used / 1e9, 2),
            "free_gb": round(disk.free / 1e9, 2),
            "percent": disk.percent,
        }
    except Exception:
        disk_data = {"error": "unavailable"}

    # Network I/O
    try:
        net = psutil.net_io_counters()
        net_data = {
            "bytes_sent_mb": round(net.bytes_sent / 1e6, 2),
            "bytes_recv_mb": round(net.bytes_recv / 1e6, 2),
            "packets_sent": net.packets_sent,
            "packets_recv": net.packets_recv,
        }
    except Exception:
        net_data = {"error": "unavailable"}

    return {
        "cpu": {
            "percent": cpu_percent,
            "count_logical": cpu_count,
            "count_physical": cpu_count_physical,
        },
        "memory": {
            "total_gb": round(mem.total / 1e9, 2),
            "used_gb": round(mem.used / 1e9, 2),
            "available_gb": round(mem.available / 1e9, 2),
            "percent": mem.percent,
        },
        "swap": {
            "total_gb": round(swap.total / 1e9, 2),
            "used_gb": round(swap.used / 1e9, 2),
            "percent": swap.percent,
        },
        "disk": disk_data,
        "network": net_data,
        "top_processes": [],
    }
