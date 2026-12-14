"""P069: buscar en todos los mensajes y dentro de un chat."""
import time

import pytest

from backend.database import SessionLocal
from backend.models import Conversation, Message


def _chat(key: str, *texts: str, hidden: tuple[str, ...] = ()) -> tuple[int, list[int]]:
    db = SessionLocal()
    try:
        conv = Conversation(channel="web", session_key=key, contact_name=f"Contacto {key}")
        db.add(conv)
        db.flush()
        rows = [Message(conversation_id=conv.id, role="user", content=text) for text in texts]
        rows += [Message(conversation_id=conv.id, role="user", content=text, hidden=True) for text in hidden]
        db.add_all(rows)
        db.commit()
        return conv.id, [row.id for row in rows]
    finally:
        db.close()


def _search(client, auth, q: str, **extra) -> list[dict]:
    response = client.get("/api/admin/inbox/search", headers=auth, params={"q": q, **extra})
    assert response.status_code == 200, response.text
    return response.json()


def test_encuentra_en_todos_los_chats_lo_mas_nuevo_primero(client, auth):
    first, ids_first = _chat("buscar-a", "Quiero fotos de BODA", "otra cosa")
    second, ids_second = _chat("buscar-b", "la boda es en mayo")
    found = _search(client, auth, "boda")
    assert [(r["conversation_id"], r["message_id"]) for r in found] == [(second, ids_second[0]), (first, ids_first[0])]
    assert found[0]["contact_name"] == "Contacto buscar-b"
    assert "boda" in found[0]["content"]


def test_no_distingue_acentos_ni_mayusculas(client, auth):
    _chat("buscar-acentos", "La SESIÓN de Andrés")
    assert len(_search(client, auth, "sesion de andres")) == 1
    assert len(_search(client, auth, "Sesión")) == 1


def test_dentro_de_un_chat(client, auth):
    first, ids = _chat("buscar-dentro", "el precio", "sin nada", "precio final")
    _chat("buscar-fuera", "precio de otro")
    found = _search(client, auth, "precio", conversation_id=first)
    assert [r["message_id"] for r in found] == [ids[2], ids[0]]


def test_lo_quitado_de_la_bandeja_no_aparece(client, auth):
    _chat("buscar-oculto", "visible", hidden=("secreto escondido",))
    assert _search(client, auth, "escondido") == []


def test_un_texto_largo_se_recorta_alrededor_de_lo_buscado(client, auth):
    _chat("buscar-largo", "relleno " * 60 + "aguja " + "cola " * 60)
    content = _search(client, auth, "aguja")[0]["content"]
    assert "aguja" in content and len(content) <= 130 and content.startswith("…")


@pytest.mark.parametrize("q", ["", " a ", "x" * 101])
def test_rechaza_busquedas_vacias_o_enormes(client, auth, q):
    assert client.get("/api/admin/inbox/search", headers=auth, params={"q": q}).status_code == 422


def test_sin_permiso_no_se_busca(client):
    assert client.get("/api/admin/inbox/search", params={"q": "boda"}).status_code == 401


def test_traer_desde_el_mensaje_encontrado(client, auth):
    conv, ids = _chat("buscar-saltar", *[f"mensaje {i}" for i in range(120)])
    response = client.get(
        f"/api/admin/inbox/conversations/{conv}/messages", headers=auth, params={"before": ids[-50], "since": ids[3]},
    )
    assert [m["id"] for m in response.json()] == ids[3:-50]


def test_diez_mil_mensajes_en_menos_de_medio_segundo(client, auth):
    conv, _ = _chat("buscar-volumen", "la aguja del principio")
    db = SessionLocal()
    try:
        db.bulk_insert_mappings(Message, [
            {"conversation_id": conv, "role": "user", "content": f"Mensaje número {i} sobre la sesión de fotos " * 2}
            for i in range(10_000)
        ])
        db.commit()
    finally:
        db.close()

    start = time.perf_counter()
    found = _search(client, auth, "aguja")  # el más antiguo: hay que recorrerlos todos
    elapsed = time.perf_counter() - start

    assert len(found) == 1
    assert elapsed < 0.5, f"{elapsed * 1000:.0f} ms"
    assert len(_search(client, auth, "sesion")) == 50
