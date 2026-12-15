"""Pruebas de P107n: cuestionarios previos al servicio."""
from test_modulos import _usar


def test_cuestionarios_plantillas_validacion_y_tablero(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, tablero=True)
    pkg = client.post("/api/admin/packages", headers=auth, json={
        "name": "Sesión Familiar",
        "price": 120000,
    }).json()
    cli = client.post("/api/admin/clients", headers=auth, json={
        "name": "Laura Vega",
        "phone": "+56955551234",
        "email": "laura@ejemplo.cl",
    }).json()

    board = client.get("/api/board", headers=auth).json()
    col_id = board["columns"][0]["id"]
    card = client.post("/api/board/cards", headers=auth, json={
        "column_id": col_id,
        "title": "Sesión Laura Vega",
        "client_id": cli["id"],
        "package_id": pkg["id"],
    }).json()

    # 1. Crear plantilla de cuestionario
    tpl_resp = client.post("/api/admin/questionnaire-templates", headers=auth, json={
        "name": "Briefing Familiar",
        "package_id": pkg["id"],
        "description": "Cuéntanos los detalles antes de la sesión.",
        "fields": [
            {"key": "personas", "label": "¿Cuántas personas asistirán?", "type": "number", "required": True},
            {"key": "estilo", "label": "Estilo preferido", "type": "select", "required": True, "options": ["Natural", "Estudio"]},
            {"key": "comentarios", "label": "Comentarios extra", "type": "longtext", "required": False},
        ],
    })
    assert tpl_resp.status_code == 201, tpl_resp.text
    tpl = tpl_resp.json()

    # 2. Crear cuestionario para el cliente y tarjeta; sin duplicar pendiente
    q1 = client.post("/api/admin/questionnaires", headers=auth, json={
        "template_id": tpl["id"],
        "client_id": cli["id"],
        "board_card_id": card["id"],
    })
    assert q1.status_code == 201, q1.text
    q_data = q1.json()
    q2 = client.post("/api/admin/questionnaires", headers=auth, json={
        "template_id": tpl["id"],
        "client_id": cli["id"],
        "board_card_id": card["id"],
    })
    assert q2.status_code in (200, 201)
    assert q2.json()["token"] == q_data["token"]

    token = q_data["token"]
    pub = client.get(f"/api/questionnaires/{token}")
    assert pub.status_code == 200
    assert pub.json()["status"] == "pendiente"

    # 3. Campo obligatorio vacío -> 422
    bad = client.post(f"/api/questionnaires/{token}/submit", json={
        "answers": {"personas": "4", "estilo": ""},
    })
    assert bad.status_code == 422

    # 4. Envío válido
    ok = client.post(f"/api/questionnaires/{token}/submit", json={
        "answers": {"personas": "4", "estilo": "Natural", "comentarios": "En parque"},
    })
    assert ok.status_code == 200, ok.text
    assert ok.json()["status"] == "respondido"

    # 5. Reenvío duplicado -> 409
    dup = client.post(f"/api/questionnaires/{token}/submit", json={
        "answers": {"personas": "5", "estilo": "Estudio"},
    })
    assert dup.status_code == 409

    # 6. Visible en ficha admin y en el tablero
    cli_qs = client.get(f"/api/admin/questionnaires?client_id={cli['id']}", headers=auth).json()
    assert len(cli_qs) == 1
    assert cli_qs[0]["answers"]["estilo"] == "Natural"

    board_after = client.get("/api/board", headers=auth).json()
    found_card = next(c for col in board_after["columns"] for c in col["cards"] if c["id"] == card["id"])
    assert len(found_card["questionnaires"]) == 1
    assert found_card["questionnaires"][0]["answers"]["personas"] == "4"


def test_cuestionario_token_invalido_404(client):
    assert client.get("/api/questionnaires/no-existe").status_code == 404
    assert client.post("/api/questionnaires/no-existe/submit", json={"answers": {}}).status_code == 404
