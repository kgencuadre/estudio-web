"""Pruebas de P107l: contratos y acuerdos con firma digital."""


def _setup_client_and_package(client, auth):
    pkg = client.post("/api/admin/packages", headers=auth, json={
        "name": "Boda Esencial",
        "description": "Cobertura completa",
        "price": 350000,
        "deliverables": "300 fotos editadas y galería digital",
    }).json()
    cli = client.post("/api/admin/clients", headers=auth, json={
        "name": "Camila Rojas",
        "phone": "+56912345678",
        "email": "camila@ejemplo.cl",
        "package_id": pkg["id"],
        "package_name": pkg["name"],
        "total_amount": 350000,
        "session_date": "2027-02-14",
    }).json()
    return pkg, cli


def test_plantillas_y_contrato_firmado_bloqueado_y_descargable(client, auth):
    pkg, cli = _setup_client_and_package(client, auth)

    # 1. Crear plantilla por servicio
    tpl_resp = client.post("/api/admin/contract-templates", headers=auth, json={
        "name": "Acuerdo Boda",
        "package_id": pkg["id"],
        "body": (
            "Entre {negocio} y {cliente}, por el servicio {servicio} "
            "el día {fecha}, por un total de {monto}. Incluye: {entregables}."
        ),
    })
    assert tpl_resp.status_code == 201, tpl_resp.text
    tpl = tpl_resp.json()
    assert tpl["name"] == "Acuerdo Boda"

    listed = client.get("/api/admin/contract-templates", headers=auth)
    assert listed.status_code == 200
    assert any(row["id"] == tpl["id"] for row in listed.json())

    # 2. Actualizar plantilla
    upd_tpl = client.patch(f"/api/admin/contract-templates/{tpl['id']}", headers=auth, json={
        "name": "Acuerdo Boda VIP",
    })
    assert upd_tpl.status_code == 200
    assert upd_tpl.json()["name"] == "Acuerdo Boda VIP"

    # 3. Crear contrato para el cliente desde la plantilla
    create_resp = client.post("/api/admin/contracts", headers=auth, json={
        "template_id": tpl["id"],
        "client_id": cli["id"],
        "package_id": pkg["id"],
    })
    assert create_resp.status_code == 201, create_resp.text
    contract = create_resp.json()
    token = contract["token"]
    assert len(token) >= 20
    assert contract["status"] == "enviado"
    assert "Camila Rojas" in contract["rendered_body"]
    assert "Boda Esencial" in contract["rendered_body"]
    assert "2027-02-14" in contract["rendered_body"]
    assert "300 fotos editadas" in contract["rendered_body"]

    # 4. Antes de firmar se puede editar y el PDF público aún devuelve 409
    assert client.get(f"/api/contracts/{token}/pdf").status_code == 409
    edit_before = client.patch(f"/api/admin/contracts/{contract['id']}", headers=auth, json={
        "title": "Acuerdo Boda Camila Rojas",
    })
    assert edit_before.status_code == 200
    assert edit_before.json()["title"] == "Acuerdo Boda Camila Rojas"

    # 5. Abrir enlace público y validar rechazo de firma vacía
    pub = client.get(f"/api/contracts/{token}")
    assert pub.status_code == 200
    assert pub.json()["client_name"] == "Camila Rojas"
    assert pub.json()["status"] == "enviado"

    bad_sign = client.post(f"/api/contracts/{token}/sign", json={
        "signer_name": "",
        "signature_data": "",
    })
    assert bad_sign.status_code == 422

    # 6. Firmar el acuerdo
    sig_svg = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    sign_resp = client.post(f"/api/contracts/{token}/sign", json={
        "signer_name": "Camila Rojas Pérez",
        "signature_data": sig_svg,
    })
    assert sign_resp.status_code == 200, sign_resp.text
    signed = sign_resp.json()
    assert signed["status"] == "firmado"
    assert signed["signer_name"] == "Camila Rojas Pérez"
    assert signed["signed_at"]
    assert signed["content_hash"]

    # 7. Un acuerdo firmado queda bloqueado contra edición y contra re-firma
    blocked_edit = client.patch(f"/api/admin/contracts/{contract['id']}", headers=auth, json={
        "title": "Intento de cambio",
        "rendered_body": "Texto alterado",
    })
    assert blocked_edit.status_code == 409

    blocked_resign = client.post(f"/api/contracts/{token}/sign", json={
        "signer_name": "Otro Nombre",
        "signature_data": sig_svg,
    })
    assert blocked_resign.status_code == 409

    # 8. Comprobante PDF descargable e íntegro tanto en ruta pública como en admin
    pdf_pub = client.get(f"/api/contracts/{token}/pdf")
    assert pdf_pub.status_code == 200
    assert pdf_pub.headers["content-type"].startswith("application/pdf")
    assert pdf_pub.content.startswith(b"%PDF-1.4")
    assert b"Camila Rojas" in pdf_pub.content

    pdf_admin = client.get(f"/api/admin/contracts/{contract['id']}/pdf", headers=auth)
    assert pdf_admin.status_code == 200
    assert pdf_admin.content == pdf_pub.content

    # 9. Listar contratos por cliente y borrar plantilla
    by_cli = client.get(f"/api/admin/contracts?client_id={cli['id']}", headers=auth)
    assert by_cli.status_code == 200
    assert len(by_cli.json()) == 1
    assert client.delete(f"/api/admin/contract-templates/{tpl['id']}", headers=auth).status_code == 200


def test_contrato_token_inexistente_404(client):
    assert client.get("/api/contracts/token-inventado-que-no-existe").status_code == 404
    assert client.post("/api/contracts/token-inventado-que-no-existe/sign", json={
        "signer_name": "Nadie",
        "signature_data": "data:image/png;base64,abc",
    }).status_code == 404
    assert client.get("/api/contracts/token-inventado-que-no-existe/pdf").status_code == 404
