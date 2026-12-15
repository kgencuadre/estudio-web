"""Pruebas P089: enlace corto wa.me y código QR SVG con mensaje preparado."""


def test_whatsapp_link_and_qr_svg(client, auth):
    res = client.get(
        "/api/whatsapp/link",
        headers=auth,
        params={"phone": "+56 9 1234 5678", "text": "Hola, quiero agendar"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["url"] == "https://wa.me/56912345678?text=Hola%2C%20quiero%20agendar"
    assert "<svg" in data["qr_svg"]
    assert "<rect" in data["qr_svg"]

    svg_res = client.get(
        "/api/whatsapp/qr.svg",
        headers=auth,
        params={"phone": "56912345678", "text": "Hola"},
    )
    assert svg_res.status_code == 200
    assert svg_res.headers["content-type"].startswith("image/svg+xml")
    assert "<svg" in svg_res.text

    # Enlace demasiado largo devuelve 400 controlado (no 500)
    too_long = client.get(
        "/api/whatsapp/link",
        headers=auth,
        params={"phone": "56912345678", "text": "x" * 150},
    )
    assert too_long.status_code == 400
