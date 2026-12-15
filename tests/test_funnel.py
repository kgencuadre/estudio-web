import json
import subprocess

from backend.services import funnel

HOST = "estudio.tail1234.ts.net"


def _fake_run(responses):
    def run(binary, args, timeout):
        key = " ".join(args)
        out, code = responses.get(key, ("{}", 0))
        return subprocess.CompletedProcess([binary, *args], code, out, "")
    return run


def _tailscale(monkeypatch, funnel_on, state="Running"):
    allow = {"AllowFunnel": {f"{HOST}:443": True}} if funnel_on else {}
    monkeypatch.setattr(funnel, "find_binary", lambda: "/bin/tailscale")
    monkeypatch.setattr(funnel, "_run", _fake_run({
        "status --json": (json.dumps({"BackendState": state}), 0),
        "funnel status --json": (json.dumps(allow), 0),
    }))


def test_status_without_tailscale(client, auth, monkeypatch):
    monkeypatch.setattr(funnel, "find_binary", lambda: None)
    data = client.get("/api/admin/funnel", headers=auth).json()
    assert data == {"installed": False, "running": False, "active": False, "url": None}


def test_status_active_returns_public_url(client, auth, monkeypatch):
    _tailscale(monkeypatch, funnel_on=True)
    data = client.get("/api/admin/funnel", headers=auth).json()
    assert data["active"] is True and data["url"] == f"https://{HOST}"


def test_status_logged_out_is_not_running(client, auth, monkeypatch):
    _tailscale(monkeypatch, funnel_on=False, state="NeedsLogin")
    data = client.get("/api/admin/funnel", headers=auth).json()
    assert data["installed"] and not data["running"] and not data["active"]


def test_enable_runs_bg_funnel_on_server_port(client, auth, monkeypatch):
    calls = []
    _tailscale(monkeypatch, funnel_on=True)
    base = funnel._run
    monkeypatch.setattr(funnel, "_run", lambda b, a, t: calls.append(a) or base(b, a, t))
    response = client.post("/api/admin/funnel/enable", headers=auth)
    assert response.status_code == 200 and response.json()["url"] == f"https://{HOST}"
    bg = [a for a in calls if a[:2] == ["funnel", "--bg"]]
    assert len(bg) == 1 and bg[0][2].isdigit()


def test_enable_without_login_gives_clear_error(client, auth, monkeypatch):
    _tailscale(monkeypatch, funnel_on=False, state="NeedsLogin")
    response = client.post("/api/admin/funnel/enable", headers=auth)
    assert response.status_code == 409 and "cuenta" in response.json()["detail"]


def test_enable_requires_admin(client):
    assert client.post("/api/admin/funnel/enable").status_code in (401, 403)


def test_disable_resets_funnel(client, auth, monkeypatch):
    _tailscale(monkeypatch, funnel_on=False)
    assert client.post("/api/admin/funnel/disable", headers=auth).json()["active"] is False
