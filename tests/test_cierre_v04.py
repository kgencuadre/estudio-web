"""Fallos que encontró la revisión de cierre de la versión 0.4."""
import asyncio

from backend import main
from backend.database import SessionLocal
from backend.models import Booking, Client, Conversation, Order, SiteSettings
from backend.routers import orders
from backend.services import agent_tools, sales_playbook, setup
from test_modulos import _usar
from test_pedidos import _cotizar, _pasar, _preparar, _saldo


def test_la_ficha_recibe_cuanto_suman_los_pedidos(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)
    pedido = _cotizar(client, auth, cliente_id, producto_id).json()["id"]
    _pasar(client, auth, pedido, "pedido")

    [fila] = client.get("/api/admin/clients", headers=auth).json()
    assert fila["orders_total"] == 20000


def test_dos_cambios_a_la_vez_no_se_pisan(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)
    uno = _cotizar(client, auth, cliente_id, producto_id, 1).json()["id"]
    dos = _cotizar(client, auth, cliente_id, producto_id, 2).json()["id"]
    with SessionLocal() as atrasada:
        # Lee antes de que la otra petición confirme: su copia queda vieja.
        vieja = atrasada.get(Order, dos)
        assert vieja.client.total_amount == 0
        _pasar(client, auth, uno, "pedido")
        orders.change_status(dos, orders.StatusChange(status="pedido"), atrasada)
    assert _saldo(client, auth, cliente_id)[0] == 30000


def test_un_pedido_no_se_cobra_dos_veces_desde_una_pantalla_vieja(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)
    pedido = _cotizar(client, auth, cliente_id, producto_id, 1).json()["id"]
    with SessionLocal() as atrasada:
        vieja = atrasada.get(Order, pedido)
        assert vieja.status == "cotizacion"
        _pasar(client, auth, pedido, "pedido")
        try:
            orders.change_status(pedido, orders.StatusChange(status="pedido"), atrasada)
        except Exception as error:
            assert getattr(error, "status_code", None) == 409
    assert _saldo(client, auth, cliente_id)[0] == 10000


def test_un_pago_exacto_con_decimales_se_acepta(client, auth, tmp_path, monkeypatch):
    cliente_id, _ = _preparar(client, auth, tmp_path, monkeypatch)
    producto = client.post("/api/admin/packages", headers=auth, json={"name": "Chicle", "price": 0.7, "kind": "producto"}).json()
    pedido = _cotizar(client, auth, cliente_id, producto["id"], 3).json()
    assert pedido["total"] == 2.1
    _pasar(client, auth, pedido["id"], "pedido")

    abono = client.post(f"/api/admin/clients/{cliente_id}/payments", headers=auth,
                        json={"amount": 2.1, "paid_on": "2026-10-01", "method": "efectivo"})
    assert abono.status_code == 200, abono.text


def test_con_la_agenda_apagada_el_chat_no_anota_citas(client, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, agenda=False)
    with SessionLocal() as db:
        conversacion = Conversation(channel="web", session_key="x")
        db.add(conversacion)
        db.commit()
        assert agent_tools.build_tools(db, conversacion) == []
    for stage in ("CALIFICACION", "CIERRE"):
        pista = sales_playbook.build_sellbird_guidance(stage)
        assert "consultar_agenda" not in pista and "registra si" not in pista


def test_el_enlace_del_calendario_se_apaga_con_la_agenda(client, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, agenda=False)
    respuesta = client.get("/calendar.ics/cualquiera")
    assert respuesta.json() == {"detail": "Este módulo está apagado."}


def test_las_tareas_de_fondo_respetan_los_modulos(client, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, agenda=False, galerias=False)
    hechas = []

    async def avisar(db):
        hechas.append("avisar")

    monkeypatch.setattr(main, "notify_expiring_galleries", avisar)
    monkeypatch.setattr(main, "cleanup_expired_galleries", lambda db: hechas.append("borrar"))
    monkeypatch.setattr(main.calendar_sync, "sync_all_ics_feeds", lambda db: hechas.append("ics"))
    with SessionLocal() as db:
        asyncio.run(main._background_tasks(db))
    assert hechas == []


def test_no_se_guarda_un_rubro_que_no_existe(client, auth):
    respuesta = client.put("/api/admin/site-settings", headers=auth, json={"rubro": "salones"})
    assert respuesta.status_code == 422
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1)
        assert cfg is None or cfg.rubro != "salones"


def test_con_reservas_recibidas_el_asistente_no_se_ofrece_solo(client):
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1)
        if cfg:
            cfg.rubro = ""
        db.query(Client).delete()
        db.add(Booking(name="Persona Inventada", phone="+56900000000", preferred_date="2027-01-10"))
        db.commit()
        assert setup.pending(db) is False
