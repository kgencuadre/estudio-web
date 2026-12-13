"""Copia los datos de studio.db (SQLite) a la base PostgreSQL de DATABASE_URL.

Uso, desde la raíz del proyecto:  python -m scripts.migrar_a_postgres [ruta/studio.db]
Solo lee SQLite. No escribe si PostgreSQL ya tiene datos.
"""

import sys
from datetime import timezone

from sqlalchemy import DateTime, MetaData, create_engine, func, select, text

from backend import models  # noqa: F401  (registra las tablas)
from backend.config import BASE_DIR
from backend.database import Base, engine


def _clean_row(row: dict, table, known_ids: dict) -> dict:
    """Devuelve una fila válida para PostgreSQL (fechas UTC y sin referencias rotas)."""
    clean = dict(row)
    for column in table.columns:
        value = clean.get(column.name)
        if value is None:
            continue
        if isinstance(column.type, DateTime) and value.tzinfo is None:
            clean[column.name] = value.replace(tzinfo=timezone.utc)
        for fk in column.foreign_keys:
            if value not in known_ids.get(fk.column.table.name, set()):
                if not column.nullable:
                    return {}
                clean[column.name] = None
    return clean


def main() -> None:
    source_path = sys.argv[1] if len(sys.argv) > 1 else str(BASE_DIR / "studio.db")
    if engine.dialect.name != "postgresql":
        sys.exit("DATABASE_URL no apunta a PostgreSQL.")
    source = create_engine(f"sqlite:///file:{source_path}?mode=ro&uri=true")
    old_tables = MetaData()
    old_tables.reflect(source)
    Base.metadata.create_all(engine)

    with source.connect() as src, engine.begin() as dst:
        for table in Base.metadata.sorted_tables:
            if dst.scalar(select(func.count()).select_from(table)):
                sys.exit(f"La tabla {table.name} ya tiene datos: no se copió nada.")

        known_ids: dict[str, set] = {}
        for table in Base.metadata.sorted_tables:
            if table.name not in old_tables.tables:
                continue
            old = old_tables.tables[table.name]
            # Se leen con los tipos del modelo para convertir fechas y booleanos.
            columns = [c for c in table.columns if c.name in old.columns]
            rows = [dict(r) for r in src.execute(select(*columns)).mappings()]
            valid = [c for c in (_clean_row(r, table, known_ids) for r in rows) if c]
            if valid:
                dst.execute(table.insert(), valid)
                dst.execute(
                    text(
                        "SELECT setval(pg_get_serial_sequence(:t, 'id'), "
                        f'(SELECT max(id) FROM "{table.name}"))'
                    ),
                    {"t": table.name},
                )
            known_ids[table.name] = {r["id"] for r in valid}
            skipped = len(rows) - len(valid)
            print(f"{table.name}: {len(valid)} filas" + (f" ({skipped} huérfanas omitidas)" if skipped else ""))


if __name__ == "__main__":
    main()
