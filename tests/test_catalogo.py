"""Catálogo: productos y servicios, sin perder los paquetes que ya existían."""
from io import BytesIO

from PIL import Image
from sqlalchemy import create_engine, text

from backend.database import SessionLocal
from backend.migrations import apply_migrations
from backend.services.agent import _format_packages_context

NUEVOS = {"kind": "servicio", "category": "", "duration_minutes": 0, "stock": None, "photo_url": ""}
PRODUCTO = {"name": "Álbum impreso", "price": 45.5, "kind": "producto", "category": "Impresos", "stock": 0}


def _foto() -> bytes:
    imagen = BytesIO()
    Image.new("RGB", (2400, 1200), "red").save(imagen, "JPEG")
    return imagen.getvalue()


def _crear(client, auth, **campos) -> dict:
    respuesta = client.post("/api/admin/packages", json={**PRODUCTO, **campos}, headers=auth)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_los_paquetes_de_antes_migran_sin_perder_precios(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vieja.db'}")
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE packages (id INTEGER PRIMARY KEY, name VARCHAR NOT NULL, description TEXT,"
            " price FLOAT NOT NULL, deliverables TEXT, is_active BOOLEAN, created_at TIMESTAMP)"
        ))
        conn.execute(text("INSERT INTO packages (id, name, price) VALUES (1, 'Uno', 35000), (2, 'Dos', 99.9)"))

    apply_migrations(engine)

    with engine.connect() as conn:
        filas = conn.execute(text(
            "SELECT name, price, kind, category, duration_minutes, stock, photo_file FROM packages ORDER BY id"
        )).all()
    assert filas == [("Uno", 35000, "servicio", "", 0, None, ""), ("Dos", 99.9, "servicio", "", 0, None, "")]


def test_un_servicio_sin_datos_nuevos_queda_como_antes(client, auth):
    creado = client.post("/api/admin/packages", json={"name": "Simple", "price": 10}, headers=auth).json()

    assert {campo: creado[campo] for campo in NUEVOS} == NUEVOS


def test_producto_con_categoria_y_existencias(client, auth):
    creado = _crear(client, auth, duration_minutes=45)

    publico = next(p for p in client.get("/api/packages").json() if p["id"] == creado["id"])
    assert (publico["kind"], publico["category"], publico["duration_minutes"], publico["stock"]) == (
        "producto", "Impresos", 45, 0)
    with SessionLocal() as db:
        linea = next(x for x in _format_packages_context(db).splitlines() if "Álbum impreso" in x)
    assert "Impresos" in linea and "45 min" in linea and "Sin existencias" in linea


def test_valores_imposibles_se_rechazan(client, auth):
    for malo in ({"kind": "otro"}, {"duration_minutes": -1}, {"stock": -3}, {"price": -1}):
        respuesta = client.post("/api/admin/packages", json={**PRODUCTO, **malo}, headers=auth)
        assert respuesta.status_code == 422, malo


def test_foto_del_catalogo_se_sube_se_ve_y_se_borra(client, auth):
    creado = _crear(client, auth)
    ruta = f"/api/admin/packages/{creado['id']}/photo"

    subida = client.post(ruta, headers=auth, files={"file": ("a.jpg", _foto(), "image/jpeg")})
    malo = client.post(ruta, headers=auth, files={"file": ("a.jpg", b"no es imagen", "image/jpeg")})

    assert subida.status_code == 200, subida.text
    assert malo.status_code == 422
    url = subida.json()["photo_url"]
    foto = client.get(url)
    assert foto.status_code == 200
    with Image.open(BytesIO(foto.content)) as guardada:
        assert max(guardada.size) == 1200

    assert client.delete(f"/api/admin/packages/{creado['id']}", headers=auth).json()["deleted"]
    assert client.get(url).status_code == 404


def test_foto_sin_sesion_o_sin_servicio(client, auth):
    archivo = {"file": ("a.jpg", _foto(), "image/jpeg")}

    assert client.post("/api/admin/packages/999999/photo", files=archivo).status_code == 401
    assert client.post("/api/admin/packages/999999/photo", headers=auth, files=archivo).status_code == 404
