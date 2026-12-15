"""Pruebas de cierre 0.9 (P107v): seguridad y atomicidad."""
import io
import json
import pytest
from fastapi import HTTPException
from PIL import Image

from backend.database import SessionLocal
from backend.models import Client, Coupon, Gallery, Photo, SiteSettings


def _png_bytes(color=(255, 0, 0), size=(80, 80)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


def test_photo_proxy_respetando_descarga_marca_y_modulo(client, auth, tmp_path, monkeypatch):
    from backend.config import settings
    from backend.services.auth import make_photo_token

    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    raw_bytes = _png_bytes((10, 120, 220), (120, 120))
    (tmp_path / "privada.png").write_bytes(raw_bytes)

    db = SessionLocal()
    try:
        cli = Client(name="Sofía", phone="+56911112222", email="sofia@test.cl")
        db.add(cli)
        db.commit()
        db.refresh(cli)

        gal_no_dl = Gallery(
            title="Sin descarga",
            slug="sin-descarga",
            client_id=cli.id,
            allow_download=False,
            watermark_enabled=True,
        )
        db.add(gal_no_dl)
        db.commit()
        db.refresh(gal_no_dl)

        ph1 = Photo(gallery_id=gal_no_dl.id, filename="privada.png", original_name="privada.png", storage_type="local")
        db.add(ph1)
        db.commit()
        db.refresh(ph1)

        pt1 = make_photo_token(ph1.id, gal_no_dl)
        r_block = client.get(f"/api/photos/{ph1.id}/file?pt={pt1}")
        assert r_block.status_code == 403

        gal_no_dl.allow_download = True
        db.commit()
        r_wm = client.get(f"/api/photos/{ph1.id}/file?pt={pt1}")
        assert r_wm.status_code == 200
        assert r_wm.content != raw_bytes

        monkeypatch.setattr("backend.services.modules.enabled", lambda _db=None: {"galerias": False})
        r_off = client.get(f"/api/photos/{ph1.id}/file?pt={pt1}")
        assert r_off.status_code == 404
    finally:
        db.close()


def test_contrato_borrador_oculto_firma_valida_y_sin_ip_publica(client, auth):
    db = SessionLocal()
    try:
        cli = Client(name="Mateo", phone="+56933334444", email="mateo@test.cl")
        db.add(cli)
        db.commit()
        db.refresh(cli)
        cli_id = cli.id
    finally:
        db.close()

    draft = client.post("/api/admin/contracts", headers=auth, json={
        "client_id": cli_id,
        "title": "Borrador privado",
        "rendered_body": "Texto borrador",
        "status": "borrador",
    }).json()
    tok = draft["token"]

    assert client.get(f"/api/contracts/{tok}").status_code == 404
    assert client.post(f"/api/contracts/{tok}/sign", json={
        "signer_name": "Mateo",
        "signature_data": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    }).status_code == 404

    assert client.patch(f"/api/admin/contracts/{draft['id']}", headers=auth, json={"status": "enviado"}).status_code == 200

    bad_svg = client.post(f"/api/contracts/{tok}/sign", json={
        "signer_name": "Mateo",
        "signature_data": "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+",
    })
    assert bad_svg.status_code == 422

    valid_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    ok = client.post(f"/api/contracts/{tok}/sign", json={"signer_name": "Mateo", "signature_data": valid_png})
    assert ok.status_code == 200
    assert "signed_ip" not in ok.json()

    pub = client.get(f"/api/contracts/{tok}")
    assert pub.status_code == 200
    assert "signed_ip" not in pub.json()


def test_cupon_uso_unico_normalizado_y_galeria_bloqueada(client, auth):
    from backend.services.coupons import redeem_coupon
    from backend.services.galleries import submit_gallery_selection

    db = SessionLocal()
    try:
        c = Coupon(code="UNICO10", discount_type="porcentaje", discount_value=10.0, max_uses=10, is_active=True)
        db.add(c)
        db.commit()
        db.refresh(c)

        redeem_coupon(db, "UNICO10", 100.0, customer_key="+56 9 8888 7777")
        db.commit()

        with pytest.raises(HTTPException) as exc:
            redeem_coupon(db, "UNICO10", 100.0, customer_key="56988887777")
        assert exc.value.status_code == 409

        gal = Gallery(title="Sel", slug="sel-lock", selection_locked=True)
        db.add(gal)
        db.commit()
        db.refresh(gal)
        ph = Photo(gallery_id=gal.id, filename="a.jpg", original_name="a.jpg", is_client_favorite=True)
        db.add(ph)
        db.commit()
        db.refresh(gal)

        with pytest.raises(HTTPException) as exc_gal:
            submit_gallery_selection(db, gal, "notas")
        assert exc_gal.value.status_code == 409
    finally:
        db.close()
