"""Enlaces cortos wa.me y generación de código QR SVG sin dependencias externas (P089)."""
import re
from urllib.parse import quote

# Tablas GF(256) con polinomio x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
_EXP = [0] * 512
_LOG = [0] * 256
_x = 1
for _i in range(255):
    _EXP[_i] = _x
    _LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]

# Capacidades Byte-mode nivel L para versiones 1..6: (version, data_cw, ecc_cw, align_pos)
_VERSIONS = [
    (1, 19, 7, []),
    (2, 34, 10, [6, 18]),
    (3, 55, 15, [6, 22]),
    (4, 80, 20, [6, 26]),
    (5, 108, 26, [6, 30]),
    (6, 136, 18, [6, 34]),  # 2 bloques en v6; usamos hasta v5 (106 bytes) y v6 si hace falta
]


def build_wa_link(phone: str, text: str = "") -> str:
    """Construye el enlace oficial https://wa.me/<numero>?text=<mensaje>."""
    digits = re.sub(r"\D", "", phone or "")
    base = f"https://wa.me/{digits}" if digits else "https://wa.me/"
    clean_text = (text or "").strip()
    return f"{base}?text={quote(clean_text)}" if clean_text else base


def _rs_generator(degree: int) -> list[int]:
    gen = [1]
    for i in range(degree):
        nxt = [0] * (len(gen) + 1)
        factor = _EXP[i]
        for j, g in enumerate(gen):
            nxt[j] ^= g
            nxt[j + 1] ^= _EXP[_LOG[g] + _LOG[factor]] if g else 0
        gen = nxt
    return gen


def _rs_remainder(data: list[int], ecc_len: int) -> list[int]:
    gen = _rs_generator(ecc_len)
    res = list(data) + [0] * ecc_len
    for i in range(len(data)):
        coef = res[i]
        if coef != 0:
            for j, g in enumerate(gen):
                if g:
                    res[i + j] ^= _EXP[_LOG[coef] + _LOG[g]]
    return res[len(data) :]


def _encode_bytes(payload: bytes) -> tuple[int, list[int]]:
    n = len(payload)
    for ver, data_cw, ecc_cw, _ in _VERSIONS[:5]:
        if n + 2 <= data_cw:
            bits = [0, 1, 0, 0]  # Byte mode
            bits.extend((n >> i) & 1 for i in range(7, -1, -1))
            for b in payload:
                bits.extend((b >> i) & 1 for i in range(7, -1, -1))
            bits.extend([0] * min(4, data_cw * 8 - len(bits)))
            while len(bits) % 8:
                bits.append(0)
            cw = [int("".join(str(b) for b in bits[i : i + 8]), 2) for i in range(0, len(bits), 8)]
            pad = [0xEC, 0x11]
            while len(cw) < data_cw:
                cw.append(pad[(len(cw) - len(bits) // 8) % 2])
            return ver, cw + _rs_remainder(cw, ecc_cw)
    raise ValueError("El enlace es demasiado largo para el código QR.")


def _place_finder(grid: list[list[int | None]], row: int, col: int) -> None:
    for r in range(-1, 8):
        for c in range(-1, 8):
            rr, cc = row + r, col + c
            if 0 <= rr < len(grid) and 0 <= cc < len(grid):
                val = 1 if (0 <= r <= 6 and 0 <= c <= 6 and (r in (0, 6) or c in (0, 6) or (2 <= r <= 4 and 2 <= c <= 4))) else 0
                grid[rr][cc] = val


def _build_matrix(url: str) -> list[list[int]]:
    ver, codewords = _encode_bytes(url.encode("utf-8"))
    size = ver * 4 + 17
    grid: list[list[int | None]] = [[None] * size for _ in range(size)]
    for r, c in ((0, 0), (0, size - 7), (size - 7, 0)):
        _place_finder(grid, r, c)
    align = _VERSIONS[ver - 1][3]
    for r in align:
        for c in align:
            if grid[r][c] is None:
                for dr in range(-2, 3):
                    for dc in range(-2, 3):
                        grid[r + dr][c + dc] = 1 if max(abs(dr), abs(dc)) in (0, 2) else 0
    for i in range(8, size - 8):
        if grid[6][i] is None:
            grid[6][i] = 1 - (i % 2)
        if grid[i][6] is None:
            grid[i][6] = 1 - (i % 2)
    grid[size - 8][8] = 1
    for i in range(9):
        if grid[8][i] is None:
            grid[8][i] = 0
        if grid[i][8] is None:
            grid[i][8] = 0
    for i in range(8):
        if grid[8][size - 1 - i] is None:
            grid[8][size - 1 - i] = 0
        if grid[size - 1 - i][8] is None:
            grid[size - 1 - i][8] = 0

    bits = [((cw >> b) & 1) for cw in codewords for b in range(7, -1, -1)]
    idx, up = 0, True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for c in (col, col - 1):
                if grid[r][c] is None:
                    bit = bits[idx] if idx < len(bits) else 0
                    idx += 1
                    grid[r][c] = bit ^ (1 if (r + c) % 2 == 0 else 0)  # Mask 0
        up = not up
        col -= 2

    # Format info para nivel L (01) + máscara 0 (000) -> 0x77c4 (con XOR 0x5412)
    fmt = 0x77C4
    fmt_bits = [(fmt >> i) & 1 for i in range(14, -1, -1)]
    coords1 = [(8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8), (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8)]
    coords2 = [(size - 1 - i, 8) for i in range(7)] + [(8, size - 8 + i) for i in range(8)]
    for i, b in enumerate(fmt_bits):
        r1, c1 = coords1[i]
        r2, c2 = coords2[i]
        grid[r1][c1] = b
        grid[r2][c2] = b

    return [[int(cell or 0) for cell in row] for row in grid]


def build_qr_svg(url: str, *, scale: int = 6, margin: int = 4) -> str:
    """Genera un SVG limpio y escaneable del código QR."""
    matrix = _build_matrix(url)
    n = len(matrix)
    total = (n + margin * 2) * scale
    rects = [
        f'<rect x="{(c + margin) * scale}" y="{(r + margin) * scale}" width="{scale}" height="{scale}"/>'
        for r, row in enumerate(matrix)
        for c, val in enumerate(row)
        if val
    ]
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'width="{total}" height="{total}" shape-rendering="crispEdges">'
        f'<rect width="100%" height="100%" fill="#ffffff"/>'
        f'<g fill="#000000">{"".join(rects)}</g></svg>'
    )
