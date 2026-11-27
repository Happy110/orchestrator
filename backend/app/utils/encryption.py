"""Fernet based encryption for secret variables.

Keys:

* If ``ENCRYPTION_KEY`` is set (comma separated Fernet keys), the first key is
  used to encrypt and every key can decrypt (supports key rotation).
* A key derived from ``SECRET_KEY`` via HKDF-SHA256 is always appended as the
  last decryption key, so values encrypted before ``ENCRYPTION_KEY`` was
  configured remain readable.
"""

import base64
from functools import lru_cache
from typing import List, Optional

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.config import settings

MASK = "********"
_HKDF_SALT = b"job-orchestrator.variables.v1"
_HKDF_INFO = b"fernet-encryption-key"


class EncryptionError(Exception):
    """Raised when a value cannot be encrypted or decrypted."""


def derive_key(secret: str) -> bytes:
    """Derive a urlsafe base64 Fernet key from an arbitrary secret string."""
    hkdf = HKDF(algorithm=hashes.SHA256(), length=32, salt=_HKDF_SALT, info=_HKDF_INFO)
    return base64.urlsafe_b64encode(hkdf.derive(secret.encode("utf-8")))


def generate_key() -> str:
    """Generate a new random Fernet key (suitable for ENCRYPTION_KEY)."""
    return Fernet.generate_key().decode("ascii")


@lru_cache(maxsize=1)
def get_cipher() -> MultiFernet:
    keys: List[Fernet] = []
    if settings.ENCRYPTION_KEY:
        for raw_key in settings.ENCRYPTION_KEY.split(","):
            raw_key = raw_key.strip()
            if not raw_key:
                continue
            try:
                keys.append(Fernet(raw_key.encode("ascii")))
            except (ValueError, TypeError) as exc:
                raise EncryptionError(
                    "ENCRYPTION_KEY must contain valid Fernet keys "
                    "(32 url-safe base64-encoded bytes)"
                ) from exc
    keys.append(Fernet(derive_key(settings.SECRET_KEY)))
    return MultiFernet(keys)


def encrypt_value(plaintext: str) -> str:
    """Encrypt a string and return the Fernet token as text."""
    try:
        return get_cipher().encrypt(plaintext.encode("utf-8")).decode("ascii")
    except Exception as exc:  # noqa: BLE001
        raise EncryptionError(f"Unable to encrypt value: {exc}") from exc


def decrypt_value(token: str) -> str:
    """Decrypt a Fernet token produced by :func:`encrypt_value`."""
    try:
        return get_cipher().decrypt(token.encode("ascii")).decode("utf-8")
    except InvalidToken as exc:
        raise EncryptionError(
            "Unable to decrypt value - the encryption key may have changed"
        ) from exc
    except (ValueError, UnicodeError) as exc:
        raise EncryptionError(f"Malformed encrypted value: {exc}") from exc


def rotate_value(token: str) -> str:
    """Re-encrypt a token with the current primary key."""
    try:
        return get_cipher().rotate(token.encode("ascii")).decode("ascii")
    except InvalidToken as exc:
        raise EncryptionError("Unable to rotate value - unknown key") from exc


def mask_secret(value: Optional[str]) -> Optional[str]:
    """Return a fixed mask for non-empty secret values."""
    if value is None:
        return None
    return MASK if value else ""


def mask_in_text(text: str, secrets: List[str]) -> str:
    """Replace occurrences of secret values in free text (e.g. job output)."""
    if not text or not secrets:
        return text
    for secret in secrets:
        if secret and len(secret) >= 4 and secret in text:
            text = text.replace(secret, MASK)
    return text
