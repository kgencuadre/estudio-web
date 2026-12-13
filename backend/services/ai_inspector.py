from datetime import datetime, timedelta, timezone
import json
import httpx
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import AIConfig, AIUsageLog


DEFAULT_MODELS = {
    "gemini": ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"],
    "deepseek": ["deepseek-chat", "deepseek-reasoner"],
    "claude": ["claude-sonnet-4-20250514", "claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"],
    "openai": ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
    "openrouter": ["openrouter/free"],
}


def _usage_windows(db: Session, provider: str) -> dict:
    now = datetime.now(timezone.utc)
    t_5h = now - timedelta(hours=5)
    t_24h = now - timedelta(hours=24)
    t_7d = now - timedelta(days=7)

    rows = (
        db.query(AIUsageLog)
        .filter(AIUsageLog.provider == provider, AIUsageLog.created_at >= t_7d)
        .all()
    )

    def _stats(since: datetime) -> dict:
        subset = [r for r in rows if (r.created_at.replace(tzinfo=timezone.utc) if r.created_at.tzinfo is None else r.created_at) >= since]
        ok = [r for r in subset if r.success]
        return {
            "requests": len(ok),
            "errors": len(subset) - len(ok),
            "tokens": sum(r.tokens_approx or 0 for r in ok),
        }

    return {
        "h5": _stats(t_5h),
        "h24": _stats(t_24h),
        "d7": _stats(t_7d),
    }


def _inspect_gemini(api_key: str) -> dict:
    if not api_key:
        return {"status": "no_key", "models": DEFAULT_MODELS["gemini"], "balance": None, "note": "Sin clave configurada"}
    try:
        r = httpx.get(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}",
            timeout=10.0,
        )
        if not r.is_success:
            return {"status": "error", "models": DEFAULT_MODELS["gemini"], "balance": None, "note": f"Error HTTP {r.status_code}"}
        data = r.json().get("models", [])
        models = [
            m["name"].removeprefix("models/")
            for m in data
            if "generateContent" in m.get("supportedGenerationMethods", [])
            and "gemini" in m.get("name", "").lower()
        ]
        return {
            "status": "available",
            "models": models[:25] or DEFAULT_MODELS["gemini"],
            "balance": None,
            "note": "Nivel gratuito: ~15 RPM / ~1,500 reqs cada 24 h",
            "daily_limit": 1500,
        }
    except Exception as exc:
        return {"status": "error", "models": DEFAULT_MODELS["gemini"], "balance": None, "note": str(exc)[:120]}


def _inspect_deepseek(api_key: str) -> dict:
    if not api_key:
        return {"status": "no_key", "models": DEFAULT_MODELS["deepseek"], "balance": None, "note": "Sin clave configurada"}
    headers = {"Authorization": f"Bearer {api_key}"}
    models = list(DEFAULT_MODELS["deepseek"])
    balance_info = None
    status = "available"
    note = "Conectado"
    try:
        mr = httpx.get("https://api.deepseek.com/models", headers=headers, timeout=10.0)
        if mr.is_success:
            fetched = [m["id"] for m in mr.json().get("data", []) if m.get("id")]
            if fetched:
                models = fetched
        else:
            status = "error"
            note = f"Error HTTP {mr.status_code}"

        br = httpx.get("https://api.deepseek.com/user/balance", headers=headers, timeout=10.0)
        if br.is_success:
            bdata = br.json()
            infos = bdata.get("balance_infos", [])
            if infos:
                first = infos[0]
                balance_info = {
                    "available": bool(bdata.get("is_available", True)),
                    "total": first.get("total_balance", "0"),
                    "currency": first.get("currency", "USD"),
                }
                if not balance_info["available"]:
                    status = "exhausted"
                    note = "Sin saldo disponible"
                else:
                    note = f"Saldo real: {balance_info['total']} {balance_info['currency']}"
    except Exception as exc:
        status = "error"
        note = str(exc)[:120]
    return {"status": status, "models": models, "balance": balance_info, "note": note}


