import re

from backend.services import modules, terms


def classify_stage_and_intent(message: str, current_stage: str = "SALUDO") -> tuple[str, str]:
    """Classify conversation stage and buyer intent (adapted from Sellbird handler)."""
    text = message.lower().strip()
    rubro = terms.current()
    service = (rubro.words if rubro else terms.GENERIC)["servicio"].singular.lower()
    handoff = tuple(rubro.handoff_phrases) if rubro else ()

    # 1. Explicit escalation / human handoff / complaint
    if any(
        k in text
        for k in [
            "hablar con una persona",
            *handoff,
            "con un humano",
            "reclamo",
            "queja",
            "estafa",
            "abogado",
            "molesto",
        ]
    ):
        return "ESCALADO", "ESCALAR_HUMANO"

    # 2. Opt-out / Not interested (respect immediately, never push)
    if any(
        k in text
        for k in [
            "no me interesa",
            "no gracias",
            "no, gracias",
            "no quiero",
            "deja de escribir",
            "no me escriban",
            "basta",
        ]
    ):
        return "DETENIDO", "NO_INTERESADO"

    # 3. Closing / Ready to book
    if any(
        k in text
        for k in [
            "reservar",
            "agendar",
            "confirmo",
            "quiero ese",
            "quiero el plan",
            f"quiero el {service}",
            f"quiero la {service}",
            "seña",
            "abono",
            "transferencia",
            "como pago",
            "cómo pago",
            "lo tomo",
        ]
    ):
        return "CIERRE", "INTERESADO"

    # 4. Objection handling
    if any(
        k in text
        for k in [
            "muy caro",
            "caro",
            "descuento",
            "rebaja",
            "lo voy a pensar",
            "después te aviso",
            "despues te aviso",
            "otro día",
            "otro dia",
            "no me alcanza",
        ]
    ):
        return "OBJECION", "OBJECION"

    # 5. Presenting packages / pricing / dates
    if any(
        k in text
        for k in [
            "precio",
            "valor",
            "cuanto",
            "cuánto",
            "plan",
            service,
            "incluye",
            "disponibilidad",
            "fecha",
            "horario",
        ]
    ):
        return "PRESENTACION", "PREGUNTA"

    if current_stage in ("SALUDO", ""):
        return "CALIFICACION", "NUEVO"
    return current_stage, "PREGUNTA"


_AI_TELLS = [
    r"^¡?excelente pregunta!?\s*",
    r"^¡?qué buena pregunta!?\s*",
    r"^¡?por supuesto!?\s*",
    r"^entiendo completamente tu preocupación\.?\s*",
    r"^como asistente virtual[^.]*\.\s*",
]


def humanize_reply(text: str) -> str:
    """Strip robotic AI phrasing and em-dashes so replies read like a real person on their phone."""
    cleaned = text.strip()
    for pat in _AI_TELLS:
        cleaned = re.sub(pat, "", cleaned, flags=re.IGNORECASE)
    # Replace em-dashes with commas/periods
    cleaned = cleaned.replace(" — ", ", ").replace("—", ", ")
    # Collapse excessive exclamation marks
    cleaned = re.sub(r"!{2,}", "!", cleaned)
    return cleaned.strip()


_STAGE_HINTS = {
    "SALUDO": "Saluda, pide nombre y tipo de {servicio}, y pregunta para qué fecha lo busca antes de dar precios.",
    "CALIFICACION": "Consigue la fecha deseada y verifica disponibilidad con consultar_agenda antes de presentar planes.",
    "PRESENTACION": "Con fecha revisada, resume planes y recomienda el ideal según lo que busca; termina con 1 sola pregunta.",
    "OBJECION": "Valida su duda con empatía, destaca el valor {del|de la servicio} y sugiere el plan más accesible sin ofrecer descuentos.",
    "CIERRE": "Explica cómo se confirma y se paga según la información del negocio, pide nombre completo y teléfono, y registra si ya confirmó.",
}


# Sin agenda el chat no puede mirar fechas ni anotar reservas.
_NO_AGENDA_HINTS = {
    "SALUDO": "Saluda, pide el nombre y pregunta qué busca antes de dar precios.",
    "CALIFICACION": "Averigua qué necesita antes de recomendar. Este negocio no anota {citas} desde el chat.",
    "PRESENTACION": "Resume las opciones y recomienda la ideal según lo que busca; termina con 1 sola pregunta.",
    "CIERRE": "Pide nombre y teléfono y avisa que el equipo le confirmará. No digas que quedó anotado.",
}


_DEPOSIT_HINT = "Explica el abono del {percent}%, pide nombre completo, teléfono y comprobante, y registra si ya confirmó."


def build_sellbird_guidance(stage: str) -> str:
    percent = terms.deposit_percent()
    own = {**_STAGE_HINTS, "CIERRE": _DEPOSIT_HINT.format(percent=percent)} if percent else _STAGE_HINTS
    hints = own if modules.enabled()["agenda"] else {**own, **_NO_AGENDA_HINTS}
    hint = terms.fill(hints.get(stage, hints["CALIFICACION"]))
    return f"ETAPA ACTUAL: {stage} — {hint}"
