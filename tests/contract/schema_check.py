"""Validador mínimo de esquemas JSON para las pruebas del contrato de la API v1 de móviles.

Cubre solo lo que usan los esquemas de ``tests/contract/app_v1``: ``type``, ``enum``,
``const``, ``required``, ``properties``, ``additionalProperties``, ``items``, ``maxItems``,
``minimum``, ``minLength``, ``pattern`` y ``$ref`` local. Sin dependencias nuevas.
"""
import json
import re
from pathlib import Path

SCHEMAS = Path(__file__).parent / "app_v1"

_TYPES = {
    "object": lambda v: isinstance(v, dict),
    "array": lambda v: isinstance(v, list),
    "string": lambda v: isinstance(v, str),
    "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
    "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool),
    "boolean": lambda v: isinstance(v, bool),
    "null": lambda v: v is None,
}


def load(name: str) -> dict:
    return json.loads((SCHEMAS / f"{name}.schema.json").read_text(encoding="utf-8"))


def problems(value, schema: dict, root: dict | None = None, path: str = "$") -> list[str]:
    """Lista de problemas de ``value`` frente a ``schema``; vacía si cumple."""
    root = root or schema
    if "$ref" in schema:
        target = root
        for part in schema["$ref"].removeprefix("#/").split("/"):
            target = target[part]
        return problems(value, target, root, path)
    kind = schema.get("type")
    kinds = kind if isinstance(kind, list) else [kind] if kind else []
    if kinds and not any(_TYPES[k](value) for k in kinds):
        return [f"{path}: se esperaba {kind}"]
    found: list[str] = []
    if "const" in schema and schema["const"] != value:
        found.append(f"{path}: debe valer {schema['const']!r}")
    if "enum" in schema and value not in schema["enum"]:
        found.append(f"{path}: {value!r} no está permitido")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            found.append(f"{path}: menor que {schema['minimum']}")
    if isinstance(value, str):
        if len(value) < schema.get("minLength", 0):
            found.append(f"{path}: demasiado corto")
        if "pattern" in schema and not re.search(schema["pattern"], value):
            found.append(f"{path}: no cumple el patrón")
    if isinstance(value, dict):
        known = schema.get("properties", {})
        found += [f"{path}: falta {key}" for key in schema.get("required", []) if key not in value]
        for key, sub in known.items():
            if key in value:
                found += problems(value[key], sub, root, f"{path}.{key}")
        if schema.get("additionalProperties") is False:
            found += [f"{path}: campo no permitido {key}" for key in value if key not in known]
    if isinstance(value, list):
        if len(value) > schema.get("maxItems", len(value)):
            found.append(f"{path}: demasiados elementos")
        if "items" in schema:
            for index, item in enumerate(value):
                found += problems(item, schema["items"], root, f"{path}[{index}]")
    return found
