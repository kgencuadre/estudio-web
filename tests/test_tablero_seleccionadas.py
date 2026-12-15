from backend.database import SessionLocal
from backend.models import Client, Gallery, Package, Photo


def test_varias_tarjetas_por_cliente_y_fotos_seleccionadas_en_notas(client, auth):
    with SessionLocal() as db:
        cli = Client(name="Elena Cruz", phone="593994445566", email="elena@example.test")
        pkg1 = Package(name="Sesión Maternidad", price=150, description="", deliverables="", is_active=True)
        pkg2 = Package(name="Sesión Newborn", price=200, description="", deliverables="", is_active=True)
        db.add_all([cli, pkg1, pkg2])
        db.flush()
        gal = Gallery(client_id=cli.id, slug="elena-maternidad", title="Maternidad Elena", is_public=True, access_pin="")
        db.add(gal)
        db.flush()
        p1 = Photo(gallery_id=gal.id, filename="IMG_001.jpg", original_name="IMG_001.jpg", is_client_favorite=False)
        p2 = Photo(gallery_id=gal.id, filename="IMG_002.jpg", original_name="IMG_002.jpg", is_client_favorite=False)
        db.add_all([p1, p2])
        db.commit()
        cid, pkg1_id, pkg2_id, gal_id, slug, p1_id, p2_id = (
            cli.id, pkg1.id, pkg2.id, gal.id, gal.slug, p1.id, p2.id
        )

    cols = client.get("/api/board", headers=auth).json()["columns"]
    col_id = cols[0]["id"]

    # Dos tarjetas distintas para el mismo cliente con diferente servicio
    t1 = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": col_id, "title": "Maternidad Elena", "client_id": cid, "package_id": pkg1_id, "gallery_id": gal_id},
    )
    t2 = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": col_id, "title": "Newborn Elena"},
    )
    assert t1.status_code == 201 and t2.status_code == 201
    t1_id, t2_id = t1.json()["id"], t2.json()["id"]

    # Enlazar t2 después desde PATCH
    upd = client.patch(
        f"/api/board/cards/{t2_id}",
        headers=auth,
        json={"client_id": cid, "package_id": pkg2_id},
    )
    assert upd.status_code == 200
    assert upd.json()["client_id"] == cid
    assert upd.json()["package_id"] == pkg2_id

    # Cliente selecciona dos fotos en su galería
    assert client.post(f"/api/galleries/{slug}/photos/{p1_id}/favorite").status_code == 200
    assert client.post(f"/api/galleries/{slug}/photos/{p2_id}/favorite").status_code == 200

    board = client.get("/api/board", headers=auth).json()
    card1 = next(c for col in board["columns"] for c in col["cards"] if c["id"] == t1_id)
    notes = [cm["text"] for cm in card1["comments"]]
    assert any("Fotos seleccionadas (2):" in n and "IMG_001.jpg" in n and "IMG_002.jpg" in n for n in notes)

    # Desmarcar una foto actualiza la misma nota (no duplica)
    assert client.post(f"/api/galleries/{slug}/photos/{p1_id}/favorite").status_code == 200
    board2 = client.get("/api/board", headers=auth).json()
    card1_after = next(c for col in board2["columns"] for c in col["cards"] if c["id"] == t1_id)
    fav_notes = [cm for cm in card1_after["comments"] if cm["text"].startswith("Fotos seleccionadas")]
    assert len(fav_notes) == 1
    assert "Fotos seleccionadas (1): IMG_002.jpg" in fav_notes[0]["text"]
