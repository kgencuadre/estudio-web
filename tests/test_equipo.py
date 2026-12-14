"""Usuarios del equipo: «atención» no ve ajustes ni cobros totales, y cada respuesta tiene autor."""
from backend.main import app
from test_modulos import _usar

CLAVE = "clave-de-atencion"


def _crear(client, auth, name="Ana", password=CLAVE):
    return client.post("/api/admin/team", headers=auth, json={"name": name, "password": password})


def _entrar(client, name="Ana", password=CLAVE):
    result = client.post("/api/admin/login", json={"name": name, "password": password})
    assert result.status_code == 200, result.text
    return {"Authorization": f"Bearer {result.json()['token']}"}


def _conversacion(client):
    session = client.post("/api/chat/session").json()["session_id"]
    client.post("/api/chat", json={"session_id": session, "message": "Hola"})
    return session


def test_atencion_no_ve_ajustes_ni_cobros_totales(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, pedidos=True)  # con el módulo apagado respondería 404 y no probaría el permiso
    assert _crear(client, auth).status_code == 200
    staff = _entrar(client)

    for url in (
        "/api/admin/dashboard", "/api/admin/clients", "/api/admin/site-settings", "/api/admin/ai-config",
        "/api/admin/connections", "/api/admin/email-config", "/api/admin/drive-config", "/api/admin/team",
        "/api/admin/system/version", "/api/admin/passkeys", "/api/admin/orders", "/api/admin/calendar/ics-link",
    ):
        assert client.get(url, headers=staff).status_code == 403, url
    change = client.post("/api/admin/password", headers=staff, json={"current": "x", "new": "otra-clave-larga"})
    assert change.status_code == 403

    for url in ("/api/admin/conversations", "/api/admin/appointments"):
        assert client.get(url, headers=staff).status_code == 200, url
    login = client.post("/api/admin/login", json={"name": " ana ", "password": CLAVE}).json()
    assert login["role"] == "atencion"


def test_atencion_solo_llega_a_lo_permitido(client, auth, tmp_path, monkeypatch):
    """Toda ruta nueva queda cerrada para «atención» hasta que se abra a propósito."""
    _usar(tmp_path, monkeypatch, pedidos=True)
    _crear(client, auth)
    staff = _entrar(client)
    open_routes = set()
    for path, methods in app.openapi()["paths"].items():
        if not path.startswith(("/api/admin", "/api/whatsapp/simulate", "/api/instagram/simulate")):
            continue
        for method, spec in methods.items():
            if not spec.get("parameters") or all(p["name"] != "authorization" for p in spec["parameters"]):
                continue
            url = path.replace("{", "").replace("}", "")
            url = "/".join("1" if part.endswith("_id") else part for part in url.split("/"))
            status = client.request(method.upper(), url, headers=staff).status_code
            if status != 403:
                open_routes.add(f"{method.upper()} {path}")

    assert open_routes == {
        "GET /api/admin/conversations",
        "GET /api/admin/inbox/changes",
        "GET /api/admin/inbox/conversations/{conv_id}/messages",
        "POST /api/admin/conversations/{conv_id}/reply",
        "POST /api/admin/conversations/{conv_id}/reply-file",
        "GET /api/admin/inbox/counts",
        "GET /api/admin/inbox/search",
        "GET /api/admin/inbox/quick-replies", "POST /api/admin/inbox/quick-replies",
        "PUT /api/admin/inbox/quick-replies/{reply_id}", "DELETE /api/admin/inbox/quick-replies/{reply_id}",
        "PATCH /api/admin/inbox/conversations/{conv_id}",
        "PATCH /api/admin/inbox/messages/{message_id}",
        "POST /api/admin/inbox/messages/{message_id}/forward",
        "POST /api/admin/conversations/{conv_id}/draft-reply",
        "PATCH /api/admin/conversations/{conv_id}/toggle-ai",
        "PATCH /api/admin/conversations/{conv_id}/rename",
        "PATCH /api/admin/conversations/{conv_id}/archive",
        "PATCH /api/admin/conversations/{conv_id}/star",
        "PATCH /api/admin/conversations/{conv_id}/labels",
        "GET /api/admin/inbox/conversations/{conv_id}/care",
        "PUT /api/admin/inbox/conversations/{conv_id}/care",
        "POST /api/admin/inbox/conversations/{conv_id}/care/notes",
        "DELETE /api/admin/inbox/conversations/{conv_id}/care/notes/{note_id}",
        "GET /api/admin/appointments",
        "POST /api/admin/appointments",
        "PATCH /api/admin/appointments/{appt_id}",
        "DELETE /api/admin/appointments/{appt_id}",
        "GET /api/admin/push/config",
        "POST /api/admin/push/subscriptions",
        "DELETE /api/admin/push/subscriptions",
    }


def test_cada_respuesta_queda_con_su_autor_y_el_publico_no_lo_ve(client, auth):
    session = _conversacion(client)
    _crear(client, auth)
    staff = _entrar(client)
    conv_id = client.get("/api/admin/conversations", headers=staff).json()[0]["id"]

    client.post(f"/api/admin/conversations/{conv_id}/reply", headers=staff, json={"message": "Te ayudo yo"})
    client.post(f"/api/admin/conversations/{conv_id}/reply", headers=auth, json={"message": "Y yo"})

    messages = client.get("/api/admin/conversations", headers=auth).json()[0]["messages"]
    authors = {m["content"]: m["author"] for m in messages}
    assert authors["Te ayudo yo"] == "Ana"
    assert authors["Y yo"] == "Dueño"
    assert authors["Hola"] == ""
    public = client.get(f"/api/chat/{session}").json()["messages"]
    assert [m["author"] for m in public] == [""] * len(public)


def test_quitar_a_alguien_cierra_su_sesion(client, auth):
    user = _crear(client, auth).json()
    staff = _entrar(client)

    assert client.delete(f"/api/admin/team/{user['id']}", headers=auth).status_code == 200

    assert client.get("/api/admin/conversations", headers=staff).status_code == 401
    assert client.post("/api/admin/login", json={"name": "Ana", "password": CLAVE}).status_code == 401


def test_no_se_admiten_claves_cortas_ni_nombres_repetidos(client, auth):
    assert _crear(client, auth, password="corta").status_code == 400
    assert _crear(client, auth, name="  ").status_code == 400
    assert _crear(client, auth, name="Dueño").status_code == 400
    assert _crear(client, auth).status_code == 200
    assert _crear(client, auth, name="ANA").status_code == 400
    assert [u["name"] for u in client.get("/api/admin/team", headers=auth).json()] == ["Ana"]


def test_el_dueno_entra_igual_que_antes(client, auth):
    assert client.get("/api/admin/dashboard", headers=auth).status_code == 200
    wrong = client.post("/api/admin/login", json={"name": "Ana", "password": "audit-only-password"})
    assert wrong.status_code == 401