def _inspect_claude(api_key: str, ai_cfg: AIConfig, db: Session) -> dict:
    if not api_key:
        return {"status": "no_key", "models": DEFAULT_MODELS["claude"], "balance": None, "note": "Sin clave configurada"}
    headers = {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
    models = list(DEFAULT_MODELS["claude"])
    try:
        r = httpx.get("https://api.anthropic.com/v1/models", headers=headers, timeout=10.0)
        if r.is_success:
            fetched = [m["id"] for m in r.json().get("data", []) if m.get("id")]
            if fetched:
                models = fetched[:20]
    except Exception:
        pass

    # Tiny 1-token check on /v1/messages to verify real credit balance & live rate-limit quota headers
    test_model = ai_cfg.claude_model or models[0]
    status = "available"
    note = "Disponible"
    rate_info = {}
    try:
        cached = json.loads(ai_cfg.claude_ratelimit_json or "{}")
    except Exception:
        cached = {}

    try:
        mr = httpx.post(
            "https://api.anthropic.com/v1/messages",
            headers={**headers, "content-type": "application/json"},
            json={"model": test_model, "max_tokens": 1, "messages": [{"role": "user", "content": "ok"}]},
            timeout=12.0,
        )
        if mr.is_success:
            rate_info = {
                "requests_remaining": mr.headers.get("anthropic-ratelimit-requests-remaining", ""),
                "requests_limit": mr.headers.get("anthropic-ratelimit-requests-limit", ""),
                "tokens_remaining": mr.headers.get("anthropic-ratelimit-tokens-remaining", ""),
                "tokens_limit": mr.headers.get("anthropic-ratelimit-tokens-limit", ""),
                "reset": mr.headers.get("anthropic-ratelimit-requests-reset", ""),
            }
            ai_cfg.claude_ratelimit_json = json.dumps(rate_info)
            db.commit()
            req_rem = rate_info.get("requests_remaining")
            req_lim = rate_info.get("requests_limit")
            tok_rem = rate_info.get("tokens_remaining")
            tok_lim = rate_info.get("tokens_limit")
            if req_rem and req_lim:
                note = f"Cuota: {req_rem}/{req_lim} reqs · {tok_rem}/{tok_lim} tok"
        else:
            err_msg = mr.text
            try:
                err_msg = mr.json().get("error", {}).get("message", err_msg)
            except Exception:
                pass
            if "credit balance" in err_msg.lower() or mr.status_code in (402, 429):
                status = "exhausted"
                note = f"Sin saldo/cuota: {err_msg[:90]}"
            else:
                status = "error"
                note = f"HTTP {mr.status_code}: {err_msg[:90]}"
    except Exception as exc:
        rate_info = cached
        status = "error"
        note = str(exc)[:120]

    return {
        "status": status,
        "models": models,
        "balance": None,
        "ratelimit": rate_info or cached,
        "note": note,
    }


def _inspect_openai(api_key: str) -> dict:
    if not api_key:
        return {"status": "no_key", "models": DEFAULT_MODELS["openai"], "balance": None, "note": "Sin clave configurada"}
    try:
        r = httpx.get(
            "https://api.openai.com/v1/models",
            headers={"Authorization": f"Bearer {api_key}"},
            timeout=10.0,
        )
        if not r.is_success:
            return {"status": "error", "models": DEFAULT_MODELS["openai"], "balance": None, "note": f"Error HTTP {r.status_code}"}
        models = [
            m["id"]
            for m in r.json().get("data", [])
            if any(prefix in m.get("id", "") for prefix in ("gpt-4", "gpt-5", "o3", "o4"))
        ]
        return {
            "status": "available",
            "models": sorted(set(models))[:25] or DEFAULT_MODELS["openai"],
            "balance": None,
            "note": "Conectado (OpenAI no expone saldo por API key estándar)",
        }
    except Exception as exc:
        return {"status": "error", "models": DEFAULT_MODELS["openai"], "balance": None, "note": str(exc)[:120]}


def _inspect_openrouter(api_key: str) -> dict:
    if not api_key:
        return {"status": "no_key", "models": DEFAULT_MODELS["openrouter"], "balance": None, "note": "Sin clave configurada"}
    headers = {"Authorization": f"Bearer {api_key}"}
    models = list(DEFAULT_MODELS["openrouter"])
    status = "available"
    note = "Conectado"
    try:
        kr = httpx.get("https://openrouter.ai/api/v1/auth/key", headers=headers, timeout=10.0)
        if not kr.is_success:
            return {"status": "error", "models": models, "balance": None, "note": f"Error HTTP {kr.status_code}"}
        kdata = kr.json().get("data", {})
        limit = kdata.get("limit")
        usage = kdata.get("usage")
        if limit is not None and usage is not None:
            remaining = max(0.0, float(limit) - float(usage))
            note = f"Crédito restante: ${remaining:.2f} USD"
            if remaining <= 0 and not kdata.get("is_free_tier", False):
                status = "exhausted"
        elif kdata.get("is_free_tier"):
            note = "Conectado (Free tier / openrouter/free)"

        mr = httpx.get("https://openrouter.ai/api/v1/models", headers=headers, timeout=10.0)
        if mr.is_success:
            fetched = [m["id"] for m in mr.json().get("data", []) if m.get("id")]
            free_first = [m for m in fetched if ":free" in m or m == "openrouter/free"]
            others = [m for m in fetched if m not in free_first]
            combined = ["openrouter/free"] + [m for m in (free_first + others) if m != "openrouter/free"]
            models = combined[:30]
    except Exception as exc:
        status = "error"
        note = str(exc)[:120]
    return {"status": status, "models": models, "balance": None, "note": note}


def inspect_all_providers(db: Session, ai_cfg: AIConfig) -> dict:
    keys = {
        "gemini": (ai_cfg.gemini_api_key or settings.GEMINI_API_KEY or "").strip(),
        "deepseek": (ai_cfg.deepseek_api_key or "").strip(),
        "claude": (ai_cfg.claude_api_key or "").strip(),
        "openai": (ai_cfg.openai_api_key or "").strip(),
        "openrouter": (ai_cfg.openrouter_api_key or "").strip(),
    }
    inspectors = {
        "gemini": _inspect_gemini,
        "deepseek": _inspect_deepseek,
        "claude": _inspect_claude,
        "openai": _inspect_openai,
        "openrouter": _inspect_openrouter,
    }
    result = {}
    for prov, fn in inspectors.items():
        info = _inspect_claude(keys[prov], ai_cfg, db) if prov == "claude" else fn(keys[prov])
        info["usage"] = _usage_windows(db, prov)
        result[prov] = info
    ai_cfg.provider_status_json = json.dumps(result, ensure_ascii=False)
    db.commit()
    return result


def get_cached_status_with_live_usage(db: Session, ai_cfg: AIConfig) -> dict:
    """Return persisted provider status/models/balance merged with live 5h/24h/7d usage."""
    try:
        cached = json.loads(ai_cfg.provider_status_json or "{}")
        if not isinstance(cached, dict):
            cached = {}
    except Exception:
        cached = {}

    keys = {
        "gemini": (ai_cfg.gemini_api_key or settings.GEMINI_API_KEY or "").strip(),
        "deepseek": (ai_cfg.deepseek_api_key or "").strip(),
        "claude": (ai_cfg.claude_api_key or "").strip(),
        "openai": (ai_cfg.openai_api_key or "").strip(),
        "openrouter": (ai_cfg.openrouter_api_key or "").strip(),
    }
    out = {}
    for prov in ("gemini", "deepseek", "claude", "openai", "openrouter"):
        entry = dict(cached.get(prov) or {})
        if not entry:
            entry = {
                "status": "available" if keys[prov] else "no_key",
                "models": DEFAULT_MODELS[prov],
                "balance": None,
                "note": "Listo (presiona Analizar para ver saldo/cuota en vivo)" if keys[prov] else "Sin clave configurada",
            }
            if prov == "gemini" and keys[prov]:
                entry["daily_limit"] = 1500
        entry["usage"] = _usage_windows(db, prov)
        out[prov] = entry
    return out
