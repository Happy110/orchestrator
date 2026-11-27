"""Domain exceptions raised by the service layer.

Services stay HTTP-agnostic; ``app.main`` maps these to HTTP responses.
"""

from typing import Any, Optional


class AppError(Exception):
    status_code: int = 400

    def __init__(self, message: str, *, details: Optional[Any] = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class NotFoundError(AppError):
    status_code = 404


class ConflictError(AppError):
    status_code = 409


class ValidationError(AppError):
    status_code = 422


class ServiceUnavailableError(AppError):
    status_code = 503
