"""Pruebas de P107o: selección de favoritas, límite incluido y fotos extra."""
import io
from PIL import Image


def _fake_jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (40, 40), color=(120, 160, 200)).save(buf, format="JPEG")
    return buf.getvalue()


def test_seleccion_favoritas_limite_extras_y_bloqueo(client, auth):
    cli = client.post("/api/admin/clients", headers=auth, json={
        "name": "Sofía Salas",
        "phone": "+56911223344",
    }).json()

    gal_resp = client.post("/api/admin/galleries", headers=auth, json={
        "client_id": cli["id"],
        "title": "Boda Sofía",
        "included_favorites": 2,
        "extra_photo_price": 5000,
    })
    assert gal_resp.status_code == 200, gal_resp.text
    gal = gal_resp.json()
    slug = gal["slug"]

    # Subir 4 fotos
    files = [("files", (f"foto_{i}.jpg", _fake_jpeg(), "image/jpeg")) for i in range(4)]
    up = client.post(f"/api/admin/galleries/{gal['id']}/photos", headers=auth, files=files)
    assert up.status_code == 200, up.text
    photos = client.get(f"/api/galleries/{slug}").json()["photos"]
    assert len(photos) == 4

    # Marcar 2 favoritas -> dentro del límite (0 extras)
    for p in photos[:2]:
        r = client.post(f"/api/galleries/{slug}/photos/{p['id']}/favorite")
        assert r.status_code == 200

    g1 = client.get(f"/api/galleries/{slug}").json()
    assert g1["selected_count"] == 2
    assert g1["extra_count"] == 0
    assert g1["extra_cost"] == 0

    # Marcar la 3ra favorita -> 1 foto extra = 5000
    r3 = client.post(f"/api/galleries/{slug}/photos/{photos[2]['id']}/favorite")
    assert r3.status_code == 200
    body3 = r3.json()
    assert body3["selection"]["selected_count"] == 3
    assert body3["selection"]["extra_count"] == 1
    assert body3["selection"]["extra_cost"] == 5000

    # Enviar selección final
    sub = client.post(f"/api/galleries/{slug}/submit-selection", json={"notes": "Por favor retocar la tercera"})
    assert sub.status_code == 200, sub.text
    sub_data = sub.json()
    assert sub_data["selection_locked"] is True
    assert sub_data["extra_count"] == 1
    assert sub_data["extra_cost"] == 5000
    assert sub_data["selection_notes"] == "Por favor retocar la tercera"

    # Al estar enviada, intentar cambiar favoritas responde 409
    locked = client.post(f"/api/galleries/{slug}/photos/{photos[3]['id']}/favorite")
    assert locked.status_code == 409

    # El dueño puede ver la selección en admin y reabrirla si quiere
    admin_gal = next(g for g in client.get("/api/admin/galleries", headers=auth).json() if g["id"] == gal["id"])
    assert admin_gal["selection_locked"] is True
    assert admin_gal["extra_cost"] == 5000

    reopen = client.patch(f"/api/admin/galleries/{gal['id']}", headers=auth, json={"selection_locked": False})
    assert reopen.status_code == 200
    assert reopen.json()["selection_locked"] is False
    assert client.post(f"/api/galleries/{slug}/photos/{photos[3]['id']}/favorite").status_code == 200
