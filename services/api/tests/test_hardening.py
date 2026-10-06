from datetime import datetime, timedelta, timezone
from uuid import uuid4
import os

import httpx
import pytest
from fastapi import HTTPException
from app.auth.verifier import SupabaseTokenVerifier
from app.core.exceptions import AuthenticationError
from app.core.limits import charge
from app.sentinel.repository import InMemorySentinelRepository, get_sentinel_repository
from app.sentinel.supabase import SupabaseSentinelRepository


def test_mock_auth_requires_both_flags_and_local_environment(test_settings):
    for environment, enabled, memory, allowed in [
        ("test", True, True, True), ("development", False, True, False),
        ("staging", True, True, False), ("production", True, False, False), ("test", True, False, False)]:
        settings=test_settings.model_copy(update={"app_env":environment,"allow_mock_auth":enabled,"use_in_memory_adapter":memory})
        verifier=SupabaseTokenVerifier(settings)
        if allowed:
            assert verifier.verify_token("mock-user-demo").id
        else:
            with pytest.raises(AuthenticationError):
                verifier.verify_token("mock-user-demo")
        if not memory:
            assert isinstance(get_sentinel_repository(settings),SupabaseSentinelRepository)


def test_quota_and_retry_header(test_settings):
    key=str(uuid4())
    charge(key,1,60,test_settings)
    with pytest.raises(HTTPException) as err:
        charge(key,1,60,test_settings)
    assert err.value.status_code==429 and int(err.value.headers["Retry-After"])>0


@pytest.mark.asyncio
async def test_relay_expiry_and_ack_idempotency(client):
    store=InMemorySentinelRepository()
    client._transport.app.dependency_overrides[get_sentinel_repository]=lambda:store
    path="/api/v1/relay/demo-rescue"
    first=await client.post(path+"/acknowledge",json={"responder_name":"First"})
    assert first.status_code==200
    again=await client.post(path+"/acknowledge",json={"responder_name":"Second"})
    assert again.json()==first.json() and len(store.timeline_events)==1
    store.relay_tokens["demo-rescue"]["expires_at"]=datetime.now(timezone.utc)-timedelta(seconds=1)
    assert (await client.get(path)).status_code==410
    assert (await client.post(path+"/acknowledge",json={"responder_name":"First"})).status_code==410


@pytest.mark.asyncio
async def test_evidence_purge(client,user_1_headers,user_2_headers):
    inc=(await client.post("/api/v1/incidents",headers=user_1_headers,json={"title":"A","description":"B","category":"other",
        "occurred_at":"2026-01-01T00:00:00Z"})).json()
    image=(await client.post("/api/v1/evidence",headers=user_1_headers,data={"incident_id":inc["id"]},
        files={"file":("test.png",b"\x89PNG\r\n\x1a\nabc","image/png")})).json()
    path="/api/v1/evidence/"+image["id"]
    assert (await client.delete(path,headers=user_2_headers)).status_code==404
    assert (await client.delete(path,headers=user_1_headers)).status_code==204
    assert (await client.post("/api/v1/evidence/verify",headers=user_1_headers,json={"evidence_id":image["id"]})).status_code==404


@pytest.mark.skipif(not os.getenv("LOCAL_SUPABASE_ANON_KEY"),reason="Requires a migrated local Supabase PostgREST instance")
def test_anon_cannot_list_relay_table():
    response=httpx.get("http://127.0.0.1:54321/rest/v1/sentinel_relay_tokens",params={"select":"status","limit":1},
                       headers={"apikey":os.environ["LOCAL_SUPABASE_ANON_KEY"]})
    assert response.status_code in (401,403)

@pytest.mark.asyncio
async def test_export_and_delete_own_data(client,user_1_headers,user_2_headers):
    for headers,title in [(user_1_headers,"Owner A"), (user_2_headers,"Owner B")]:
        assert (await client.post("/api/v1/incidents",headers=headers,json={"title":title,"description":"Synthetic",
            "category":"other","occurred_at":"2026-01-01T00:00:00Z"})).status_code==201
    data=(await client.get("/api/v1/account/export",headers=user_1_headers)).json()
    assert [r["title"] for r in data["records"]["incidents"]]==["Owner A"]
    assert (await client.request("DELETE","/api/v1/account",headers=user_1_headers,json={"confirmation":"DELETE"})).status_code==204
    assert (await client.get("/api/v1/incidents",headers=user_1_headers)).json()["total"]==0
    assert (await client.get("/api/v1/incidents",headers=user_2_headers)).json()["total"]==1


def test_shared_redis_quota_is_atomic_across_clients(test_settings):
    import shutil
    import subprocess
    import time
    from concurrent.futures import ThreadPoolExecutor
    from redis import Redis
    from redis.exceptions import ConnectionError as RedisConnectionError

    binary = shutil.which("valkey-server") or shutil.which("redis-server")
    if not binary:
        pytest.skip("Requires a Redis-compatible server binary for shared quota integration")
    import tempfile
    temp = tempfile.TemporaryDirectory(dir="/tmp")
    socket = temp.name + "/quota.sock"
    process = subprocess.Popen([binary, "--port", "0", "--save", "", "--appendonly", "no",
                                "--unixsocket", socket, "--unixsocketperm", "700"],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        client = Redis(unix_socket_path=socket)
        for _ in range(100):
            try:
                if client.ping():
                    break
            except RedisConnectionError:
                time.sleep(.02)
        assert client.ping()
        settings = test_settings.model_copy(update={"redis_url": "unix://" + socket})
        def attempt(_):
            try:
                charge("test-shared", 4, 60, settings)
                return 200
            except HTTPException as exc:
                assert int(exc.headers["Retry-After"]) >= 1
                return exc.status_code
        with ThreadPoolExecutor(max_workers=8) as workers:
            statuses = list(workers.map(attempt, range(12)))
        assert statuses.count(200) == 4 and statuses.count(429) == 8
    finally:
        process.terminate()
        process.wait(timeout=5)
        temp.cleanup()


@pytest.mark.asyncio
async def test_body_boundary_stops_chunked_upload_before_parsing(test_settings):
    from unittest.mock import AsyncMock
    from app.core.boundary import RequestBoundary

    parser = AsyncMock()
    settings = test_settings.model_copy(update={"max_evidence_upload_bytes": 128})
    boundary = RequestBoundary(parser, settings)
    async def chunks():
        for _ in range(3):
            yield b"x" * 32768
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=boundary), base_url="http://test") as client:
        response = await client.post("/api/v1/evidence", content=chunks())
    assert response.status_code == 413
    parser.assert_not_called()
