"""Pruebas de velocidad, compresión, caché y presupuesto de descarga inicial (01 §I)."""
import gzip
import time
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import FRONTEND_DIST, app


def test_gzip_compression_enabled():
    with TestClient(app) as client:
        resp = client.get("/api/studio", headers={"Accept-Encoding": "gzip"})
        assert resp.status_code == 200
        if len(resp.content) >= 500:
            assert resp.headers.get("content-encoding") == "gzip"


def test_assets_have_immutable_cache_headers():
    assets_dir = FRONTEND_DIST / "assets"
    if not assets_dir.exists():
        return
    js_files = list(assets_dir.glob("*.js"))
    assert js_files, "Debe existir al menos un bundle JS en frontend/dist/assets"
    target = js_files[0].name
    with TestClient(app) as client:
        resp = client.get(f"/assets/{target}")
        assert resp.status_code == 200
        cc = resp.headers.get("cache-control", "")
        assert "immutable" in cc
        assert "max-age=31536000" in cc


def test_initial_landing_download_under_300kb_gzip():
    index_html = FRONTEND_DIST / "index.html"
    assert index_html.exists(), "Falta frontend/dist/index.html"
    assets_dir = FRONTEND_DIST / "assets"
    html_text = index_html.read_text(encoding="utf-8")

    total_gzip = len(gzip.compress(html_text.encode("utf-8")))
    for path in assets_dir.iterdir():
        if path.name in html_text and path.is_file():
            total_gzip += len(gzip.compress(path.read_bytes()))

    assert total_gzip < 300 * 1024, f"Descarga inicial excede 300 KB gzip: {total_gzip} bytes"


def test_public_endpoints_latency_within_budget():
    with TestClient(app) as client:
        t0 = time.perf_counter()
        r1 = client.get("/api/studio")
        t1 = time.perf_counter()
        assert r1.status_code == 200
        assert (t1 - t0) < 0.5
