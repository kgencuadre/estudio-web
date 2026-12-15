def test_columnas_crear_renombrar_reordenar_y_borrar(client, auth):
    res = client.get("/api/board", headers=auth)
    assert res.status_code == 200
    iniciales = res.json()["columns"]
    assert len(iniciales) >= 3

    creada = client.post("/api/board/columns", headers=auth, json={"name": "Revisión final"})
    assert creada.status_code == 201
    col_id = creada.json()["id"]
    assert creada.json()["name"] == "Revisión final"

    renombrada = client.patch(f"/api/board/columns/{col_id}", headers=auth, json={"name": "Control calidad"})
    assert renombrada.status_code == 200
    assert renombrada.json()["name"] == "Control calidad"

    ids = [c["id"] for c in iniciales]
    nuevo_orden = [col_id, *ids]
    reorden = client.put("/api/board/columns/reorder", headers=auth, json={"column_ids": nuevo_orden})
    assert reorden.status_code == 200

    despues = client.get("/api/board", headers=auth).json()["columns"]
    assert [c["id"] for c in despues] == nuevo_orden
    assert despues[0]["name"] == "Control calidad"

    borrada = client.delete(f"/api/board/columns/{col_id}", headers=auth)
    assert borrada.status_code == 200
    assert all(c["id"] != col_id for c in client.get("/api/board", headers=auth).json()["columns"])


def test_tarjetas_crear_mover_y_persistir(client, auth):
    cols = client.get("/api/board", headers=auth).json()["columns"]
    col_a, col_b = cols[0]["id"], cols[1]["id"]

    c1 = client.post("/api/board/cards", headers=auth, json={"column_id": col_a, "title": "Boda Ana"}).json()
    c2 = client.post("/api/board/cards", headers=auth, json={"column_id": col_a, "title": "Retrato Luis"}).json()

    # No se puede borrar una columna con tarjetas
    assert client.delete(f"/api/board/columns/{col_a}", headers=auth).status_code == 400

    # Mover c1 a col_b
    moved = client.post(f"/api/board/cards/{c1['id']}/move", headers=auth, json={"column_id": col_b, "position": 0})
    assert moved.status_code == 200
    assert moved.json()["column_id"] == col_b

    board = client.get("/api/board", headers=auth).json()["columns"]
    by_id = {c["id"]: c for c in board}
    assert [card["id"] for card in by_id[col_a]["cards"]] == [c2["id"]]
    assert [card["id"] for card in by_id[col_b]["cards"]] == [c1["id"]]
