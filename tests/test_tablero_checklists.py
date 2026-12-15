from backend.database import SessionLocal
from backend.models import Package


def test_plantilla_por_servicio_se_copia_y_subtareas_se_marcan_y_reordenan(client, auth):
    with SessionLocal() as db:
        pkg = Package(name="Sesión Retrato", price=120, description="", deliverables="", is_active=True)
        db.add(pkg)
        db.commit()
        pkg_id = pkg.id

    # Definir plantilla de tareas para el servicio
    put = client.put(
        f"/api/board/templates/{pkg_id}",
        headers=auth,
        json={"tasks": ["Seleccionar fotos", "Retocar piel", "Subir a galería"]},
    )
    assert put.status_code == 200
    assert put.json()["checklist_template"] == ["Seleccionar fotos", "Retocar piel", "Subir a galería"]

    # Crear tarjeta vinculada al servicio
    cols = client.get("/api/board", headers=auth).json()["columns"]
    card = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": cols[0]["id"], "title": "Retrato Carla", "package_id": pkg_id},
    ).json()

    assert card["subtasks_total"] == 3
    assert card["subtasks_done"] == 0
    assert [s["title"] for s in card["subtasks"]] == ["Seleccionar fotos", "Retocar piel", "Subir a galería"]

    # Marcar primera subtarea y añadir una nueva
    s1_id = card["subtasks"][0]["id"]
    s2_id = card["subtasks"][1]["id"]
    s3_id = card["subtasks"][2]["id"]
    assert client.patch(f"/api/board/subtasks/{s1_id}", headers=auth, json={"done": True}).status_code == 200
    added = client.post(f"/api/board/cards/{card['id']}/subtasks", headers=auth, json={"title": "Avisar por WhatsApp"})
    assert added.status_code == 201
    s4_id = added.json()["id"]

    # Reordenar subtareas
    reordered = client.put(
        f"/api/board/cards/{card['id']}/subtasks/reorder",
        headers=auth,
        json={"subtask_ids": [s4_id, s3_id, s2_id, s1_id]},
    )
    assert reordered.status_code == 200

    board = client.get("/api/board", headers=auth).json()
    updated = next(c for col in board["columns"] for c in col["cards"] if c["id"] == card["id"])
    assert updated["subtasks_done"] == 1
    assert updated["subtasks_total"] == 4
    assert [s["id"] for s in updated["subtasks"]] == [s4_id, s3_id, s2_id, s1_id]
