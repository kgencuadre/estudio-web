"""P098: banco de conversaciones por rubro con informe de aciertos y 0 precios inventados."""
from backend.database import SessionLocal
from tests.conversaciones.evaluar import evaluate_all, format_report


def test_banco_conversaciones_por_rubro(client, monkeypatch):
    monkeypatch.setattr("backend.services.agent._generate_with_failover", lambda *a, **kw: "")
    with SessionLocal() as db:
        res = evaluate_all(db)
        report = format_report(res)
        assert res["total"] >= 15
        assert len(res["invented_prices"]) == 0, f"Precios inventados: {res['invented_prices']}"
        assert res["hits"] == res["total"], f"{report} | Fallos: {res['failures']}"
