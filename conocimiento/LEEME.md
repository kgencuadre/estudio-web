# Conversaciones de referencia para el asistente

## Cómo funciona
- `whatsapp_exportados/`: deja aquí los `.txt` que exportas desde WhatsApp
  (chat → ⋮ → Más → Exportar chat → **Sin archivos**). El bot NO lee esta carpeta.
- `conversaciones/`: los `.md` que pongas aquí **sí los lee el bot** en cada respuesta,
  como ejemplos de tu forma de vender (sección 7 del entrenamiento).

## Convertir los chats
Desde la carpeta del proyecto:

```bash
.venv/bin/python herramientas/whatsapp_a_markdown.py conocimiento/whatsapp_exportados conocimiento/whatsapp_md --estudio "TU NOMBRE EN WHATSAPP" --anonimizar
```

Eso crea los `.md` en `conocimiento/whatsapp_md/` (el bot tampoco lee esa carpeta).
Revísalos y **copia solo los 3 a 5 mejores** (los que terminaron en reserva) a `conversaciones/`.

## Recomendaciones
- Pocos y buenos: el bot imita todo, incluidos errores y precios antiguos.
- El bot lee como máximo ~30.000 caracteres en total; si te pasas, ignora los últimos archivos (orden alfabético).
- Usa `--anonimizar` y revisa que no queden nombres o datos personales dentro de los mensajes.
- Los cambios se aplican al instante, no hace falta reiniciar el servidor.
