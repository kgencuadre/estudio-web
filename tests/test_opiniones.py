"""Opiniones de la portada: se guardan desde el panel y salen en la web pública."""


def test_sin_opiniones_la_web_publica_entrega_una_lista_vacia(client):
    content = client.get("/api/studio").json()["content"]

    assert content["testimonials"] == []
    assert content["testimonials_title"] == "Lo que dicen nuestros clientes"


def test_las_opiniones_guardadas_salen_en_la_web_publica(client, auth):
    saved = client.put("/api/admin/site-settings", headers=auth, json={
        "testimonials_title": "Opiniones",
        "testimonials": [{"author": "  Ana  ", "text": " Muy buena atención. "}],
    })

    assert saved.status_code == 200, saved.text
    content = client.get("/api/studio").json()["content"]
    assert content["testimonials_title"] == "Opiniones"
    assert content["testimonials"] == [{"author": "Ana", "text": "Muy buena atención."}]


def test_una_opinion_vacia_o_demasiado_larga_se_rechaza(client, auth):
    for bad in ({"author": "", "text": "Bien"}, {"author": "Ana", "text": "x" * 601}):
        response = client.put("/api/admin/site-settings", headers=auth, json={"testimonials": [bad]})

        assert response.status_code == 422, bad


def test_el_boton_de_fabrica_pasa_a_decir_reservar_y_respeta_el_del_dueno(client):
    from sqlalchemy import insert, select

    from backend import migrations, models
    from backend.database import engine

    column = models.SiteSettings.__table__.c.hero_contact_cta
    for written, expected in (("Consultar una sesión", "Reservar una sesión"), ("Escríbeme", "Escríbeme")):
        with engine.begin() as conn:
            conn.execute(models.SiteSettings.__table__.delete())
            conn.execute(insert(models.SiteSettings).values(id=1, hero_contact_cta=written))
            migrations._testimonial_columns(conn)

            assert conn.execute(select(column)).scalar_one() == expected
