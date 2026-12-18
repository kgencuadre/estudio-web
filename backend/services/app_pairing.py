"""Códigos de emparejamiento de 6 cifras para enlazar un móvil con el panel."""
import hmac
import secrets
import time
from dataclasses import dataclass
from threading import Lock

CODE_DIGITS = 6
CODE_SECONDS = 600
MAX_LIVE_CODES = 3
MAX_FAILURES = 30  # tope global, sin mirar la IP (que puede ser compartida o falsa)
FAILURE_WINDOW_SECONDS = 600


@dataclass(frozen=True)
class PairCode:
    code: str
    expires_at: float


_live: list[PairCode] = []  # del más viejo al más nuevo
_failures: list[float] = []
_lock = Lock()


class PairingLocked(Exception):
    """Demasiados códigos equivocados en poco tiempo, vengan de donde vengan."""


def _now() -> float:
    return time.time()


def _prune(now: float) -> None:
    _live[:] = [c for c in _live if c.expires_at > now]


def create_code() -> PairCode:
    """Código nuevo; si ya hay 3 vivos se descarta el más viejo."""
    with _lock:
        now = _now()
        _prune(now)
        taken = {c.code for c in _live}
        code = f"{secrets.randbelow(10**CODE_DIGITS):0{CODE_DIGITS}d}"
        while code in taken:
            code = f"{secrets.randbelow(10**CODE_DIGITS):0{CODE_DIGITS}d}"
        pair = PairCode(code=code, expires_at=now + CODE_SECONDS)
        _live.append(pair)
        del _live[:-MAX_LIVE_CODES]
        return pair


def redeem_code(code: str) -> bool:
    """Gasta el código si está vivo. Compara sin cortar al primer acierto."""
    with _lock:
        now = _now()
        _prune(now)
        _failures[:] = [t for t in _failures if t > now - FAILURE_WINDOW_SECONDS]
        if len(_failures) >= MAX_FAILURES:
            raise PairingLocked
        match = None
        for live in _live:
            if hmac.compare_digest(live.code.encode(), code.strip().encode()):
                match = live
        if match is None:
            _failures.append(now)
            return False
        _live.remove(match)
        return True
