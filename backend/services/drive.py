import json
from urllib.parse import urlencode
import httpx
from sqlalchemy.orm import Session

from backend.services import business
from backend.models import DriveConfig, Gallery, Photo

DRIVE_SCOPE = "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email"


def get_or_create_drive_config(db: Session) -> DriveConfig:
    cfg = db.query(DriveConfig).filter(DriveConfig.id == 1).first()
    if not cfg:
        cfg = DriveConfig(id=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def build_auth_url(cfg: DriveConfig, redirect_uri: str, state: str) -> str:
    params = {
        "client_id": cfg.client_id.strip(),
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": DRIVE_SCOPE,
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    }
    return f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"


def exchange_code_for_tokens(db: Session, cfg: DriveConfig, code: str, redirect_uri: str) -> None:
    resp = httpx.post(
        "https://oauth2.googleapis.com/token",
        data={
            "code": code,
            "client_id": cfg.client_id.strip(),
            "client_secret": cfg.client_secret.strip(),
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        },
        timeout=20.0,
    )
    if not resp.is_success:
        cfg.last_error = f"Error OAuth: {resp.text[:250]}"
        db.commit()
        raise RuntimeError(cfg.last_error)

    data = resp.json()
    cfg.access_token = data.get("access_token", "")
    if data.get("refresh_token"):
        cfg.refresh_token = data["refresh_token"]
    cfg.enabled = True
    cfg.last_error = ""

    # Fetch connected Google account email
    if cfg.access_token:
        u = httpx.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {cfg.access_token}"},
            timeout=10.0,
        )
        if u.is_success:
            cfg.connected_email = u.json().get("email", "")

    db.commit()


def _refresh_access_token(db: Session, cfg: DriveConfig) -> str:
    if not cfg.refresh_token or not cfg.client_id or not cfg.client_secret:
        raise RuntimeError("Google Drive no está conectado")

    resp = httpx.post(
        "https://oauth2.googleapis.com/token",
        data={
            "client_id": cfg.client_id.strip(),
            "client_secret": cfg.client_secret.strip(),
            "refresh_token": cfg.refresh_token.strip(),
            "grant_type": "refresh_token",
        },
        timeout=20.0,
    )
    if not resp.is_success:
        cfg.last_error = f"Error renovando token Drive: {resp.text[:250]}"
        db.commit()
        raise RuntimeError(cfg.last_error)

    cfg.access_token = resp.json().get("access_token", "")
    cfg.last_error = ""
    db.commit()
    return cfg.access_token


def _drive_request(db: Session, cfg: DriveConfig, method: str, url: str, **kwargs) -> httpx.Response:
    token = cfg.access_token or _refresh_access_token(db, cfg)
    headers = dict(kwargs.pop("headers", {}))
    headers["Authorization"] = f"Bearer {token}"
    resp = httpx.request(method, url, headers=headers, timeout=60.0, **kwargs)
    if resp.status_code == 401:
        token = _refresh_access_token(db, cfg)
        headers["Authorization"] = f"Bearer {token}"
        resp = httpx.request(method, url, headers=headers, timeout=60.0, **kwargs)
    return resp


def _create_folder(db: Session, cfg: DriveConfig, name: str, parent_id: str = "") -> str:
    meta: dict = {"name": name, "mimeType": "application/vnd.google-apps.folder"}
    if parent_id:
        meta["parents"] = [parent_id]
    resp = _drive_request(
        db,
        cfg,
        "POST",
        "https://www.googleapis.com/drive/v3/files",
        json=meta,
    )
    if not resp.is_success:
        raise RuntimeError(f"Error creando carpeta Drive: {resp.text[:200]}")
    return resp.json()["id"]


def _find_folder_by_name(db: Session, cfg: DriveConfig, name: str, parent_id: str = "") -> str | None:
    escaped = name.replace("'", "\\'")
    q = f"name = '{escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    if parent_id:
        q += f" and '{parent_id}' in parents"
    resp = _drive_request(
        db,
        cfg,
        "GET",
        "https://www.googleapis.com/drive/v3/files",
        params={"q": q, "fields": "files(id,name)", "pageSize": 5},
    )
    if resp.is_success:
        files = resp.json().get("files") or []
        if files:
            return files[0]["id"]
    return None


