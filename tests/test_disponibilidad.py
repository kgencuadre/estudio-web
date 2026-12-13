"""P023: la web solo ofrece horas libres y el servidor rechaza las que no lo están."""
from datetime import timedelta

from backend.validators import studio_today

DAY = (studio_today() + timedelta(days=10)).isoformat()


def set_hours(client, auth, **changes):
    body = {"booking_times": "10:00, 12:00", "booking_weekdays": "1,2,3,4,5,6,7", "booking_blocked_dates": "", **changes}
    response = client.put("/api/admin/site-settings", headers=auth, json=body)
    assert response.status_code == 200, response.text


def times_for(client, day):
    days = client.get("/api/availability").json()["days"]
    return next((item["times"] for item in days if item["date"] == day), [])


def book(client, **changes):
    return client.post("/api/bookings", json={"name": "Ana", "preferred_date": DAY, "preferred_time": "10:00", **changes})


def test_ofrece_las_horas_de_atencion(client, auth):
    set_hours(client, auth)

    assert times_for(client, DAY) == ["10:00", "12:00"]


def test_una_cita_o_bloqueo_personal_quita_la_hora(client, auth):
    set_hours(client, auth)
    block = {"title": "Trámite", "date": DAY, "time": "09:30", "duration_minutes": 60, "is_personal": True}
    assert client.post("/api/admin/appointments", headers=auth, json=block).status_code == 200

    assert times_for(client, DAY) == ["12:00"]
    assert book(client).status_code == 409
    assert book(client, preferred_time="12:00").json()["preferred_time"] == "12:00"


def test_un_dia_bloqueado_o_cerrado_no_se_ofrece_ni_se_acepta(client, auth):
    set_hours(client, auth, booking_blocked_dates=DAY)
    assert times_for(client, DAY) == []
    assert book(client).status_code == 409
    assert book(client, preferred_time="").status_code == 409

    weekday = studio_today() + timedelta(days=10)
    closed = ",".join(str(n) for n in range(1, 8) if n != weekday.isoweekday())
    set_hours(client, auth, booking_weekdays=closed)
    assert times_for(client, DAY) == []


def test_hora_sin_fecha_o_fuera_de_horario_se_rechaza(client, auth):
    set_hours(client, auth)

    assert book(client, preferred_date="").status_code == 422
    assert book(client, preferred_time="11:00").status_code == 409


def test_el_horario_mal_escrito_se_rechaza(client, auth):
    for changes in ({"booking_times": "tarde"}, {"booking_blocked_dates": "pronto"}, {"booking_weekdays": "9"}):
        assert client.put("/api/admin/site-settings", headers=auth, json=changes).status_code == 422


def test_la_disponibilidad_no_revela_datos_de_la_agenda(client, auth):
    set_hours(client, auth)

    assert set(client.get("/api/availability").json()["days"][0]) == {"date", "times"}
