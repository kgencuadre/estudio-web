"""Respaldo y restauración completa (base de datos SQLite y carpeta de fotos)."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile
import zipfile

BACKUP_PREFIX = "respaldo_"
CONFIG_NAME = "respaldo_config.json"


def _sqlite_backup(source_db: Path, target_db: Path) -> None:
    """Copia en caliente una base SQLite de forma segura."""
    src = sqlite3.connect(source_db)
    dst = sqlite3.connect(target_db)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()


def crear_respaldo(
    origen: Path,
    destino: Path,
    *,
    db_path: Path | None = None,
    uploads_dir: Path | None = None,
    mantener: int = 7,
) -> Path:
    """Crea un archivo ZIP con la base de datos y las fotos subidas, y rota copias antiguas."""
    origen = Path(origen)
    destino = Path(destino)
    destino.mkdir(parents=True, exist_ok=True)

    db_file = Path(db_path) if db_path else origen / "studio.db"
    fotos_dir = Path(uploads_dir) if uploads_dir else origen / "uploads"

    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
    zip_path = destino / f"{BACKUP_PREFIX}{stamp}.zip"

    uploads_count = 0
    db_included = False
    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_zip = Path(tmp_dir) / zip_path.name
        with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            if db_file.is_file():
                tmp_db = Path(tmp_dir) / "studio.db"
                _sqlite_backup(db_file, tmp_db)
                zf.write(tmp_db, arcname="studio.db")
                db_included = True
            if fotos_dir.is_dir():
                for item in sorted(fotos_dir.rglob("*")):
                    if item.is_file():
                        rel = item.relative_to(fotos_dir)
                        zf.write(item, arcname=str(Path("uploads") / rel))
                        uploads_count += 1
            manifest = {
                "created_at": datetime.now(timezone.utc).isoformat(),
                "db_included": db_included,
                "uploads_count": uploads_count,
            }
            zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2))
        os.replace(tmp_zip, zip_path)

    if mantener > 0:
        existentes = sorted(destino.glob(f"{BACKUP_PREFIX}*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
        for viejo in existentes[mantener:]:
            viejo.unlink(missing_ok=True)

    return zip_path


def listar_respaldos(carpeta: Path) -> list[dict]:
    """Devuelve los respaldos disponibles ordenados del más reciente al más antiguo."""
    carpeta = Path(carpeta)
    if not carpeta.is_dir():
        return []
    archivos = sorted(carpeta.glob(f"{BACKUP_PREFIX}*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
    resultado = []
    for item in archivos:
        st = item.stat()
        resultado.append({
            "name": item.name,
            "size_bytes": st.st_size,
            "created_at": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
        })
    return resultado


def restaurar_respaldo(
    archivo_zip: Path,
    destino: Path,
    *,
    db_path: Path | None = None,
    uploads_dir: Path | None = None,
) -> dict:
    """Restaura un respaldo ZIP en una carpeta destino (puede estar vacía)."""
    archivo_zip = Path(archivo_zip)
    destino = Path(destino)
    if not zipfile.is_zipfile(archivo_zip):
        raise ValueError("El archivo no es un respaldo ZIP válido.")

    destino.mkdir(parents=True, exist_ok=True)
    db_target = Path(db_path) if db_path else destino / "studio.db"
    fotos_target = Path(uploads_dir) if uploads_dir else destino / "uploads"

    resolved_fotos = fotos_target.resolve()
    db_restored = False
    files_restored = 0

    with zipfile.ZipFile(archivo_zip, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            member = info.filename.replace("\\", "/")
            if member.startswith("/") or ".." in Path(member).parts:
                raise ValueError(f"Ruta insegura en el respaldo: {info.filename}")

            if member == "studio.db":
                db_target.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile(dir=db_target.parent, delete=False) as tmp:
                    tmp.write(zf.read(info))
                    tmp_name = tmp.name
                os.replace(tmp_name, db_target)
                db_restored = True
            elif member.startswith("uploads/"):
                rel = Path(member).relative_to("uploads")
                out = (fotos_target / rel).resolve()
                out.relative_to(resolved_fotos)
                out.parent.mkdir(parents=True, exist_ok=True)
                with zf.open(info) as src, open(out, "wb") as dst:
                    shutil.copyfileobj(src, dst)
                files_restored += 1

    return {"ok": True, "db_restored": db_restored, "files_restored": files_restored}


def leer_config(carpeta: Path) -> dict:
    cfg = Path(carpeta) / CONFIG_NAME
    if cfg.is_file():
        try:
            data = json.loads(cfg.read_text(encoding="utf-8"))
            return {
                "schedule_hours": max(0, int(data.get("schedule_hours", 24))),
                "keep": max(1, int(data.get("keep", 7))),
            }
        except (ValueError, OSError):
            pass
    return {"schedule_hours": 24, "keep": 7}


def guardar_config(carpeta: Path, *, schedule_hours: int, keep: int = 7) -> dict:
    carpeta = Path(carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    data = {"schedule_hours": max(0, int(schedule_hours)), "keep": max(1, int(keep))}
    (carpeta / CONFIG_NAME).write_text(json.dumps(data, indent=2), encoding="utf-8")
    return data


def respaldo_programado_si_toca(
    origen: Path,
    destino: Path,
    *,
    db_path: Path | None = None,
    uploads_dir: Path | None = None,
    cada_horas: int = 24,
    mantener: int = 7,
) -> Path | None:
    """Crea un respaldo si la frecuencia está activa y el último supera `cada_horas`."""
    if cada_horas <= 0:
        return None
    actuales = listar_respaldos(destino)
    if actuales:
        ultimo = datetime.fromisoformat(actuales[0]["created_at"])
        edad_horas = (datetime.now(timezone.utc) - ultimo).total_seconds() / 3600.0
        if edad_horas < cada_horas:
            return None
    return crear_respaldo(origen, destino, db_path=db_path, uploads_dir=uploads_dir, mantener=mantener)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Respaldo y restauración del negocio")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_crear = sub.add_parser("crear", help="Crear respaldo ZIP")
    p_crear.add_argument("--origen", type=Path, default=Path("."))
    p_crear.add_argument("--destino", type=Path, default=Path("respaldos"))
    p_crear.add_argument("--mantener", type=int, default=7)

    p_rest = sub.add_parser("restaurar", help="Restaurar respaldo ZIP")
    p_rest.add_argument("archivo", type=Path)
    p_rest.add_argument("--destino", type=Path, default=Path("."))

    p_list = sub.add_parser("listar", help="Listar respaldos")
    p_list.add_argument("--destino", type=Path, default=Path("respaldos"))

    args = parser.parse_args(argv)
    if args.cmd == "crear":
        out = crear_respaldo(args.origen, args.destino, mantener=args.mantener)
        print(out)
    elif args.cmd == "restaurar":
        res = restaurar_respaldo(args.archivo, args.destino)
        print(json.dumps(res, ensure_ascii=False))
    elif args.cmd == "listar":
        print(json.dumps(listar_respaldos(args.destino), ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
