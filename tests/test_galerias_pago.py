"""Pruebas de P107p: entrega condicionada al pago y marca de agua."""
import io
from PIL import Image


def _solid_jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (320, 240), color=(30, 80, 140)).save(buf, format="JPEG")
    return buf.getvalue()


def test_entrega_condicionada_al_pago_y_marca_de_agua(client, auth):
    cli = client.post("/api/admin/clients", headers=auth, json={
        "name": "Mateo Silva",
        "phone": "+56933445566",
        "total_amount": 100000,
        "amount_paid": 20000,
    }).json()

    gal_resp = client.post("/api/admin/galleries", headers=auth, json={
        "client_id": cli["id"],
        "title": "Graduación Mateo",
        "allow_download": True,
        "require_full_payment": True,
        "watermark_text": "MUESTRA",
    })
    assert gal_resp.status_code == 200, gal_resp.text
    gal = gal_resp.json()
    slug = gal["slug"]

    up = client.post(
        f"/api/admin/galleries/{gal['id']}/photos",
        headers=auth,
        files=[("files", ("grad.jpg", _solid_jpeg(), "image/jpeg"))],
    )
    assert up.status_code == 200, up.text

    pub = client.get(f"/api/galleries/{slug}").json()
    assert pub["payment_locked"] is True
    assert pub["pending_balance"] == 80000
    photo = pub["photos"][0]
    pt = photo["url"].split("pt=")[1]

    # Con saldo pendiente: original y descargas bloqueadas con 402
    assert client.get(f"/api/galleries/{slug}/photos/{photo['id']}/download").status_code == 402
    assert client.get(f"/api/galleries/{slug}/download-zip").status_code == 402
    assert client.get(f"/api/photos/{photo['id']}/file?pt={pt}").status_code == 402

    # Vista previa sí responde 200 pero con marca de agua
    wm_view = client.get(f"/api/photos/{photo['id']}/file?pt={pt}&size=view")
    assert wm_view.status_code == 200
    assert wm_view.headers["content-type"].startswith("image/jpeg")

    # Saldar el pago completo (80000)
    pay = client.post(f"/api/admin/clients/{cli['id']}/payments", headers=auth, json={
        "amount": 80000,
        "paid_on": "2026-12-15",
        "method": "transferencia",
    })
    assert pay.status_code == 200, pay.text

    # Se libera automáticamente
    pub_after = client.get(f"/api/galleries/{slug}").json()
    assert pub_after["payment_locked"] is False
    assert pub_after["pending_balance"] == 0

    assert client.get(f"/api/galleries/{slug}/photos/{photo['id']}/download").status_code == 200
    assert client.get(f"/api/galleries/{slug}/download-zip").status_code == 200
    assert client.get(f"/api/photos/{photo['id']}/file?pt={pt}").status_code == 200

    clean_view = client.get(f"/api/photos/{photo['id']}/file?pt={pt}&size=view")
    assert clean_view.status_code == 200
    assert clean_view.content != wm_view.content
