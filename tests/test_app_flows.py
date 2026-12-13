"""Smoke and core workflow checks against synthetic, isolated app data."""
import os
import re
import tempfile
import unittest
from pathlib import Path

_sandbox = tempfile.TemporaryDirectory(prefix="kgencuadre_audit_")
_root = Path(_sandbox.name)
os.environ.update({
    "DATABASE_URL": f"sqlite:///{_root / 'audit.db'}",
    "UPLOAD_DIR": str(_root / "uploads"),
    "ADMIN_PASSWORD": "audit-only-password",
    "ADMIN_SECRET": "audit-only-secret",
    "GEMINI_API_KEY": "",
    "WHATSAPP_ACCESS_TOKEN": "",
    "WHATSAPP_PHONE_NUMBER_ID": "",
    "WHATSAPP_APP_SECRET": "",
    "WHATSAPP_VERIFY_TOKEN": "audit-whatsapp-token",
    "INSTAGRAM_ACCESS_TOKEN": "",
    "INSTAGRAM_APP_SECRET": "",
    "INSTAGRAM_VERIFY_TOKEN": "audit-instagram-token",
    "VAPID_PUBLIC_KEY": "",
    "VAPID_PRIVATE_KEY": "",
    "CALENDAR_ICS_TOKEN": "",
})

from fastapi.testclient import TestClient  # noqa: E402
from backend.database import engine  # noqa: E402
from backend.main import app  # noqa: E402


class AppFlowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.client.__enter__()
        result = cls.client.post("/api/admin/login", json={"password": "audit-only-password"})
        if result.status_code != 200:
            raise AssertionError(f"Synthetic admin login failed: {result.status_code}")
        cls.auth = {"Authorization": f"Bearer {result.json()['token']}"}

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)
        engine.dispose()
        _sandbox.cleanup()

    def test_public_shell_auth_and_dashboard(self):
        for path in ("/", "/manifest.webmanifest", "/chat", "/chat.webmanifest", "/admin-chat", "/admin-chat.webmanifest", "/api/studio", "/api/packages"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 200)
        self.assertIn("chat.webmanifest", self.client.get("/chat").text)
        self.assertEqual(self.client.get("/chat.webmanifest").json()["start_url"], "/chat")
        self.assertIn("admin-chat.webmanifest", self.client.get("/admin-chat").text)
        self.assertEqual(self.client.get("/admin-chat.webmanifest").json()["start_url"], "/admin-chat")
        self.assertEqual(self.client.get("/api/admin/dashboard").status_code, 401)
        self.assertEqual(self.client.get("/api/admin/dashboard", headers=self.auth).status_code, 200)

    def test_client_portal_account_and_gallery_isolation(self):
        client = self.client.post("/api/admin/clients", headers=self.auth, json={"name": "Portal sintético", "email": "portal@example.test"})
        self.assertEqual(client.status_code, 200, client.text)
        client_id = client.json()["id"]
        created = self.client.put(f"/api/admin/clients/{client_id}/portal-account", headers=self.auth, json={"email":"portal@example.test","password":"test-password-123"})
        self.assertEqual(created.status_code, 200, created.text)
        login = self.client.post("/api/client-portal/login", json={"email":"portal@example.test","password":"test-password-123"})
        self.assertEqual(login.status_code, 200, login.text)
        token = login.json()["token"]
        self.assertEqual(self.client.get("/api/client-portal/galleries", headers={"Authorization":f"Bearer {token}"}).json(), [])
        self.assertEqual(self.client.get("/api/client-portal/galleries").status_code, 401)
        self.assertEqual(self.client.post("/api/client-portal/login", json={"email":"portal@example.test","password":"incorrect"}).status_code, 401)

    def test_all_admin_read_routes_avoid_server_errors(self):
        for path, operations in app.openapi()["paths"].items():
            if not path.startswith("/api/admin/") or "get" not in operations:
                continue
            concrete = re.sub(r"\{[^/]+\}", "999999", path)
            with self.subTest(path=path):
                response = self.client.get(concrete, headers=self.auth)
                self.assertTrue(response.status_code < 500 or response.status_code == 503, response.text)

    def test_client_package_and_booking_flow(self):
        pkg = self.client.post("/api/admin/packages", headers=self.auth, json={"name": "Audit", "price": 12345})
        self.assertEqual(pkg.status_code, 200, pkg.text)
        client = self.client.post("/api/admin/clients", headers=self.auth, json={"name": "Cliente sintético", "package_id": pkg.json()["id"]})
        self.assertEqual(client.status_code, 200, client.text)
        cid = client.json()["id"]
        updated = self.client.patch(f"/api/admin/clients/{cid}", headers=self.auth, json={"notes": "audit"})
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["notes"], "audit")
        self.assertEqual(self.client.delete(f"/api/admin/clients/{cid}", headers=self.auth).status_code, 200)
        booking = self.client.post("/api/bookings", json={"name": "Reserva sintética", "phone": "+56900000001", "message": "audit"})
        self.assertEqual(booking.status_code, 200, booking.text)
        rows = self.client.get("/api/admin/bookings", headers=self.auth)
        self.assertEqual(rows.status_code, 200, rows.text)
        self.assertTrue(any(row["id"] == booking.json()["id"] for row in rows.json()))
        self.assertEqual(self.client.delete(f"/api/admin/packages/{pkg.json()['id']}", headers=self.auth).status_code, 200)

    def test_appointment_conflict_and_mutations(self):
        body = {"title": "Bloque sintético", "date": "2032-01-10", "time": "10:00", "is_personal": True}
        first = self.client.post("/api/admin/appointments", headers=self.auth, json=body)
        self.assertEqual(first.status_code, 200, first.text)
        body.update(title="Solapamiento", time="10:30")
        conflict = self.client.post("/api/admin/appointments", headers=self.auth, json=body)
        self.assertEqual(conflict.status_code, 409)
        aid = first.json()["id"]
        self.assertEqual(self.client.patch(f"/api/admin/appointments/{aid}", headers=self.auth, json={"time": "12:00"}).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/admin/appointments/{aid}", headers=self.auth).status_code, 200)

    def test_gallery_pin_photo_and_download_flow(self):
        gallery = self.client.post("/api/admin/galleries", headers=self.auth, json={"title": "Galería sintética", "slug": "audit-galeria", "access_pin": "4321"})
        self.assertEqual(gallery.status_code, 200, gallery.text)
        from PIL import Image
        import io
        image = io.BytesIO()
        Image.new("RGB", (2, 2), color=(200, 180, 120)).save(image, format="PNG")
        upload = self.client.post(f"/api/admin/galleries/{gallery.json()['id']}/photos", headers=self.auth, files=[("files", ("foto.png", image.getvalue(), "image/png"))])
        self.assertEqual(upload.status_code, 200, upload.text)
        photo_id = upload.json()["uploaded"][0]["id"]
        self.assertTrue(self.client.get("/api/galleries/audit-galeria").json()["locked"])
        self.assertEqual(self.client.post("/api/galleries/audit-galeria/verify-pin", json={"pin": "0000"}).status_code, 401)
        pin = self.client.post("/api/galleries/audit-galeria/verify-pin", json={"pin": "4321"})
        self.assertEqual(pin.status_code, 200, pin.text)
        token = pin.json()["token"]
        photos = self.client.get(f"/api/galleries/audit-galeria?pt={token}").json()["photos"]
        self.assertEqual(len(photos), 1)
        # Cada foto trae su propio enlace firmado; la llave de la galería ya no sirve.
        self.assertEqual(self.client.get(photos[0]["url"]).status_code, 200)
        self.assertEqual(self.client.get(f"/api/photos/{photo_id}/file?pt={token}").status_code, 404)
        self.assertEqual(self.client.post(f"/api/galleries/audit-galeria/photos/{photo_id}/favorite?pt={token}").status_code, 200)
        self.assertEqual(self.client.get(f"/api/galleries/audit-galeria/photos/{photo_id}/download?pt={token}").status_code, 200)
        archive = self.client.get(f"/api/galleries/audit-galeria/download-zip?pt={token}")
        self.assertEqual(archive.status_code, 200)
        self.assertEqual(self.client.delete(f"/api/admin/galleries/{gallery.json()['id']}", headers=self.auth).status_code, 200)

    def test_chat_channels_fallback_and_history(self):
        web = self.client.post("/api/chat", json={"session_id": "audit-web", "name": "Cliente", "message": "Hola"})
        self.assertEqual(web.status_code, 200, web.text)
        self.assertTrue(web.json()["reply"])
        self.assertEqual(self.client.get("/api/chat/audit-web").status_code, 200)
        for path, body in (("/api/whatsapp/simulate", {"phone": "+56900000002", "message": "Hola"}), ("/api/instagram/simulate", {"username": "@audit", "message": "Hola"})):
            response = self.client.post(path, headers=self.auth, json=body)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertTrue(response.json()["reply"])

    def test_automation_config_and_unavailable_external_paths(self):
        workflow = self.client.post("/api/admin/automations", headers=self.auth, json={
            "name": "Push aislado", "trigger_type": "sale_closed", "is_active": False,
            "nodes": [
                {"id": "t", "type": "trigger", "action": "sale_closed", "label": "Venta"},
                {"id": "p", "type": "action", "action": "send_admin_push", "label": "Push", "config": {"message": "Sintético"}},
            ],
        })
        self.assertEqual(workflow.status_code, 200, workflow.text)
        run = self.client.post(f"/api/admin/automations/test?workflow_id={workflow.json()['id']}", headers=self.auth)
        self.assertEqual(run.status_code, 200, run.text)
        self.assertIn("faltan claves VAPID", run.json()["executed"][0]["summary"])
        drive = self.client.get("/api/admin/drive-config", headers=self.auth)
        self.assertEqual(drive.status_code, 200)
        self.assertFalse(drive.json()["connected"])
        self.assertEqual(self.client.get("/api/admin/calendar/ics-link", headers=self.auth).status_code, 503)

    def test_webhook_verification_and_unconfigured_instagram_fail_closed(self):
        valid = self.client.get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=audit-whatsapp-token&hub.challenge=audit-challenge")
        self.assertEqual(valid.status_code, 200)
        self.assertEqual(valid.text, "audit-challenge")
        invalid = self.client.get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=x")
        self.assertEqual(invalid.status_code, 403)
        ig = self.client.post("/api/instagram/webhook", json={"object": "instagram", "entry": []})
        self.assertEqual(ig.status_code, 503)


if __name__ == "__main__":
    unittest.main()
