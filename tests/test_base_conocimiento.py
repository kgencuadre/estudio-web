"""P096: base de conocimiento (preguntas frecuentes, documentos y preguntas sin respuesta)."""
from backend.database import SessionLocal
from backend.services.agent import build_system_instruction, get_or_create_ai_config, process_chat_message


def test_crud_base_conocimiento(client, auth):
    # Crear pregunta frecuente
    res_faq = client.post(
        "/api/admin/knowledge",
        json={
            "kind": "faq",
            "title": "¿Tienen estacionamiento?",
            "content": "Sí, contamos con estacionamiento gratuito para clientes.",
            "keywords": "estacionamiento, auto, aparcar",
        },
        headers=auth,
    )
    assert res_faq.status_code == 200, res_faq.text
    faq = res_faq.json()
    assert faq["kind"] == "faq"

    # Crear documento
    res_doc = client.post(
        "/api/admin/knowledge",
        json={
            "kind": "document",
            "title": "Política de cambios de fecha",
            "content": "Los cambios de fecha sin costo se aceptan hasta 48 horas antes.",
            "keywords": "cambio, reprogramar, politica",
        },
        headers=auth,
    )
    assert res_doc.status_code == 200, res_doc.text

    listing = client.get("/api/admin/knowledge", headers=auth).json()
    assert len(listing["entries"]) >= 2

    # Borrar
    del_res = client.delete(f"/api/admin/knowledge/{faq['id']}", headers=auth)
    assert del_res.status_code == 200


def test_pregunta_sin_respuesta_y_uso_en_siguiente_consulta(client, auth, monkeypatch):
    monkeypatch.setattr("backend.services.agent._generate_with_failover", lambda *a, **kw: "")

    # 1. Consulta desconocida queda registrada en «preguntas que no supe responder»
    with SessionLocal() as db:
        reply1, fallback1 = process_chat_message(
            db,
            channel="web",
            session_key="kb-test-1",
            user_message="¿Aceptan mascotas en el estudio?",
        )
        assert fallback1 is True
        assert "mascotas" not in reply1.lower()

    data = client.get("/api/admin/knowledge", headers=auth).json()
    pendientes = [q for q in data["unanswered"] if "mascotas" in q["question"].lower()]
    assert len(pendientes) == 1
    q_id = pendientes[0]["id"]

    # 2. El dueño responde la pregunta y se guarda en la base de conocimiento
    ans = client.post(
        f"/api/admin/knowledge/unanswered/{q_id}/answer",
        json={"answer": "Sí, las mascotas son bienvenidas en sesiones familiares.", "save_to_kb": True},
        headers=auth,
    )
    assert ans.status_code == 200, ans.text
    assert ans.json()["status"] == "answered"

    # 3. En la siguiente consulta se usa la respuesta añadida (sin clave y en instrucciones IA)
    with SessionLocal() as db:
        reply2, _ = process_chat_message(
            db,
            channel="web",
            session_key="kb-test-2",
            user_message="Hola, ¿aceptan mascotas?",
        )
        assert "mascotas son bienvenidas" in reply2.lower()

        cfg = get_or_create_ai_config(db)
        prompt = build_system_instruction(db, cfg, "web")
        assert "mascotas son bienvenidas" in prompt.lower()
