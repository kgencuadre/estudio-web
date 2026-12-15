"""Paquetes de rubro: un archivo JSON por tipo de negocio, validado al cargarlo."""
import json
import re
from json.decoder import scanstring
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

from backend.models import SiteSettings

RUBROS_DIR = Path(__file__).resolve().parent.parent / "rubros"
REQUIRED_WORDS = ("cliente", "cita", "servicio", "negocio", "entrega")
MODULES = ("galerias", "blog", "agenda", "pedidos", "portal", "tablero")
# Secciones del entrenamiento del asistente que un rubro puede traer propias.
SECTIONS = ("identity", "personality", "conversation_flow", "studio_info", "faq", "limits", "examples")
_SLUG = re.compile(r"[a-z0-9-]{1,60}")


class RubroError(ValueError):
    pass


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class Word(_Strict):
    singular: str = Field(min_length=1)
    plural: str = Field(min_length=1)
    gender: Literal["m", "f"]


class Service(_Strict):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    category: str = ""
    price: float = Field(ge=0)
    duration_minutes: int = Field(ge=0)
    includes: str = ""
    popular: bool = False


class FieldSpec(_Strict):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]{0,39}$")
    label: str = Field(min_length=1, max_length=80)
    type: Literal["text", "longtext", "number", "date", "select", "boolean"]
    required: bool = False
    options: list[str] = []

    @model_validator(mode="after")
    def _options(self):
        if self.type == "select" and not self.options:
            raise ValueError("un campo de tipo select necesita opciones")
        return self


class Fields(_Strict):
    client: list[FieldSpec]
    appointment: list[FieldSpec]


class AI(_Strict):
    instructions: str = ""
    sections: dict[str, str] = Field(default_factory=dict)

    @field_validator("sections")
    @classmethod
    def _sections(cls, sections):
        for name in sections:
            if name not in SECTIONS:
                raise _At(name, f"sección desconocida «{name}»")
        return sections


class Rubro(_Strict):
    id: str
    name: str = Field(min_length=1, max_length=60)
    words: dict[str, Word]
    services: list[Service]
    fields: Fields
    stages: list[str] = []
    board_columns: list[str] = Field(default_factory=list)
    # Porcentaje de abono para reservar; 0 = este negocio no lo menciona.
    deposit_percent: int = Field(default=0, ge=0, le=100)
    modules: dict[str, bool]
    texts: dict[str, str]
    ai: AI
    handoff_phrases: list[str] = Field(default_factory=list)
    # Dominio de los eventos de calendario ya publicados antes de tener rubros.
    legacy_uid_domain: str = ""

    @field_validator("words")
    @classmethod
    def _words(cls, words):
        missing = [w for w in REQUIRED_WORDS if w not in words]
        if missing:
            raise ValueError(f"faltan las palabras: {', '.join(missing)}")
        return words

    @field_validator("modules")
    @classmethod
    def _modules(cls, modules):
        for name in modules:
            if name not in MODULES:
                raise _At(name, f"módulo desconocido «{name}»")
        missing = [m for m in MODULES if m not in modules]
        if missing:
            raise ValueError(f"faltan los módulos: {', '.join(missing)}")
        return modules

    @field_validator("texts")
    @classmethod
    def _texts(cls, texts):
        known = set(SiteSettings.__table__.columns.keys())
        for name in texts:
            if name not in known:
                raise _At(name, f"texto desconocido «{name}»")
        return texts


class _At(ValueError):
    """Error que señala una clave concreta dentro del objeto validado."""

    def __init__(self, key: str, message: str):
        super().__init__(message)
        self.key = key


def _lines_by_path(text: str) -> dict[tuple, int]:
    """Línea en la que empieza cada valor de un JSON ya comprobado como correcto."""
    lines: dict[tuple, int] = {}
    stack: list[list] = []  # [ruta, es_lista, índice o clave]
    token = re.compile(r'\s*([{}\[\],:]|"|[^\s{}\[\],:"]+)')
    pos, expect_key = 0, False
    while match := token.match(text, pos):
        value, start, pos = match[1], match.start(1), match.end(1)
        if value in "}]":
            stack.pop()
            expect_key = False
        elif value == ",":
            top = stack[-1]
            if top[1]:
                top[2] += 1
            else:
                expect_key = True
        elif value == ":":
            continue
        elif value == '"' and expect_key:
            stack[-1][2], pos = scanstring(text, pos)
            expect_key = False
        else:
            path = (*stack[-1][0], stack[-1][2]) if stack else ()
            lines[path] = text.count("\n", 0, start) + 1
            if value == '"':
                _, pos = scanstring(text, pos)
            elif value == "{":
                stack.append([path, False, None])
                expect_key = True
            elif value == "[":
                stack.append([path, True, 0])
    return lines


def _describe(error: ValidationError, lines: dict[tuple, int]) -> str:
    first = error.errors()[0]
    path = tuple(first["loc"])
    cause = first.get("ctx", {}).get("error")
    if isinstance(cause, _At):
        path = (*path, cause.key)
    where = ".".join(str(part) for part in path) or "el archivo"
    while path and path not in lines:
        path = path[:-1]
    message = str(cause) if cause else first["msg"]
    return f"línea {lines.get(path, 1)}: {where}: {message}"


def load(rubro_id: str) -> Rubro:
    path = RUBROS_DIR / f"{rubro_id}.json"
    if not _SLUG.fullmatch(rubro_id) or not path.is_file():
        raise RubroError(f"No existe el rubro «{rubro_id}».")
    text = path.read_text(encoding="utf-8")
    try:
        json.loads(text)
    except json.JSONDecodeError as exc:
        raise RubroError(f"{path.name}, línea {exc.lineno}: JSON mal escrito ({exc.msg}).") from exc
    try:
        rubro = Rubro.model_validate_json(text)
    except ValidationError as exc:
        raise RubroError(f"{path.name}, {_describe(exc, _lines_by_path(text))}") from exc
    if rubro.id != rubro_id:
        raise RubroError(f"{path.name}: el id «{rubro.id}» no coincide con el nombre del archivo.")
    return rubro


def available() -> list[str]:
    return sorted(p.stem for p in RUBROS_DIR.glob("*.json"))
