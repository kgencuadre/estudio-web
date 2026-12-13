import re


def classify_stage_and_intent(message: str, current_stage: str = "SALUDO") -> tuple[str, str]:
    """Classify conversation stage and buyer intent (adapted from Sellbird handler)."""
    text = message.lower().strip()

    # 1. Explicit escalation / human handoff / complaint
    if any(
        k in text
        for k in [
            "hablar con una persona",
            "hablar con el fotografo",
            "hablar con el fotógrafo",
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
            "quiero el paquete",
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
            "paquete",
            "plan",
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
    "SALUDO": "Saluda, pide nombre y tipo de sesión, y pregunta para qué fecha la busca antes de dar precios.",
    "CALIFICACION": "Consigue la fecha deseada y verifica disponibilidad con consultar_agenda antes de presentar planes.",
    "PRESENTACION": "Con fecha revisada, resume planes y recomienda el ideal según lo que busca; termina con 1 sola pregunta.",
    "OBJECION": "Valida su duda con empatía, destaca el valor de la sesión y sugiere el plan más accesible sin ofrecer descuentos.",
    "CIERRE": "Explica el abono del 30%, pide nombre completo, teléfono y comprobante, y registra si ya confirmó.",
}


def build_sellbird_guidance(stage: str) -> str:
    hint = _STAGE_HINTS.get(stage, _STAGE_HINTS["CALIFICACION"])
    return f"ETAPA ACTUAL: {stage} — {hint}"
