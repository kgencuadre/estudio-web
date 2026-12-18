"""Mensajero P025: conversaciones por páginas con cursor estable."""
from datetime import datetime, timedelta, timezone

from backend import models
from backend.database import SessionLocal

URL = "/api/admin/conversations"
BASE = datetime(2026, 1, 1, tzinfo=timezone.utc)


def _crear(total, misma_hora=False, fijadas=()):
    with SessionLocal() as db:
        for n in range(total):
            hora = BASE if misma_hora else BASE + timedelta(minutes=n // 3)
            db.add(models.Conversation(
                channel="web", session_key=f"s{n}", phone=f"{n}", contact_name=f"C{n}",
                pinned=n in fijadas, created_at=hora, updated_at=hora,
            ))
        db.commit()


def _todas(client, auth, limite):
    vistas, cursor = [], None
    while True:
        params = {"limit": limite, **({"before": cursor} if cursor else {})}
        res = client.get(URL, params=params, headers=auth)
        assert res.status_code == 200
        pagina = res.json()
        vistas += [c["id"] for c in pagina]
        cursor = res.headers.get("X-Next-Cursor")
        if not cursor:
            return vistas


def test_450_conversaciones_en_paginas_de_100_sin_repetidas_ni_faltantes(client, auth):
    _crear(450, fijadas={3, 200, 449})
    sin_paginar = [c["id"] for c in client.get(URL, params={"limit": 5000}, headers=auth).json()]
    paginado = _todas(client, auth, 100)
    assert len(paginado) == 450 and len(set(paginado)) == 450
    assert paginado == sin_paginar


def test_orden_estable_si_todas_tienen_la_misma_hora(client, auth):
    _crear(250, misma_hora=True, fijadas={10, 11})
    paginado = _todas(client, auth, 60)
    assert len(set(paginado)) == 250
    assert paginado == sorted(paginado[:2], reverse=True) + sorted(paginado[2:], reverse=True)
    assert set(paginado[:2]) == {11, 12}


def test_ultima_pagina_no_trae_cursor_y_la_llena_si_hay_mas(client, auth):
    _crear(5)
    res = client.get(URL, params={"limit": 2}, headers=auth)
    assert len(res.json()) == 2 and res.headers.get("X-Next-Cursor")
    assert "X-Next-Cursor" not in client.get(URL, params={"limit": 5}, headers=auth).headers


def test_sin_parametros_recibe_lo_mismo_que_antes(client, auth):
    _crear(130)
    res = client.get(URL, headers=auth)
    assert len(res.json()) == 100
    assert res.headers.get("X-Next-Cursor")


def test_cursor_invalido_da_422(client, auth):
    assert client.get(URL, params={"before": "basura"}, headers=auth).status_code == 422
    assert client.get(URL, params={"before": "1,no-es-fecha,3"}, headers=auth).status_code == 422
