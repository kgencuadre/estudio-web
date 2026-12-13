import json

import pytest

from backend.services import rubros


def _escribir(tmp_path, texto):
    (tmp_path / "prueba.json").write_text(texto, encoding="utf-8")


def _paquete_valido() -> dict:
    datos = json.loads((rubros.RUBROS_DIR / "fotografia.json").read_text(encoding="utf-8"))
    return {**datos, "id": "prueba"}


def _linea(texto: str, fragmento: str) -> int:
    return next(numero for numero, linea in enumerate(texto.splitlines(), 1) if fragmento in linea)


def test_fotografia_se_carga_con_palabras_servicios_modulos_y_textos():
    rubro = rubros.load("fotografia")

    assert rubro.words["cliente"].singular == "cliente"
    assert rubro.words["cita"].plural == "sesiones"
    assert [s.price for s in rubro.services] == [40000, 50000, 60000]
    assert rubro.modules["galerias"] is True
    assert rubro.texts["hero_title"]
    assert rubro.ai.instructions
    assert "fotografia" in rubros.available()


def test_json_roto_se_rechaza_diciendo_la_linea(tmp_path, monkeypatch):
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    _escribir(tmp_path, '{\n  "id": "prueba",\n  "name": "Prueba"\n  "words": {}\n}\n')

    with pytest.raises(rubros.RubroError, match="línea 4"):
        rubros.load("prueba")


@pytest.mark.parametrize(
    ("cambio", "fragmento"),
    [
        (lambda d: d["services"][1].update(price="gratis"), '"gratis"'),
        (lambda d: d["modules"].update(cohetes=True), '"cohetes"'),
        (lambda d: d["texts"].update(titulo_inventado="x"), '"titulo_inventado"'),
        (lambda d: d["words"]["cita"].update(gender="x"), '"gender": "x"'),
        (lambda d: d["fields"]["client"].append({"key": "talla", "label": "Talla", "type": "color"}), '"color"'),
    ],
)
def test_valor_mal_escrito_se_rechaza_diciendo_la_linea(tmp_path, monkeypatch, cambio, fragmento):
    datos = _paquete_valido()
    cambio(datos)
    texto = json.dumps(datos, ensure_ascii=False, indent=2)
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    _escribir(tmp_path, texto)

    with pytest.raises(rubros.RubroError) as error:
        rubros.load("prueba")

    assert f"línea {_linea(texto, fragmento)}:" in str(error.value)


def test_falta_una_palabra_obligatoria(tmp_path, monkeypatch):
    datos = _paquete_valido()
    del datos["words"]["cita"]
    texto = json.dumps(datos, ensure_ascii=False, indent=2)
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    _escribir(tmp_path, texto)

    with pytest.raises(rubros.RubroError, match="cita"):
        rubros.load("prueba")


def test_rubro_inexistente_o_con_ruta_rara():
    for nombre in ("no-existe", "../main"):
        with pytest.raises(rubros.RubroError):
            rubros.load(nombre)


def test_una_instalacion_nueva_siembra_los_servicios_del_rubro(client):
    nombres = [p["name"] for p in client.get("/api/packages").json()]

    assert nombres == [s.name for s in rubros.load("fotografia").services]