def ensure_gallery_folder(db: Session, cfg: DriveConfig, gallery: Gallery) -> str:
    if gallery.drive_folder_id:
        return gallery.drive_folder_id
    if not cfg.root_folder_id:
        existing_root = _find_folder_by_name(db, cfg, f"{business.profile(db).name} - Galerías")
        cfg.root_folder_id = existing_root or _create_folder(db, cfg, f"{business.profile(db).name} - Galerías")
        db.commit()
    existing_sub = _find_folder_by_name(db, cfg, gallery.title, parent_id=cfg.root_folder_id)
    folder_id = existing_sub or _create_folder(db, cfg, gallery.title, parent_id=cfg.root_folder_id)
    gallery.drive_folder_id = folder_id
    db.commit()
    return folder_id


def upload_photo_to_drive(
    db: Session,
    cfg: DriveConfig,
    gallery: Gallery,
    filename: str,
    content: bytes,
    mime_type: str = "image/jpeg",
) -> str:
    folder_id = ensure_gallery_folder(db, cfg, gallery)
    metadata = {"name": filename, "parents": [folder_id]}

    boundary = "===studio_drive_boundary==="
    body = (
        f"--{boundary}\r\n"
        "Content-Type: application/json; charset=UTF-8\r\n\r\n"
        f"{json.dumps(metadata)}\r\n"
        f"--{boundary}\r\n"
        f"Content-Type: {mime_type}\r\n\r\n"
    ).encode("utf-8") + content + f"\r\n--{boundary}--".encode("utf-8")

    resp = _drive_request(
        db,
        cfg,
        "POST",
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
        headers={"Content-Type": f"multipart/related; boundary={boundary}"},
        content=body,
    )
    if not resp.is_success:
        cfg.last_error = f"Error subiendo foto a Drive: {resp.text[:250]}"
        db.commit()
        raise RuntimeError(cfg.last_error)
    return resp.json()["id"]


def download_file_from_drive(db: Session, file_id: str) -> tuple[bytes, str]:
    cfg = get_or_create_drive_config(db)
    resp = _drive_request(
        db,
        cfg,
        "GET",
        f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media",
    )
    if not resp.is_success:
        raise RuntimeError(f"No se pudo descargar de Google Drive ({resp.status_code})")
    content_type = resp.headers.get("content-type", "image/jpeg")
    return resp.content, content_type


def delete_file_from_drive(db: Session, file_id: str) -> None:
    if not file_id:
        return
    cfg = get_or_create_drive_config(db)
    if not cfg.refresh_token:
        return
    _drive_request(db, cfg, "DELETE", f"https://www.googleapis.com/drive/v3/files/{file_id}")


def list_drive_folder_images(db: Session, cfg: DriveConfig, folder_id: str) -> list[dict]:
    """List all non-trashed image files inside a Google Drive folder."""
    items: list[dict] = []
    page_token: str | None = None
    while True:
        params: dict = {
            "q": f"'{folder_id}' in parents and trashed = false and mimeType contains 'image/'",
            "fields": "nextPageToken,files(id,name,mimeType)",
            "pageSize": 200,
            "orderBy": "name",
        }
        if page_token:
            params["pageToken"] = page_token
        resp = _drive_request(db, cfg, "GET", "https://www.googleapis.com/drive/v3/files", params=params)
        if not resp.is_success:
            raise RuntimeError(f"Error listando archivos en Drive: {resp.text[:200]}")
        data = resp.json()
        items.extend(data.get("files") or [])
        page_token = data.get("nextPageToken")
        if not page_token:
            break
    return items


def sync_gallery_with_drive(db: Session, gallery: Gallery) -> dict:
    """Sync a gallery's database photos with its Google Drive folder."""
    cfg = get_or_create_drive_config(db)
    if not cfg.enabled or not cfg.refresh_token:
        raise RuntimeError("Google Drive no está conectado o activado")

    folder_id = ensure_gallery_folder(db, cfg, gallery)
    drive_files = list_drive_folder_images(db, cfg, folder_id)
    drive_by_id = {f["id"]: f for f in drive_files}

    existing_drive_ids = {
        p.drive_file_id for p in gallery.photos if p.storage_type == "drive" and p.drive_file_id
    }

    added = 0
    for f in drive_files:
        fid = f["id"]
        if fid not in existing_drive_ids:
            db.add(
                Photo(
                    gallery_id=gallery.id,
                    filename=f"{gallery.slug}_{fid[:12]}.jpg",
                    original_name=f.get("name") or "foto.jpg",
                    storage_type="drive",
                    drive_file_id=fid,
                    is_portfolio_featured=False,
                )
            )
            added += 1

    removed = 0
    for p in list(gallery.photos):
        if p.storage_type == "drive" and p.drive_file_id and p.drive_file_id not in drive_by_id:
            db.delete(p)
            removed += 1

    db.commit()
    return {"added": added, "removed": removed, "total": len(drive_files)}
