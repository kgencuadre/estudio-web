from datetime import date, timedelta


def test_filtros_y_entregas_ordenadas_coinciden_con_la_base(client, auth):
    cols = client.get("/api/board", headers=auth).json()["columns"]
    col_id = cols[0]["id"]
    today = date.today()
    ayer = (today - timedelta(days=1)).isoformat()
    manana = (today + timedelta(days=1)).isoformat()
    proximo_mes = (today + timedelta(days=40)).isoformat()

    c1 = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": col_id, "title": "Vencida Ana", "assigned_to": "Ana", "priority": "alta", "labels": ["VIP"], "due_date": ayer},
    ).json()
    c2 = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": col_id, "title": "Mañana Luis", "assigned_to": "Luis", "priority": "normal", "labels": ["Boda"], "due_date": manana},
    ).json()
    c3 = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": col_id, "title": "Lejana Ana", "assigned_to": "Ana", "priority": "baja", "labels": ["VIP"], "due_date": proximo_mes},
    ).json()

    # Filtro por responsable
    por_ana = client.get("/api/board?assigned_to=Ana", headers=auth).json()
    ids_ana = [c["id"] for col in por_ana["columns"] for c in col["cards"]]
    assert set(ids_ana) == {c1["id"], c3["id"]}

    # Filtro por etiqueta y prioridad
    por_label = client.get("/api/board?label=Boda&priority=normal", headers=auth).json()
    ids_label = [c["id"] for col in por_label["columns"] for c in col["cards"]]
    assert ids_label == [c2["id"]]

    # Filtro solo atrasadas
    atrasadas = client.get("/api/board?overdue=true", headers=auth).json()
    ids_atrasadas = [c["id"] for col in atrasadas["columns"] for c in col["cards"]]
    assert ids_atrasadas == [c1["id"]]

    # Entregas de esta semana ordenadas (incluye vencidas + próximas 7 días)
    semana = client.get("/api/board/deliveries?scope=week", headers=auth).json()
    assert [c["id"] for c in semana["cards"]] == [c1["id"], c2["id"]]
    assert semana["overloaded_days"] == []
