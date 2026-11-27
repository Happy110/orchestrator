"""Execution engine: scheduler wrapper, job executor, workflow engine and runners.

This package intentionally performs no imports at package level so that
lightweight modules (e.g. ``app.engine.triggers``) can be imported without
pulling in the whole engine.
"""
