"""Base de conocimiento: preguntas frecuentes, documentos del negocio y preguntas sin respuesta."""
import re
import unicodedata

from sqlalchemy.orm import Session

from backend.models import KnowledgeEntry, UnansweredQuestion, utcnow

_STOPWORDS = {
    "a", "al", "algo", "como", "con", "cual", "cuales", "cuando", "de", "del", "donde",
    "el", "ella", "en", "es", "esta", "estan", "este", "esto", "hay", "hola", "la",
    "las", "le", "les", "lo", "los", "me", "mi", "mis", "muy", "no", "nos", "o",
    "para", "pero", "por", "porque", "que", "quien", "se", "si", "sin", "sobre", "su",
    "sus", "te", "tienen", "tengo", "tu", "tus", "un", "una", "uno", "unos", "y", "ya",
}


def _norm(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", (text or "").lower())
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def _tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]{3,}", _norm(text))
    return {w for w in words if w not in _STOPWORDS}


def list_entries(db: Session, *, active_only: bool = False) -> list[KnowledgeEntry]:
    q = db.query(KnowledgeEntry)
    if active_only:
        q = q.filter(KnowledgeEntry.is_active.is_(True))
    return q.order_by(KnowledgeEntry.id.desc()).all()


def create_entry(
    db: Session,
    *,
    kind: str,
    title: str,
    content: str,
    keywords: str = "",
    is_active: bool = True,
) -> KnowledgeEntry:
    entry = KnowledgeEntry(
        kind=kind,
        title=title.strip(),
        content=content.strip(),
        keywords=keywords.strip(),
        is_active=is_active,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def update_entry(db: Session, entry_id: int, **fields) -> KnowledgeEntry | None:
    entry = db.get(KnowledgeEntry, entry_id)
    if not entry:
        return None
    for key, val in fields.items():
        if hasattr(entry, key):
            setattr(entry, key, val.strip() if isinstance(val, str) else val)
    db.commit()
    db.refresh(entry)
    return entry


def delete_entry(db: Session, entry_id: int) -> bool:
    entry = db.get(KnowledgeEntry, entry_id)
    if not entry:
        return False
    db.delete(entry)
    db.commit()
    return True


def list_unanswered(db: Session, *, status: str | None = "pending") -> list[UnansweredQuestion]:
    q = db.query(UnansweredQuestion)
    if status:
        q = q.filter(UnansweredQuestion.status == status)
    return q.order_by(UnansweredQuestion.id.desc()).all()


def record_unanswered(
    db: Session,
    *,
    question: str,
    conversation_id: int | None = None,
    channel: str = "web",
) -> UnansweredQuestion | None:
    clean = (question or "").strip()
    if len(_tokens(clean)) == 0 or len(clean) < 5:
        return None
    norm_new = _norm(clean)
    for existing in list_unanswered(db, status="pending"):
        if _norm(existing.question) == norm_new:
            return existing
    row = UnansweredQuestion(
        conversation_id=conversation_id,
        question=clean,
        channel=channel,
        status="pending",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def answer_unanswered(
    db: Session,
    question_id: int,
    *,
    answer: str,
    save_to_kb: bool = True,
    keywords: str = "",
) -> UnansweredQuestion | None:
    row = db.get(UnansweredQuestion, question_id)
    if not row:
        return None
    row.answer = answer.strip()
    row.status = "answered"
    row.answered_at = utcnow()
    if save_to_kb:
        entry = create_entry(
            db,
            kind="faq",
            title=row.question,
            content=row.answer,
            keywords=keywords,
        )
        row.knowledge_entry_id = entry.id
    db.commit()
    db.refresh(row)
    return row


def dismiss_unanswered(db: Session, question_id: int) -> UnansweredQuestion | None:
    row = db.get(UnansweredQuestion, question_id)
    if not row:
        return None
    row.status = "dismissed"
    db.commit()
    db.refresh(row)
    return row


def match_knowledge(user_message: str, db: Session) -> KnowledgeEntry | None:
    """Busca una pregunta frecuente o documento que responda directamente a la consulta."""
    msg_tokens = _tokens(user_message)
    if not msg_tokens:
        return None
    norm_msg = _norm(user_message)

    best_entry: KnowledgeEntry | None = None
    best_score = 0.0
    for entry in list_entries(db, active_only=True):
        title_tokens = _tokens(entry.title)
        kw_tokens = _tokens(entry.keywords)
        search_tokens = title_tokens | kw_tokens
        if not search_tokens:
            continue

        if _norm(entry.title) and _norm(entry.title) in norm_msg:
            return entry

        overlap = len(msg_tokens & search_tokens)
        kw_overlap = len(msg_tokens & kw_tokens)
        if overlap == 0:
            continue

        ratio = overlap / max(1, min(len(msg_tokens), len(search_tokens)))
        if overlap >= 2 or kw_overlap >= 1 or ratio >= 0.5:
            score = overlap + 0.5 * kw_overlap + ratio
            if score > best_score:
                best_score = score
                best_entry = entry
    return best_entry


def format_knowledge_context(db: Session, max_chars: int = 3500) -> str:
    """Formatea FAQs y documentos activos para las instrucciones del asistente."""
    entries = list_entries(db, active_only=True)
    if not entries:
        return ""
    lines, total = [], 0
    for entry in entries:
        prefix = "FAQ" if entry.kind == "faq" else "Doc"
        chunk = f"- [{prefix}] {entry.title}: {entry.content}"
        if total + len(chunk) > max_chars:
            break
        lines.append(chunk)
        total += len(chunk)
    return "\n".join(lines)
