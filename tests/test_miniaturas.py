"""P026: la galería sirve copias livianas de cada foto, sin abrir nada que no se pudiera ver."""
from io import BytesIO

import pytest
from PIL import Image

from backend.config import settings
from pathlib import Path

PATH = "/api/admin/galleries"


def jpeg(width=3000, height=2000, orientation=None) -> bytes:
    image = Image.new("RGB", (width, height), (90, 140, 190))
    exif = Image.Exif()
    if orientation:
        exif[0x0112] = orientation
    buffer = BytesIO()
    image.save(buffer, "JPEG", exif=exif)
    return buffer.getvalue()


def size_of(response) -> tuple[int, int]:
    with Image.open(BytesIO(response.content)) as image:
        return image.size


@pytest.fixture
def upload(client, auth):
    ids: list[int] = []

    def make(data: bytes):
        gallery = client.post(PATH, json={"title": "Miniaturas"}, headers=auth).json()
        ids.append(gallery["id"])
        files = {"files": ("foto.jpg", data, "image/jpeg")}
        result = client.post(f"{PATH}/{gallery['id']}/photos", files=files, headers=auth)
        assert result.status_code == 200, result.text
        return result.json()["uploaded"][0]

    yield make
    for gallery_id in ids:
        client.delete(f"{PATH}/{gallery_id}", headers=auth)


def cached(photo) -> list[Path]:
    return sorted((Path(settings.UPLOAD_DIR) / "miniaturas").glob(f"{Path(photo['filename']).stem}_*"))


@pytest.mark.parametrize("size,longest", [("thumb", 640), ("view", 2048)])
def test_cada_tamano_reduce_la_foto(client, upload, size, longest):
    photo = upload(jpeg())
    response = client.get(f"{photo['url']}&size={size}")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert max(size_of(response)) == longest
    assert "max-age" in response.headers["cache-control"]


def test_sin_tamano_llega_el_original(client, upload):
    photo = upload(jpeg())
    assert size_of(client.get(photo["url"])) == (3000, 2000)


def test_respeta_la_orientacion_de_la_camara(client, upload):
    photo = upload(jpeg(orientation=6))
    width, height = size_of(client.get(f"{photo['url']}&size=thumb"))
    assert height > width


def test_no_amplia_una_foto_pequena(client, upload):
    photo = upload(jpeg(300, 200))
    assert size_of(client.get(f"{photo['url']}&size=view")) == (300, 200)


def test_sin_enlace_firmado_no_hay_miniatura(client, upload):
    photo = upload(jpeg())
    assert client.get(f"/api/photos/{photo['id']}/file?size=view").status_code == 404
    assert [path.name.endswith("_view.jpg") for path in cached(photo)] == [False]


def test_al_subir_la_miniatura_queda_lista(upload):
    photo = upload(jpeg())
    assert [path.name.endswith("_thumb.jpg") for path in cached(photo)] == [True]


def test_un_tamano_inventado_se_rechaza(client, upload):
    photo = upload(jpeg())
    assert client.get(f"{photo['url']}&size=999999").status_code == 422


def test_al_borrar_la_foto_se_borran_sus_copias(client, auth, upload):
    photo = upload(jpeg())
    client.get(f"{photo['url']}&size=thumb")
    assert len(cached(photo)) == 1
    client.delete(f"/api/admin/photos/{photo['id']}", headers=auth)
    assert cached(photo) == []
