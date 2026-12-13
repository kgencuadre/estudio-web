"""P008: solo entran fotos y videos de verdad, y nada se ejecuta en el navegador."""
from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image

from backend.config import settings

HTML = b"<html><script>alert(1)</script></html>"


def jpeg() -> bytes:
    out = BytesIO()
    Image.new("RGB", (40, 30), "red").save(out, format="JPEG")
    return out.getvalue()


MP4 = b"\x00\x00\x00\x18ftypisom\x00\x00\x02\x00isomiso2" + b"\x00" * 64


@pytest.fixture
def gallery(client, auth):
    response = client.post("/api/admin/galleries", json={"title": "Subidas", "slug": "subidas-p008"}, headers=auth)
    assert response.status_code == 200, response.text
    yield response.json()["id"]
    client.delete(f"/api/admin/galleries/{response.json()['id']}", headers=auth)


def upload(client, auth, gallery_id, *files):
    parts = [("files", (name, data, mime)) for name, data, mime in files]
    return client.post(f"/api/admin/galleries/{gallery_id}/photos", files=parts, headers=auth)


def stored_files() -> set[str]:
    return {p.name for p in Path(settings.UPLOAD_DIR).glob("*") if p.is_file()}


@pytest.mark.parametrize("name,data,mime", [
    ("pagina.html", HTML, "text/html"),
    ("foto.jpg", b"esto es solo texto", "image/jpeg"),
    ("foto.jpg", HTML, "image/jpeg"),
    ("dibujo.svg", b"<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>", "image/svg+xml"),
    ("foto.jpg", jpeg()[:20], "image/jpeg"),
])
def test_lo_que_no_es_foto_ni_video_se_rechaza(client, auth, gallery, name, data, mime):
    before = stored_files()
    response = upload(client, auth, gallery, ("buena.jpg", jpeg(), "image/jpeg"), (name, data, mime))
    assert response.status_code == 415, response.text
    assert name in response.json()["detail"]
    assert stored_files() == before


def test_una_foto_real_se_ve_igual(client, auth, gallery):
    original = jpeg()
    response = upload(client, auth, gallery, ("sesion.jpg", original, "image/jpeg"))
    assert response.status_code == 200, response.text
    shown = client.get(response.json()["uploaded"][0]["url"])
    assert shown.content == original
    assert shown.headers["content-type"] == "image/jpeg"
    assert shown.headers["x-content-type-options"] == "nosniff"
    assert "content-disposition" not in shown.headers


def test_la_extension_la_decide_el_contenido(client, auth, gallery):
    response = upload(client, auth, gallery, ("truco.html", jpeg(), "text/html"))
    assert response.status_code == 200, response.text
    photo = response.json()["uploaded"][0]
    assert photo["original_name"] == "truco.jpg"
    assert client.get(photo["url"]).headers["content-type"] == "image/jpeg"


def test_un_video_entra(client, auth, gallery):
    response = upload(client, auth, gallery, ("clip.mp4", MP4, "video/mp4"))
    assert response.status_code == 200, response.text


def test_un_archivo_demasiado_grande_se_rechaza(client, auth, gallery, monkeypatch):
    monkeypatch.setattr("backend.services.upload_safety.MAX_PHOTO_BYTES", 10)
    assert upload(client, auth, gallery, ("sesion.jpg", jpeg(), "image/jpeg")).status_code == 413


def test_lo_que_no_es_imagen_no_se_abre_en_el_navegador(client):
    old = Path(settings.UPLOAD_DIR) / "chat" / "antiguo.html"
    old.write_bytes(HTML)
    try:
        response = client.get("/uploads/chat/antiguo.html")
        assert response.headers["content-disposition"] == "attachment"
        assert "sandbox" in response.headers["content-security-policy"]
        assert response.headers["x-content-type-options"] == "nosniff"
    finally:
        old.unlink()


def test_una_foto_de_camara_con_varias_imagenes_entra(client, auth, gallery):
    buffer = BytesIO()
    first, second = Image.new("RGB", (8, 8), "red"), Image.new("RGB", (8, 8), "blue")
    first.save(buffer, "MPO", save_all=True, append_images=[second])

    response = upload(client, auth, gallery, ("DSC0001.JPG", buffer.getvalue(), "image/jpeg"))

    assert response.status_code == 200, response.text


def test_reintentar_la_misma_foto_no_la_duplica(client, auth, gallery):
    """P039: si se corta la red, el teléfono reenvía; la llave evita la copia."""
    def send(key):
        return client.post(
            f"/api/admin/galleries/{gallery}/photos",
            files=[("files", ("image.jpg", jpeg(), "image/jpeg"))], data={"upload_keys": [key]}, headers=auth,
        ).json()["uploaded"][0]["id"]

    first = send("abc-1")
    before = stored_files()
    assert send("abc-1") == first
    assert stored_files() == before
    assert send("abc-2") != first
