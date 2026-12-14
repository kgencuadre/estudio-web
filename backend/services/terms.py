"""Palabras del rubro para los textos que ve la gente.

En una plantilla: «{cita}», «{Citas}», «{el|la cita}» (elige según el género y
añade la palabra), «{agendado|agendada:cita}» (solo elige). Lo demás, como
«{name}», queda igual.
"""
import logging
import re
from functools import lru_cache

from backend.services import business, rubros

GENERIC = {
    "cliente": rubros.Word(singular="cliente", plural="clientes", gender="m"),
    "cita": rubros.Word(singular="cita", plural="citas", gender="f"),
    "servicio": rubros.Word(singular="servicio", plural="servicios", gender="m"),
    "negocio": rubros.Word(singular="negocio", plural="negocios", gender="m"),
    "entrega": rubros.Word(singular="entrega", plural="entregas", gender="f"),
}
_TOKEN = re.compile(r"\{(?:([^{}|:]+)\|([^{}|:]+?)([ :]))?([A-Za-z]+)\}")


@lru_cache(maxsize=16)
def _load(directory, rubro_id: str) -> rubros.Rubro:
    return rubros.load(rubro_id)


def current(db=None) -> rubros.Rubro | None:
    """Paquete de rubro del negocio; sin él, la web sigue con palabras generales."""
    rubro_id = business.profile(db).rubro
    try:
        return _load(rubros.RUBROS_DIR, rubro_id)
    except rubros.RubroError as error:
        logging.getLogger(__name__).warning("Rubro no disponible: %s", error)
        return None


def deposit_percent(db=None) -> int:
    rubro = current(db)
    return rubro.deposit_percent if rubro else 0


def words(db=None) -> dict[str, rubros.Word]:
    rubro = current(db)
    return rubro.words if rubro else GENERIC


def words_out(table: dict[str, rubros.Word]) -> dict[str, dict]:
    return {key: word.model_dump() for key, word in table.items()}


def fill(text: str, table: dict[str, rubros.Word] | None = None) -> str:
    table = table or words()

    def replace(match: re.Match) -> str:
        male, female, separator, name = match.groups()
        key = name.lower()
        plural = key not in table
        word = table.get(key) or next((w for k, w in table.items() if _plural_key(k) == key), None)
        if word is None:
            return match.group(0)
        choice = (female if word.gender == "f" else male) if male else ""
        if separator == ":":
            return choice
        noun = word.plural if plural else word.singular
        if name[0].isupper():
            noun = noun[:1].upper() + noun[1:]
        return f"{choice} {noun}" if choice else noun

    return _TOKEN.sub(replace, text)


def _plural_key(key: str) -> str:
    """El comodín plural: «citas», «clientes», «servicios»…"""
    return f"{key}s"
