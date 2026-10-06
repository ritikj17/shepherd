import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_endpoint(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "core-api"}


@pytest.mark.asyncio
async def test_browser_preflight_accepts_configured_origin_only(client):
    headers = {"Origin":"http://localhost:3000","Access-Control-Request-Method":"POST"}
    allowed = await client.options("/api/v1/incidents", headers=headers)
    assert allowed.status_code == 200 and allowed.headers["access-control-allow-origin"] == headers["Origin"]
    other = await client.options("/api/v1/incidents", headers={**headers,"Origin":"https://example.invalid"})
    assert "access-control-allow-origin" not in other.headers


@pytest.mark.asyncio
async def test_delivery_readiness_recovers_when_store_returns(client, test_settings, monkeypatch):
    import asyncio
    import sqlite3
    from unittest.mock import Mock
    from app import main

    app = client._transport.app
    app.state.partner_delivery = "starting"
    send = Mock(side_effect=[sqlite3.OperationalError("temporary"), None])
    monkeypatch.setattr(main, "deliver_next_referral", send)
    observations = []
    async def check_readiness(delay):
        response = await client.get("/ready")
        observations.append((delay, response.status_code, response.json()["partner_delivery"]))
        if len(observations) == 2:
            raise asyncio.CancelledError()
    monkeypatch.setattr(main.asyncio, "sleep", check_readiness)
    with pytest.raises(asyncio.CancelledError):
        await main.run_partner_worker(app, test_settings)
    assert observations == [(5, 503, "unavailable"), (1, 200, "ready")]
