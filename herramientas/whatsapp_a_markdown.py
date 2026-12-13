#!/usr/bin/env python3
"""
Convierte chats exportados de WhatsApp (.txt) a Markdown fácil de leer.

Uso:
    python3 whatsapp_a_markdown.py <carpeta_entrada> <carpeta_salida> [--estudio "Nombre en WhatsApp"] [--anonimizar]

- <carpeta_entrada>: carpeta con los .txt exportados ("Exportar chat" > "Sin archivos").
- <carpeta_salida>: donde se guardan los .md (uno por chat).
- --estudio: tu nombre tal como aparece en el chat; se mostrará como "Estudio".
- --anonimizar: reemplaza el nombre del cliente por "Cliente" y oculta
  teléfonos, correos y RUT (recomendado si se los vas a pasar a la IA).

Soporta el formato de Android ("08/12/26, 14:05 - Nombre: texto")
y el de iPhone ("[08/12/26, 14:05:33] Nombre: texto").
"""
import argparse
import re
from pathlib import Path

# Android: 08/12/26, 14:05 - Nombre: texto   (también "2:05 p. m.")
ANDROID = re.compile(
    r"^(\d{1,2}/\d{1,2}/\d{2,4}),? (\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?\s?m\.?)?) - ([^:]+?): (.*)$",
    re.IGNORECASE,
)
# iPhone: [08/12/26, 14:05:33] Nombre: texto
IPHONE = re.compile(
    r"^\u200e?\[(\d{1,2}/\d{1,2}/\d{2,4}),? (\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?\s?m\.?)?)\] ([^:]+?): (.*)$",
    re.IGNORECASE,
)

TELEFONO = re.compile(r"\+?\d[\d\s\-]{7,}\d")
CORREO = re.compile(r"[\w.\-]+@[\w\-]+\.[\w.]+")
RUT = re.compile(r"\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b")
MULTIMEDIA = re.compile(r"<(Multimedia omitido|Media omitted|archivo omitido)>|(imagen|audio|video|sticker) omitid[oa]", re.IGNORECASE)


def limpiar(texto: str, anonimizar: bool) -> str:
    texto = texto.replace("\u200e", "").strip()
    if MULTIMEDIA.search(texto):
        return "_[archivo multimedia]_"
    if anonimizar:
        texto = CORREO.sub("[correo]", texto)
        texto = RUT.sub("[rut]", texto)
        texto = TELEFONO.sub("[teléfono]", texto)
    return texto


def parsear(lineas):
    mensajes = []
    for linea in lineas:
        linea = linea.rstrip("\n")
        m = ANDROID.match(linea) or IPHONE.match(linea)
        if m:
            fecha, hora, autor, texto = m.groups()
            mensajes.append({"fecha": fecha, "hora": hora, "autor": autor.strip(), "texto": texto})
        elif mensajes and linea.strip():
            # Continuación de un mensaje de varias líneas
            mensajes[-1]["texto"] += "\n" + linea
        # Las líneas de sistema ("Los mensajes están cifrados...") se ignoran
    return mensajes


def convertir(archivo: Path, salida: Path, estudio: str | None, anonimizar: bool) -> int:
    mensajes = parsear(archivo.read_text(encoding="utf-8", errors="replace").splitlines())
    if not mensajes:
        return 0

    md = [f"# Conversación: {'Cliente' if anonimizar else archivo.stem}", ""]
    fecha_actual = None
    autor_anterior = None
    for msg in mensajes:
        if msg["fecha"] != fecha_actual:
            fecha_actual = msg["fecha"]
            md += ["", f"## {fecha_actual}", ""]
            autor_anterior = None
        if estudio and msg["autor"] == estudio:
            autor = "Estudio"
        else:
            autor = "Cliente" if anonimizar else msg["autor"]
        texto = limpiar(msg["texto"], anonimizar).replace("\n", "  \n")
        if autor != autor_anterior:
            md.append(f"**{autor}** ({msg['hora']}):  ")
        md.append(f"{texto}  ")
        autor_anterior = autor
    md.append("")

    destino = salida / (archivo.stem.replace("Chat de WhatsApp con ", "").strip() + ".md")
    destino.write_text("\n".join(md), encoding="utf-8")
    return len(mensajes)


def main():
    p = argparse.ArgumentParser(description="Convierte chats de WhatsApp (.txt) a Markdown.")
    p.add_argument("entrada", type=Path)
    p.add_argument("salida", type=Path)
    p.add_argument("--estudio", help="Tu nombre tal como aparece en WhatsApp")
    p.add_argument("--anonimizar", action="store_true")
    args = p.parse_args()

    args.salida.mkdir(parents=True, exist_ok=True)
    archivos = sorted(args.entrada.glob("*.txt"))
    if not archivos:
        print(f"No encontré archivos .txt en {args.entrada}")
        return
    for f in archivos:
        n = convertir(f, args.salida, args.estudio, args.anonimizar)
        print(f"{f.name}: {n} mensajes" if n else f"{f.name}: formato no reconocido, se omitió")


if __name__ == "__main__":
    main()
