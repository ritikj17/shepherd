"""Opt-in disposable native PostgreSQL/PostgREST parity tests. See scripts/test_database.sh."""
import os
from uuid import uuid4
from datetime import datetime, timedelta, timezone
import pytest
from app.partners.store import PostgresReferralStore
from app.sentinel.supabase import SupabaseSentinelRepository
from app.models.sentinel import SentinelSessionCreate, LocationUpdateRequest, ContactRelayData, SessionStatus

pytestmark = pytest.mark.skipif(not os.getenv("SHEPHERD_TEST_DSN"),reason="Run scripts/test_database.sh with PostgreSQL and PostgREST")


@pytest.mark.asyncio
async def test_sentinel_restart_and_relay_scope(test_settings):
    import psycopg
    from app.core.exceptions import GoneError
    user = uuid4()
    with psycopg.connect(os.environ["SHEPHERD_TEST_DSN"]) as db:
        db.execute("insert into auth.users(id) values(%s)",(user,))
        for role in ("anon","authenticated"):
            assert not db.execute("select has_table_privilege(%s,'public.sentinel_relay_tokens','select')",(role,)).fetchone()[0]
    settings = test_settings.model_copy(update={"supabase_url":os.environ["SHEPHERD_TEST_REST"],
                    "supabase_service_role_key":os.environ["SHEPHERD_TEST_SERVICE_TOKEN"]})
    repo=SupabaseSentinelRepository(settings)
    repo.url = os.environ["SHEPHERD_TEST_REST"] + "/"
    now=datetime.now(timezone.utc)
    session=await repo.create_session(user,SentinelSessionCreate(destination_name="Library",expected_arrival=now+timedelta(hours=1)))
    await repo.record_location(user,session.id,LocationUpdateRequest(latitude=1,longitude=2))
    restarted=SupabaseSentinelRepository(settings)
    restarted.url = repo.url
    row=await restarted.get_active_session(user)
    assert row["id"]==str(session.id) and row["last_location"]["latitude"]==1
    assert await restarted.get_session(uuid4(),session.id) is None
    assert (await restarted.get_location_history(user,session.id))[0]["longitude"]==2
    await restarted.update_session_status(user,session.id,SessionStatus.COMPLETED)
    assert await repo.get_active_session(user) is None
    relay=ContactRelayData(token=uuid4().hex,alert_id=uuid4(),session_id=session.id,user_display_name="Test",
        reason="Demo",timestamp=now,expires_at=now+timedelta(hours=1),status="pending")
    await repo.create_relay_token(relay)
    assert (await restarted.acknowledge_relay(relay.token,"First")).acknowledged_by=="First"
    assert (await repo.acknowledge_relay(relay.token,"Second")).acknowledged_by=="First"
    assert len(await repo.list_timeline_events(user,session_id=session.id))==1
    await repo.create_relay_token(relay.model_copy(update={"token":"expired-test","expires_at":now}))
    with pytest.raises(GoneError):
        await restarted.get_relay_data("expired-test")
    store=PostgresReferralStore(os.environ["SHEPHERD_TEST_DSN"],"lab","Test")
    with store.transaction() as db:
        assert db.execute("select name from partner_organizations where id=?",("lab",)).fetchone()["name"]=="Test"
