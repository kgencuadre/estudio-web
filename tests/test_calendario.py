"""Agenda: calendarios suscritos, exportación e importación ICS."""
import socket

import httpx
import pytest

from backend.config import settings

FEED = "https://calendario.ejemplo.test/a.ics"


def ics(*events):
    body = "".join(f"BEGIN:VEVENT\r\n{event}\r\nEND:VEVENT\r\n" for event in events)
    return f"BEGIN:VCALENDAR\r\n{body}END:VCALENDAR\r\n"


def event(uid="u1", start="20270110T150000", end="20270110T160000", title="Sesión\\, familiar"):
    return f"UID:{uid}\r\nDTSTART:{start}\r\nDTEND:{end}\r\nSUMMARY:{title}"


@pytest.fixture
def remote(monkeypatch):
    """Servidor de calendario simulado: se cambia `remote['response']` en cada prueba."""
    state = {"response": httpx.Response(200, text=ics(event()), headers={"content-type": "text/calendar"}),
             "address": "93.184.216.34"}
    real_client = httpx.Client
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **k: [(2, 1, 6, "", (state["address"], 443))])
    monkeypatch.setattr(httpx, "Client", lambda **kw: real_client(
        transport=httpx.MockTransport(lambda request: state["response"]), **kw))
    return state


def appointments(client, auth):
    return client.get("/api/admin/appointments", headers=auth).json()


def test_subscribed_calendar_adds_updates_and_removes(client, auth, remote):
    added = client.post("/api/admin/calendar/feeds", headers=auth, json={"url": FEED, "title": "Mi agenda"})
    assert added.status_code == 200, added.text
    assert added.json()["imported"] == 1
    assert appointments(client, auth)[0]["title"] == "Sesión, familiar"
    feed_id = added.json()["id"]

    remote["response"] = httpx.Response(200, text=ics(event(title="Cambiada")))
    assert client.post(f"/api/admin/calendar/feeds/{feed_id}/sync", headers=auth).status_code == 200
    assert [a["title"] for a in appointments(client, auth)] == ["Cambiada"]

    remote["response"] = httpx.Response(200, text=ics())
    client.post(f"/api/admin/calendar/feeds/{feed_id}/sync", headers=auth)
    assert appointments(client, auth) == []

    assert client.delete(f"/api/admin/calendar/feeds/{feed_id}", headers=auth).json() == {"deleted": True}
    assert client.get("/api/admin/calendar/feeds", headers=auth).json() == []


@pytest.mark.parametrize("response", [
    httpx.Response(500),
    httpx.Response(200, text="<html>no</html>"),
    httpx.Response(200, text=ics("SUMMARY:sin fecha")),
    httpx.Response(302, headers={"location": FEED}),
])
def test_broken_calendar_is_reported_and_remembered(client, auth, remote, response):
    remote["response"] = response
    result = client.post("/api/admin/calendar/feeds", headers=auth, json={"url": FEED})
    assert result.status_code == 502
    assert client.get("/api/admin/calendar/feeds", headers=auth).json()[0]["last_error"]


def test_internal_addresses_stay_blocked(client, auth, remote):
    remote["address"] = "192.168.1.10"
    result = client.post("/api/admin/calendar/feeds", headers=auth, json={"url": FEED})
    assert result.status_code == 400
    assert client.post("/api/admin/calendar/feeds", headers=auth,
                       json={"url": "http://calendario.ejemplo.test/a.ics"}).status_code == 400


def test_unknown_feed_is_not_found(client, auth):
    assert client.post("/api/admin/calendar/feeds/99/sync", headers=auth).status_code == 404
    assert client.delete("/api/admin/calendar/feeds/99", headers=auth).status_code == 404


def upload(client, auth, content):
    return client.post("/api/admin/calendar/import", headers=auth, files={"file": ("a.ics", content, "text/calendar")})


def test_import_reads_utc_timezones_and_whole_days(client, auth, monkeypatch):
    monkeypatch.setattr(settings, "CALENDAR_TIMEZONE", "America/Santiago")
    content = ics(
        "UID:z\r\nDTSTART:20270111T180000Z\r\nDTEND:20270111T190000Z\r\nSUMMARY:En UTC",
        "UID:tz\r\nDTSTART;TZID=Europe/Madrid:20270112T160000\r\nSUMMARY:Madrid",
        "UID:dia\r\nDTSTART:20270113\r\nSUMMARY:Todo el día",
        "UID:mala\r\nDTSTART:no-es-fecha",
    )

    assert upload(client, auth, content).json() == {"imported": 3}
    assert upload(client, auth, content).json() == {"imported": 3}  # repetir no duplica
    by_title = {a["title"]: a for a in appointments(client, auth)}
    assert len(by_title) == 3
    assert by_title["En UTC"]["time"] == "15:00"
    assert by_title["Todo el día"]["duration_minutes"] == 1440


def test_import_refuses_unreadable_or_huge_files(client, auth):
    assert upload(client, auth, b"\xff\xfe\x00").status_code == 400
    assert upload(client, auth, b"x" * (5 * 1024 * 1024 + 1)).status_code == 413


def test_export_needs_the_private_link(client, auth, monkeypatch):
    assert client.get("/api/admin/calendar/ics-link", headers=auth).status_code == 503
    monkeypatch.setattr(settings, "CALENDAR_ICS_TOKEN", "enlace-privado")
    upload(client, auth, ics(event(title="Boda; civil")))

    url = client.get("/api/admin/calendar/ics-link", headers=auth).json()["url"]
    exported = client.get(url)

    assert exported.status_code == 200
    assert r"SUMMARY:Boda\; civil" in exported.text
    assert "DTEND;TZID=" in exported.text
    assert client.get("/calendar.ics/otro").status_code == 404


def test_reimportar_la_agenda_propia_actualiza_la_cita_sin_duplicarla(client, auth, monkeypatch):
    monkeypatch.setattr(settings, "CALENDAR_ICS_TOKEN", "llave-de-prueba")
    ana = client.post("/api/admin/clients", json={"name": "Ana"}, headers=auth).json()
    created = client.post("/api/admin/appointments", headers=auth, json={
        "title": "Sesión Ana", "client_id": ana["id"], "date": "2027-05-10", "time": "10:00",
        "location": "Estudio", "notes": "traer vestido", "status": "pendiente",
    })
    assert created.status_code == 200, created.text
    exported = client.get("/calendar.ics/llave-de-prueba").text

    moved = exported.replace("T100000", "T150000").replace("T110000", "T160000")
    response = client.post("/api/admin/calendar/import", headers=auth,
                           files={"file": ("agenda.ics", moved.encode(), "text/calendar")})

    assert response.json() == {"imported": 1}, response.text
    [saved] = appointments(client, auth)
    assert saved == {**created.json(), "time": "15:00"}
