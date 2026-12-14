"""Asistente de primera vez: elegir rubro y dejar el negocio listo. Se puede repetir sin borrar."""
import json

from sqlalchemy.orm import Session

from backend.models import (
    AIConfig, Appointment, AutomationWorkflow, Booking, Client, EmailConfig, MessageContentSettings, Package, SiteSettings,
)
from backend.services import automations, business, mailer, message_content, prompt_defaults, rubros, terms


def pending(db: Session) -> bool:
    """Instalación nueva: sin rubro elegido y sin nadie atendido todavía."""
    cfg = db.get(SiteSettings, 1)
    chosen = bool(cfg and cfg.rubro)
    return not chosen and all(db.query(model).first() is None for model in (Client, Appointment, Booking))


def options() -> list[dict]:
    loaded = [rubros.load(rubro_id) for rubro_id in rubros.available()]
    return [
        {
            "id": r.id,
            "name": r.name,
            "modules": r.modules,
            "words": {key: word.model_dump() for key, word in r.words.items()},
        }
        for r in loaded
    ]


def _defaults(db: Session) -> dict:
    """Lo que se guardaría hoy, con el rubro actual, si el dueño no tocara nada."""
    return {
        "name": business.profile(db).name,
        "ai": prompt_defaults.default_sections(db=db),
        "templates": message_content.default_email_templates(terms.current(db)),
        "fallbacks": message_content.default_ai_fallbacks(terms.current(db)),
        "policies": mailer.default_service_policies(db),
        "sale_nodes": json.dumps(automations._sale_nodes(db), ensure_ascii=False),
    }


def _swap_json(stored: str, old: dict, new: dict) -> str:
    """Lo que sigue como venía se cambia por lo del rubro nuevo, o sobra si allí no existe."""
    saved = json.loads(stored or "{}")
    untouched = {key for key, value in saved.items() if value == old.get(key)}
    kept = {key: value for key, value in saved.items() if key not in untouched}
    return json.dumps({**{key: new[key] for key in new if key in untouched or key not in saved}, **kept}, ensure_ascii=False)


def _refresh_texts(db: Session, old: dict) -> None:
    """Cambia al rubro nuevo solo los textos guardados que siguen como venían."""
    new = _defaults(db)
    ai = db.get(AIConfig, 1)
    if ai:
        for field, text in new["ai"].items():
            if getattr(ai, field) == old["ai"].get(field):
                setattr(ai, field, text)
    content = db.get(MessageContentSettings, 1)
    if content:
        content.email_templates_json = _swap_json(content.email_templates_json, old["templates"], new["templates"])
        content.ai_fallback_json = _swap_json(content.ai_fallback_json, old["fallbacks"], new["fallbacks"])
    email = db.get(EmailConfig, 1)
    if email:
        if email.sender_name == old["name"]:
            email.sender_name = new["name"]
        if email.service_policies == old["policies"]:
            email.service_policies = new["policies"]
    for workflow in db.query(AutomationWorkflow).filter(AutomationWorkflow.nodes_json == old["sale_nodes"]):
        workflow.nodes_json = new["sale_nodes"]


def _retire_examples(db: Session, rubro_id: str, delete: bool) -> None:
    """Los servicios de ejemplo sin tocar del rubro anterior dejan de ofrecerse."""
    examples = {(s.name, s.description, s.price, s.includes) for s in rubros.load(rubro_id).services}
    for package in db.query(Package).all():
        if (package.name, package.description, package.price, package.deliverables) not in examples:
            continue
        if delete:
            db.delete(package)
        else:
            package.is_active = False


def _offer(db: Session, name: str, price: float, description: str = "", includes: str = "", popular: bool = False) -> None:
    existing = db.query(Package).filter(Package.name == name).first()
    if existing:
        existing.is_active = True
        return
    db.add(Package(name=name, price=price, description=description, deliverables=includes, is_popular=popular, is_active=True))


def apply(db: Session, rubro_id: str, business_data: dict, service: dict | None) -> None:
    rubro = rubros.load(rubro_id)
    first_time = pending(db)
    old_rubro = business.profile(db).rubro
    old = _defaults(db)

    cfg = db.get(SiteSettings, 1)
    if not cfg:
        cfg = SiteSettings(id=1)
        db.add(cfg)
    for field, value in {**business_data, "rubro": rubro_id}.items():
        setattr(cfg, field, value)
    db.flush()

    changed = old_rubro != rubro_id
    if changed:
        _retire_examples(db, old_rubro, delete=first_time)
    elif first_time and service:
        _retire_examples(db, rubro_id, delete=True)
    db.flush()
    if service:
        _offer(db, service["name"], service["price"])
    elif changed:
        for item in rubro.services:
            _offer(db, item.name, item.price, item.description, item.includes, item.popular)
    db.flush()
    _refresh_texts(db, old)
    db.commit()
    automations.ensure_default_workflows(db)
