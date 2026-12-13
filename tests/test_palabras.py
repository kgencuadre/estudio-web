"""P051: las palabras del rubro salen del paquete de rubro, no del código."""
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
SCANNED = ("backend", "frontend/src", "frontend/public", "frontend/index.html", "frontend/chat.html",
           "frontend/admin-chat.html", ".env.example")
EXTENSIONS = {".py", ".ts", ".tsx", ".html", ".css", ".js", ".json", ".webmanifest", ".example"}
BRAND = re.compile(r"fotogr[aá]f|kg[ ._-]?encuadre", re.I)
# El identificador del primer rubro no es un texto que alguien lea.
RUBRO_ID = re.compile(r"[\"']fotografia[\"']")
# Palabras que cambian según el rubro. "Sesión" de entrar/salir no cuenta.
WORDS = re.compile(r"(?<![\w./_-])(sesi[oó]n(es)?|paquetes?|estudios?)(?![\w/_(:=?!-]|\.\w)", re.I)
LOGIN = re.compile(
    r"(cerrar|cierra|iniciar|inicia|inicio de|tu|la) sesi[oó]n( (de nuevo|expir\w*|venci\w*|ha \w+))?|sesi[oó]n (expirada|cerrada|iniciada|de administra\w+|no encontrada|del? (navegador|chat))",
    re.I,
)
COMMENT = re.compile(r"^\s*(#|//|/\*|\*|\{/\*|\"\"\"|import |from )")


def _lines():
    for entry in SCANNED:
        base = ROOT / entry
        files = [base] if base.is_file() else sorted(base.rglob("*"))
        for path in files:
            relative = path.relative_to(ROOT)
            if path.is_dir() or path.suffix not in EXTENSIONS or {"rubros", "__pycache__"} & set(relative.parts):
                continue
            for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                yield f"{relative}:{number}", line


# Nombres de variables y anclas del código, que nadie lee en pantalla.
CODE = re.compile(r"\b[Ss]esion\b|\b[Pp]aquetes;|paquetes=\{paquetes\}|(?<=[{,] )paquetes(?=,| \})|\btype Paquetes\b|[\"#]paquetes\b|@gmail|sesiones abiertas")


def test_fuera_de_rubros_no_hay_fotografico_ni_la_marca():
    found = [f"{where} {line.strip()[:90]}" for where, line in _lines() if BRAND.search(RUBRO_ID.sub("", line))]
    assert not found, "\n".join(found)


@pytest.fixture
def salon(tmp_path, monkeypatch):
    from backend.services import rubros

    data = json.loads((rubros.RUBROS_DIR / "fotografia.json").read_text(encoding="utf-8"))
    data.update(id="prueba", texts={}, ai={"instructions": "Atiende bien."})
    data["words"] = {
        "cliente": {"singular": "clienta", "plural": "clientas", "gender": "f"},
        "cita": {"singular": "hora", "plural": "horas", "gender": "f"},
        "servicio": {"singular": "tratamiento", "plural": "tratamientos", "gender": "m"},
        "negocio": {"singular": "peluquería", "plural": "peluquerías", "gender": "f"},
        "entrega": {"singular": "ficha", "plural": "fichas", "gender": "f"},
    }
    (tmp_path / "prueba.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    return rubros.load("prueba")


def test_rellena_genero_numero_y_mayuscula(salon):
    from backend.services.terms import fill

    words = salon.words
    assert fill("{El|La cita} quedó {agendado|agendada:cita}.", words) == "La hora quedó agendada."
    assert fill("{Citas} y {tratamientos}".replace("tratamientos", "servicios"), words) == "Horas y tratamientos"
    assert fill("Hola {name}, {del|de la negocio} {studio_name}", words) == "Hola {name}, de la peluquería {studio_name}"


def test_los_textos_por_defecto_cambian_con_el_rubro(salon):
    from backend.services.message_content import default_ai_fallbacks, default_email_templates
    from backend.services import business
    from backend.services.prompt_defaults import default_sections

    everything = json.dumps(
        [default_email_templates(salon), default_ai_fallbacks(salon), default_sections(salon)], ensure_ascii=False)
    everything = everything.replace(business.profile().name, "")  # el nombre lo elige el dueño
    assert "hora" in everything and "tratamiento" in everything
    assert not WORDS.search(LOGIN.sub("", everything)), WORDS.search(LOGIN.sub("", everything))
    assert not BRAND.search(everything)


def test_el_codigo_no_escribe_palabras_del_rubro():
    found = [
        f"{where} {line.strip()[:110]}"
        for where, line in _lines()
        if not COMMENT.match(line) and WORDS.search(CODE.sub("", LOGIN.sub("", line.split("  # ")[0].split(" // ")[0])))
    ]
    assert not found, f"{len(found)} líneas\n" + "\n".join(found)


# «cliente» y «cita» también cambian con el rubro (paciente, hora…). En la web todo texto va por t().
PEOPLE = re.compile(r"(?<![\w./_{$-])([Cc]itas?|[Cc]lientes?)(?![\w/_(\[-]|\.\w|[?!]?\.|\s*[:=)&|])")
T_CALL = re.compile(r"\bt\((['`])(?:\\.|(?!\1).)*\1\)")
PEOPLE_CODE = re.compile(r"[\"'](cliente|cita)s?[\"']|/cliente\S*|\b(const|let) cita\b|\bcita =>|\{ ?cita ?\}|key=\{cita|\bconst \{[^}]*\}|function \w+\(\{[^}]*\}|^\s*(citas|clientes): [A-Z]\w*;|<Citas |(citas=)?\{citas\}| = (citas|clientes);")


def test_la_web_no_escribe_cliente_ni_cita_a_mano():
    found = [
        f"{where} {line.strip()[:110]}"
        for where, line in _lines()
        if where.startswith("frontend/src") and "lib/terms" not in where and not COMMENT.match(line)
        and PEOPLE.search(PEOPLE_CODE.sub("", T_CALL.sub("", line.split(" // ")[0])))
    ]
    assert not found, f"{len(found)} líneas\n" + "\n".join(found)
