"""Comprobante de un abono en PDF, con las fuentes estándar (no necesita instalar nada)."""

PAGE_WIDTH, PAGE_HEIGHT, MARGIN = 420, 460, 36
VALUE_X, FIRST_ROW, LINE = 190, 340, 30
INK, SOFT = "0.09 0.09 0.11", "0.44 0.44 0.48"


def money(value: float, currency: str) -> str:
    return f"{currency}{round(value):,}".replace(",", ".")


def _text(x: int, y: int, size: int, color: str, value: str) -> bytes:
    # WinAnsi cubre tildes y eñes; lo que no exista (emojis) sale como «?».
    raw = " ".join(value.split()).encode("cp1252", "replace")
    escaped = raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
    return f"BT /F1 {size} Tf {color} rg {x} {y} Td (".encode() + escaped + b") Tj ET\n"


def render_receipt(title: str, subtitle: str, rows: list[tuple[str, str]]) -> bytes:
    content = _text(MARGIN, 410, 20, INK, title) + _text(MARGIN, 388, 12, SOFT, subtitle)
    content += f"{SOFT} RG {MARGIN} 372 m {PAGE_WIDTH - MARGIN} 372 l S\n".encode()
    for index, (label, value) in enumerate(rows):
        y = FIRST_ROW - LINE * index
        content += _text(MARGIN, y, 12, SOFT, label) + _text(VALUE_X, y, 12, INK, value)
    return _document(content)


def _document(content: bytes) -> bytes:
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_WIDTH} {PAGE_HEIGHT}] "
        "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>".encode(),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        f"<< /Length {len(content)} >>\nstream\n".encode() + content + b"endstream",
    ]
    pdf = b"%PDF-1.4\n"
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets = [*offsets, len(pdf)]
        pdf += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    table = "".join(f"{offset:010d} 00000 n \n" for offset in offsets)
    size = len(objects) + 1
    return pdf + (
        f"xref\n0 {size}\n0000000000 65535 f \n{table}"
        f"trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{len(pdf)}\n%%EOF\n"
    ).encode()
