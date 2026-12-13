"""Limitador de tasa en memoria por IP para proteger endpoints públicos."""

import time
from collections import defaultdict, deque
from fastapi import HTTPException, Request

_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def check_rate_limit(request: Request, scope: str, max_requests: int = 30, window_seconds: int = 60) -> None:
    ip = (request.client.host if request.client else "unknown") or "unknown"
    key = f"{scope}:{ip}"
    now = time.monotonic()
    q = _BUCKETS[key]
    while q and q[0] <= now - window_seconds:
        q.popleft()
    if len(q) >= max_requests:
        raise HTTPException(
            status_code=429,
            detail="Demasiadas solicitudes en poco tiempo. Espera un momento e intenta nuevamente.",
        )
    q.append(now)
