import os
import json
import time
from uuid import uuid4

import pytest

from app.auth.dependencies import get_current_user
from app.auth.models import AuthenticatedUser
from app.partners.store import PostgresReferralStore, ReferralStore, deliver_due, get_store, sign
from app.core.config import get_settings

BASE = "/api/v1/integrations/helpline/referrals"
CASES = "/api/v1/partner/cases"


@pytest.mark.asyncio
async def test_referral_consent_scope_retries_and_isolation(client, user_1_headers, user_2_headers, test_settings):
    app = client._transport.app
    dsn = os.getenv("SHEPHERD_TEST_DSN")
    store = PostgresReferralStore(dsn, "helpline-demo", "Test helpline") if dsn else ReferralStore(":memory:", "helpline-demo", "Test helpline")
    app.dependency_overrides[get_store] = lambda: store
    test_settings.partner_webhook_secret = uuid4().hex
    test_settings.helpline_mock_delay_seconds = 0
    incident = (await client.post("/api/v1/incidents", headers=user_1_headers, json={
        "title":"Synthetic case","description":"Private text","category":"other","occurred_at":"2026-01-01T00:00:00Z"})).json()
    data = {"incident_id":incident["id"], "organization_id":"helpline-demo", "consent_confirmed":True,"fields":["category"]}
    headers = dict(user_1_headers, **{"Idempotency-Key": uuid4().hex})
    assert (await client.post(BASE,headers=headers,json=dict(data,consent_confirmed=False))).status_code == 422
    assert (await client.post(BASE,headers=user_1_headers,json=data)).status_code == 422
    assert (await client.post(BASE,headers=headers,json=dict(data,fields=["summary"],summary="x"))).status_code == 422
    assert (await client.post(BASE,headers={**headers,**user_2_headers},json=data)).status_code == 404
    first = await client.post(BASE,headers=headers,json=data)
    assert first.status_code == 201
    case = first.json()["id"]
    assert (await client.post(BASE,headers=headers,json=data)).json()["id"] == case
    assert (await client.post(BASE,headers=headers,json=dict(data,fields=["timestamp"]))).status_code == 409
    assert (await client.get(CASES, headers=user_1_headers)).status_code == 403
    assert (await client.get(BASE,headers=user_2_headers)).json() == []
    assert (await client.post(f"{BASE}/{case}/revoke",headers=user_2_headers)).status_code == 404

    def actor(org,role):
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=uuid4(),partner_org=org,partner_role=role)
    actor("other","admin")
    assert (await client.get(CASES)).json() == []
    assert (await client.get(f"{CASES}/{case}")).status_code == 404
    actor("helpline-demo","viewer")
    assert (await client.post(f"{CASES}/{case}/close")).status_code == 403
    assert (await client.get(f"{CASES}/{case}")).json()["shared_fields"] == {"category":"other"}
    actor("helpline-demo","case_worker")
    assert (await client.post(f"{CASES}/{case}/close")).status_code == 409
    with store.transaction() as db:
        db.execute("update partner_organizations set active=false where id=?", ("helpline-demo",))
    deliver_due(store, test_settings)
    assert (await client.get(CASES)).json() == []
    assert (await client.get(f"{CASES}/{case}")).status_code == 404
    with store.transaction() as db:
        assert db.execute("select status from partner_referrals where id=?", (case,)).fetchone()["status"] == "sent"
        db.execute("update partner_organizations set active=true where id=?", ("helpline-demo",))
    deliver_due(store,test_settings)
    assert (await client.get(CASES)).json()[0]["status"] == "acknowledged"
    assert (await client.post(f"{CASES}/{case}/notes",json={"note":"Received."})).json()["status"] == "in_review"

    body=json.dumps({"event_id":str(uuid4()),"referral_id":case,"status":"closed"}).encode()
    async def callback(timestamp, signature):
        return await client.post("/api/v1/integrations/helpline/webhooks/status",content=body,
            headers={"Content-Type":"application/json","X-Timestamp":str(timestamp),"X-Signature":signature})
    now=int(time.time())
    assert (await callback(now,"invalid")).status_code==401
    assert (await callback(now-301,sign(test_settings.partner_webhook_secret,now-301,body))).status_code==401
    signature=sign(test_settings.partner_webhook_secret,now,body)
    assert (await callback(now,signature)).status_code==200
    assert (await callback(now,signature)).status_code==409
    events=(await client.get(f"{CASES}/{case}/audit")).json()
    assert all(e["actor_id"] for e in events)
    assert {"view","audit","list","acknowledged","note","closed"} <= {e["event_type"] for e in events}
    del app.dependency_overrides[get_current_user]
    assert (await client.post(f"{BASE}/{case}/revoke",headers=user_1_headers)).json()["status"]=="revoked"
    actor("helpline-demo","admin")
    assert (await client.get(f"{CASES}/{case}")).status_code == 404
    assert (await client.get(CASES)).json()==[]


def test_outbound_retry_keeps_payload_scoped_and_idempotent(test_settings, monkeypatch):
    import httpx
    from app.partners import store as module

    store = ReferralStore(":memory:", "helpline-demo", "Demo")
    case = str(uuid4())
    test_settings.helpline_provider = "webhook"
    test_settings.helpline_webhook_url = "https://example.invalid/referrals"
    test_settings.helpline_api_key = uuid4().hex
    test_settings.helpline_hmac_secret = uuid4().hex
    with store.transaction() as db:
        db.execute("insert into consent_records(id,user_id,purpose,scope,granted_at) values(?,?,?,?,?)",
                   ("c", "owner", "helpline_referral", '["category"]', 0))
        db.execute("""insert into partner_referrals
            (id,reference_code,user_id,incident_id,organization_id,consent_id,status,shared_fields,
            created_at,updated_at,request_key,fingerprint,delivery,due_at) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (case,"SH-TEST","owner",str(uuid4()),"helpline-demo","c","sent",'{"category":"other"}',0,0,"key","hash","queued",0))
    calls = []
    def receiver(url, *, content, headers, timeout, follow_redirects):
        assert url == test_settings.helpline_webhook_url
        assert headers["X-Signature"] == sign(test_settings.helpline_hmac_secret, int(headers["X-Timestamp"]), content)
        assert headers["Idempotency-Key"] == case
        assert json.loads(content) == {"id": case, "reference_code": "SH-TEST", "organization_id": "helpline-demo",
                                       "shared_fields": {"category": "other"}}
        calls.append(content)
        return httpx.Response(503 if len(calls) == 1 else 204, request=httpx.Request("POST", url))
    monkeypatch.setattr(module.httpx, "post", receiver)
    deliver_due(store, test_settings)
    with store.transaction() as db:
        row = db.execute("select * from partner_referrals where id=?", (case,)).fetchone()
        assert row["attempts"] == 1 and row["due_at"] > int(time.time()) and row["delivery"] == "queued"
        db.execute("update partner_referrals set due_at=0 where id=?", (case,))
    deliver_due(store, test_settings)
    with store.transaction() as db:
        assert db.execute("select delivery from partner_referrals where id=?", (case,)).fetchone()[0] == "delivered"
    assert len(calls) == 2 and calls[0] == calls[1]
