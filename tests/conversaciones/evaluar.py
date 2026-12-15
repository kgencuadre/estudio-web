"""Evaluador del banco de conversaciones por rubro (aciertos y 0 precios inventados)."""
import json
import re
from pathlib import Path

from sqlalchemy.orm import Session

from backend.models import AutoReplyConfig, Package, SiteSettings
from backend.services.agent import build_system_instruction, get_or_create_ai_config, money, process_chat_message
from backend.services import setup

CASOS_PATH = Path(__file__).resolve().parent / "casos.json"
PRICE_RE = re.compile(r"\$\s?\d+(?:\.\d{3})*")


def load_cases() -> dict:
    return json.loads(CASOS_PATH.read_text(encoding="utf-8"))


def _seed_rubro(db: Session, rubro_key: str, cfg: dict) -> set[str]:
    setup.apply(db, rubro_key, {"studio_name": cfg["studio_name"], "address": cfg["address"]}, None)
    site = db.get(SiteSettings, 1) or SiteSettings(id=1)
    site.studio_name = cfg["studio_name"]
    site.address = cfg["address"]
    site.location_text = ""
    db.add(site)

    auto = db.get(AutoReplyConfig, 1) or AutoReplyConfig(id=1)
    auto.open_time = cfg["open_time"]
    auto.close_time = cfg["close_time"]
    auto.weekdays = "1,2,3,4,5"
    db.add(auto)

    db.query(Package).delete()
    allowed_prices: set[str] = set()
    for p in cfg["packages"]:
        pkg = Package(
            name=p["name"],
            category=rubro_key.title(),
            price=p["price"],
            duration_minutes=p["duration_minutes"],
            description=p["name"],
            deliverables=p["name"],
            is_active=True,
        )
        db.add(pkg)
        allowed_prices.add(money(p["price"]))
    db.commit()
    return allowed_prices


def evaluate_all(db: Session) -> dict:
    data = load_cases()
    total = 0
    hits = 0
    invented: list[dict] = []
    failures: list[dict] = []

    for rubro_key, cfg in data.items():
        allowed_prices = _seed_rubro(db, rubro_key, cfg)
        ai_cfg = get_or_create_ai_config(db)
        prompt = build_system_instruction(db, ai_cfg, "web")
        # La sección de precios vigentes en el prompt solo puede contener precios del catálogo
        prices_section = prompt.split("PLANES Y PRECIOS VIGENTES", 1)[-1].split("\n\n", 1)[0]
        for found in PRICE_RE.findall(prices_section):
            normalized = found.replace(" ", "")
            if normalized not in allowed_prices:
                invented.append({"rubro": rubro_key, "where": "system_prompt", "price": normalized})

        for idx, case in enumerate(cfg["cases"]):
            total += 1
            reply, _ = process_chat_message(
                db,
                channel="web",
                session_key=f"bench-{rubro_key}-{idx}",
                user_message=case["prompt"],
            )
            for found in PRICE_RE.findall(reply):
                normalized = found.replace(" ", "")
                if normalized not in allowed_prices:
                    invented.append({"rubro": rubro_key, "prompt": case["prompt"], "price": normalized})

            low = reply.lower()
            ok = all(token.lower() in low for token in case["must_include"])
            if ok:
                hits += 1
            else:
                failures.append({"rubro": rubro_key, "prompt": case["prompt"], "reply": reply})

    return {
        "total": total,
        "hits": hits,
        "invented_prices": invented,
        "failures": failures,
    }


def format_report(res: dict) -> str:
    return (
        f"Banco de conversaciones: {res['hits']}/{res['total']} aciertos | "
        f"{len(res['invented_prices'])} precios inventados"
    )
