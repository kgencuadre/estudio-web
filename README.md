# Estudio Fotográfico — Web, Galerías Pixieset, Chatbot IA (Web + WhatsApp) y CRM

Plataforma personal todo-en-uno para fotógrafos:
- **Web Pública + Portafolio + Formulario de Reservas** (`/`)
- **Galerías Personalizadas tipo Pixieset** (`/galeria/<slug>`) con descarga individual y descarga completa en ZIP
- **Chatbot Vendedor con Gemini IA** (widget en la web + webhooks de WhatsApp e Instagram + simuladores locales)
- **Panel Administrativo / CRM** (`/admin`) con clientes, etiquetas de color, montos pagados, fechas, enlaces de galerías y conversaciones anteriores

## 1. Configuración (`.env`)

Edita el archivo `.env` en la raíz del proyecto:
- `STUDIO_NAME`: Nombre de tu estudio fotográfico
- `GEMINI_API_KEY`: Tu clave de Google Gemini API (si se deja vacía, el chatbot funciona en modo local con respuestas básicas)
- `ADMIN_PASSWORD`: Contraseña para entrar a `/admin`. Obligatoria: vacía o `admin123` no deja entrar
- `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`: Credenciales de Meta WhatsApp Cloud API (opcional; puedes usar el simulador en `/admin` sin ellas)
- `INSTAGRAM_ACCESS_TOKEN`: Token de acceso de la página de Facebook vinculada a tu cuenta profesional de Instagram
- `INSTAGRAM_ACCOUNT_ID`: ID de esa página de Facebook; puedes dejarlo vacío para usar `me`
- `INSTAGRAM_VERIFY_TOKEN`: Cadena secreta que defines y escribes igual en el panel de Webhooks de Meta
- `INSTAGRAM_APP_SECRET`: App Secret de tu aplicación Meta; valida la firma de cada evento entrante
- `META_GRAPH_API_VERSION`: Versión de Graph API (por defecto `v27.0`)

### Conectar mensajes de Instagram

La integración usa Messenger API para Instagram. Necesitas una cuenta profesional de Instagram vinculada a una página de Facebook, una app de Meta con Instagram Messaging, y un token de acceso de página con permisos `instagram_basic`, `instagram_manage_messages` y `pages_manage_metadata`. Activa también **Permitir acceso a mensajes** en Instagram: *Configuración → Mensajes y respuestas a historias → Controles de mensajes → Herramientas conectadas*.

1. Publica esta aplicación bajo un dominio público con HTTPS. Meta no puede llamar a `localhost` ni a una dirección privada de tu red.
2. En el archivo `.env`, define `INSTAGRAM_ACCESS_TOKEN`, el ID de la página si corresponde, `INSTAGRAM_APP_SECRET` y un valor largo aleatorio para `INSTAGRAM_VERIFY_TOKEN`. No compartas estos valores en chats ni los subas al repositorio.
3. Reinicia FastAPI para cargar las variables.
4. En el panel de la app Meta, configura el callback como `https://TU-DOMINIO/api/instagram/webhook`, ingresa exactamente el mismo `INSTAGRAM_VERIFY_TOKEN` y suscribe el campo `messages` del objeto Instagram.
5. Envía un DM de prueba a la cuenta profesional. Debe aparecer en `/admin` como conversación de Instagram y recibir respuesta de la IA; también puedes responder manualmente desde ese chat.

En modo desarrollo puedes usar un túnel HTTPS temporal que reenvíe a `http://localhost:8000`, pero mantén el servidor en ejecución mientras Meta valida y entrega eventos. Para responder a personas que no tienen un rol en la app, Meta exige publicar la app y aprobar los permisos correspondientes en App Review. La integración actual utiliza el flujo con página vinculada y Page Access Token; si tu cuenta usa Instagram Login sin página vinculada, requiere otra modalidad de autenticación.

## 2. Cómo ejecutar el servidor

### Modo unificado (FastAPI sirve la API y el frontend compilado)
```bash
.venv/bin/uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
Luego abre: `http://localhost:8000` (y `http://localhost:8000/admin` para tu panel).

### Modo desarrollo (Frontend con recarga rápida + Backend)
Terminal 1 (Backend):
```bash
.venv/bin/uvicorn backend.main:app --reload --port 8000
```
Terminal 2 (Frontend):
```bash
cd frontend && npm run dev
```
Luego abre `http://localhost:5173`.

## 3. Base de datos PostgreSQL

1. Crear usuario y base (en el servidor): `createuser --pwprompt estudio && createdb -O estudio estudio`
2. Instalar librerías: `.venv/bin/pip install -r requirements.txt` (o `uv pip install -r requirements.txt`)
3. En `.env`: `DATABASE_URL="postgresql+psycopg://estudio:CLAVE@localhost:5432/estudio"`
4. Con el servidor detenido y un respaldo de `studio.db`: `.venv/bin/python -m scripts.migrar_a_postgres`
5. Arrancar el servidor. Para volver atrás, restaura la línea `DATABASE_URL` anterior.

## Webhooks de WhatsApp e Instagram

Define `WHATSAPP_APP_SECRET` (y `INSTAGRAM_APP_SECRET` si es otra app) con la clave secreta de tu app de Meta. Sin ella, los mensajes entrantes se rechazan.

## Instalar y actualizar desde GitHub

El repositorio es público: no hace falta cuenta de GitHub ni iniciar sesión.

Linux (`sudo apt install git python3 python3-venv`) o Termux (`pkg install git`):

    git clone https://github.com/kgencuadre/estudio-web.git
    cd estudio-web
    bash instalar.sh

Instalación limpia: base de datos vacía y sin claves. La contraseña del panel se muestra al final.

Servidor que ya funciona (conserva `.env`, `studio.db` y `uploads`, y hace copia antes):

    git clone https://github.com/kgencuadre/estudio-web.git
    bash estudio-web/instalar.sh --adoptar /ruta/a/la/carpeta/actual

Actualizar: botón en Panel → Seguridad de la app → Actualizaciones, o `bash scripts/actualizar.sh`.

La web compilada (`frontend/dist`) va en el repositorio: tras cambiar el frontend, ejecutar `npm run build` antes de subir.
