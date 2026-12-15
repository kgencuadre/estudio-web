from backend.database import SessionLocal
from backend.models import Appointment, BoardCard, Client, Conversation, Gallery, Order, Package
from backend.routers import orders as orders_router


def test_confirmar_cita_crea_tarjeta_sin_duplicarla(client, auth):
    with SessionLocal() as db:
        cli = Client(name="Sofía Vargas", phone="593991112233", email="sofia@example.test", total_amount=300, amount_paid=100)
        db.add(cli)
        db.flush()
        conv = Conversation(session_key="wa-sofia", client_id=cli.id, channel="whatsapp", contact_name="Sofía Vargas")
        db.add(conv)
        gal = Gallery(client_id=cli.id, slug="sofia-vargas", title="Galería Sofía", access_pin="1234")
        db.add(gal)
        db.commit()
        cid, conv_id, gal_id = cli.id, conv.id, gal.id

    res = client.post(
        "/api/admin/appointments",
        headers=auth,
        json={
            "title": "Sesión Sofía",
            "client_id": cid,
            "client_name": "Sofía Vargas",
            "phone": "593991112233",
            "date": "2099-05-10",
            "time": "10:00",
            "status": "confirmada",
            "assigned_to": "Ana",
        },
    )
    assert res.status_code == 200
    appt_id = res.json()["id"]

    # Actualizar la misma cita no debe duplicar la tarjeta
    upd = client.patch(
        f"/api/admin/appointments/{appt_id}",
        headers=auth,
        json={"notes": "Traer vestido azul", "status": "confirmada"},
    )
    assert upd.status_code == 200

    with SessionLocal() as db:
        cards = db.query(BoardCard).filter_by(appointment_id=appt_id).all()
        assert len(cards) == 1

    board = client.get("/api/board", headers=auth).json()
    card = next(c for col in board["columns"] for c in col["cards"] if c["appointment_id"] == appt_id)
    assert card["client_id"] == cid
    assert card["conversation_id"] == conv_id
    assert card["gallery_id"] == gal_id
    assert card["balance"] == 200
    assert card["assigned_to"] == "Ana"
    assert card["due_date"] == "2099-05-10"
    assert card["deadline_status"] == "ok"


def test_confirmar_pedido_crea_tarjeta_sin_duplicarla(client, auth):
    with SessionLocal() as db:
        cli = Client(name="Mateo Ríos", phone="593992223344", email="mateo@example.test")
        pkg = Package(name="Álbum Premium", price=150, description="", deliverables="")
        db.add_all([cli, pkg])
        db.flush()
        order = Order(client_id=cli.id, items=[{"package_id": pkg.id, "name": pkg.name, "price": 150, "quantity": 1}], total=150, status="cotizacion")
        db.add(order)
        db.commit()
        oid = order.id

    with SessionLocal() as db:
        # Simular confirmación de pedido via PATCH /api/admin/orders/{id} (saltando módulo pedidos si estuviera apagado)
        order = db.get(Order, oid)
        orders_router.change_status(oid, orders_router.StatusChange(status="pedido"), db)

    with SessionLocal() as db:
        cards = db.query(BoardCard).filter_by(order_id=oid).all()
        assert len(cards) == 1
        assert "Mateo Ríos" in cards[0].title
