"""Comprobación de la firma que Meta añade a cada aviso de sus webhooks."""

import hashlib
import hmac


def valid_meta_signature(raw_body: bytes, signature: str, app_secret: str) -> bool:
    """Sin clave secreta no se puede comprobar el origen, así que se rechaza."""
    secret = app_secret.strip()
    if not secret:
        return False
    expected = "sha256=" + hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(signature.encode("utf-8"), expected.encode("utf-8"))
