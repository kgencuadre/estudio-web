from io import BytesIO
from PIL import Image

from backend.database import SessionLocal
from backend.models import BoardCard
from backend.services.board import ensure_columns


def _png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (20, 20), "red").save(buf, format="PNG")
    return buf.getvalue()


def test_atencion_puede_actualizar_sus_tarjetas_y_no_las_ajenas(client, auth):
    # Crear usuario atención "Ana"
    assert client.post("/api/admin/team", headers=auth, json={"name": "Ana", "password": "clave-atencion-123"}).status_code == 200
    login = client.post("/api/admin/login", json={"name": "Ana", "password": "clave-atencion-123"})
    assert login.status_code == 200
    staff = {"Authorization": f"Bearer {login.json()['token']}"}

    cols = client.get("/api/board", headers=auth).json()["columns"]
    c_ana = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": cols[0]["id"], "title": "Trabajo de Ana", "assigned_to": "Ana"},
    ).json()
    c_otra = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": cols[0]["id"], "title": "Trabajo de otro", "assigned_to": "Luis"},
    ).json()

    # Ana puede mover y comentar su tarjeta
    assert client.post(f"/api/board/cards/{c_ana['id']}/move", headers=staff, json={"column_id": cols[1]["id"]}).status_code == 200
    comment = client.post(
        f"/api/board/cards/{c_ana['id']}/comments",
        headers=staff,
        data={"text": "Avance listo"},
    )
    assert comment.status_code == 201
    assert comment.json()["author"] == "Ana"

    # Ana no puede modificar la tarjeta asignada a Luis
    assert client.patch(f"/api/board/cards/{c_otra['id']}", headers=staff, json={"title": "Cambio"}).status_code == 403


def test_comentarios_con_adjunto_seguro_y_rechazo_de_peligroso(client, auth):
    cols = client.get("/api/board", headers=auth).json()["columns"]
    card = client.post("/api/board/cards", headers=auth, json={"column_id": cols[0]["id"], "title": "Revisión"}).json()

    # Adjunto peligroso (.html / script) se rechaza con 415
    bad = client.post(
        f"/api/board/cards/{card['id']}/comments",
        headers=auth,
        data={"text": "Mira esto"},
        files={"file": ("evil.html", b"<script>alert(1)</script>", "text/html")},
    )
    assert bad.status_code == 415

    # Adjunto válido (PNG) se guarda y se sirve
    good = client.post(
        f"/api/board/cards/{card['id']}/comments",
        headers=auth,
        data={"text": "Muestra aprobada"},
        files={"file": ("muestra.png", _png_bytes(), "image/png")},
    )
    assert good.status_code == 201
    att_url = good.json()["attachment_url"]
    assert att_url.startswith("/api/board/attachments/")
    assert client.get(att_url, headers=auth).status_code == 200

    # Editar la nota existente
    cid = good.json()["id"]
    upd = client.patch(f"/api/board/comments/{cid}", headers=auth, json={"text": "Muestra aprobada y editada"})
    assert upd.status_code == 200
    assert upd.json()["text"] == "Muestra aprobada y editada"
    assert client.patch(f"/api/board/comments/{cid}", headers=auth, json={"text": "   "}).status_code == 422
