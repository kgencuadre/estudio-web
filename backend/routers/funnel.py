import logging

from fastapi import APIRouter, Depends, HTTPException, Request

from backend.services import funnel
from backend.services.auth import verify_admin_token

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/admin/funnel", tags=["funnel"], dependencies=[Depends(verify_admin_token)])

DEFAULT_PORT = 8000


def _server_port(request: Request) -> int:
    server = request.scope.get("server")
    return int(server[1]) if server and server[1] else DEFAULT_PORT


@router.get("")
def get_status():
    return funnel.status()


@router.post("/enable")
def enable(request: Request):
    try:
        return funnel.enable(_server_port(request))
    except funnel.FunnelError as exc:
        logger.warning("Funnel: %s", exc)
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/disable")
def disable():
    try:
        return funnel.disable()
    except funnel.FunnelError as exc:
        logger.warning("Funnel: %s", exc)
        raise HTTPException(status_code=409, detail=str(exc)) from exc
