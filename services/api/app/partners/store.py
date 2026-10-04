import hashlib
import hmac
import json
import sqlite3
import time
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from threading import RLock
import psycopg
from psycopg.rows import dict_row

import httpx
from fastapi import Depends, HTTPException
from app.core.config import Settings, get_settings


def sign(secret, timestamp, body):
    return hmac.new(secret.encode(), str(timestamp).encode() + b"." + body, hashlib.sha256).hexdigest()


class ReferralStore:
    def __init__(self, path, org, name):
        self.lock = RLock()
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(Path(__file__).with_name("schema.sql").read_text())
        with self.transaction() as db:
            db.execute("insert into partner_organizations(id,name) values(?,?) on conflict(id) do nothing", (org, name))

    @contextmanager
    def transaction(self):
        with self.lock, self.db:
            self.db.execute("begin immediate")
            yield self.db


class PostgresSession:
    def __init__(self, connection):
        self.connection = connection

    def execute(self, sql, params=()):
        return self.connection.execute(sql.replace("?", "%s"), params)


class PostgresReferralStore:
    def __init__(self, dsn, org, name):
        self.dsn = dsn
        with self.transaction() as db:
            db.execute("insert into partner_organizations(id,name) values(?,?) on conflict(id) do nothing", (org,name))

    @contextmanager
    def transaction(self):
        with psycopg.connect(self.dsn, row_factory=dict_row, connect_timeout=5) as connection:
            connection.execute("set local search_path = public, pg_catalog")
            # Serialize consent/revocation with queued sends across pilot workers.
            connection.execute("select pg_advisory_xact_lock(1397248069)")
            yield PostgresSession(connection)


def decoded(value):
    return json.loads(value) if isinstance(value, str) else value


@lru_cache
def open_store(path, org, name):
    if path.startswith(("postgresql://", "postgres://")):
        return PostgresReferralStore(path, org, name)
    return ReferralStore(path, org, name)


def get_store(settings: Settings = Depends(get_settings)):
    if not settings.helpline_enabled:
        raise HTTPException(404, "Referrals disabled.")
    return open_store(settings.partner_database_url or settings.partner_db_path, settings.helpline_org_id, settings.helpline_organization_name)


def event(db, case, actor, kind, note=None):
    db.execute("insert into partner_case_events(referral_id,actor_id,event_type,note,created_at) values(?,?,?,?,?)",
               (case, str(actor), kind, note, int(time.time())))


def present(db, row, audit=False):
    result = {key: row[key] for key in ("id", "reference_code", "organization_id", "status", "created_at", "updated_at", "delivery")}
    result["shared_fields"] = decoded(row["shared_fields"])
    consent = db.execute("select scope, granted_at, revoked_at, version from consent_records where id=?", (row["consent_id"],)).fetchone()
    result["consent"] = {**dict(consent), "scope": decoded(consent["scope"])}
    columns = "actor_id,event_type,note,created_at" if audit else "event_type,note,created_at"
    sql = f"select {columns} from partner_case_events where referral_id=?"
    if not audit:
        sql += " and event_type not in ('view','list','audit')"
    result["events"] = [dict(e) for e in db.execute(sql + " order by id", (row["id"],))]
    return result


def transition(db, row, status, actor):
    if row["status"] == status:
        return
    allowed = {"sent": {"acknowledged", "declined"}, "acknowledged": {"in_review", "closed"}, "in_review": {"closed"}}
    if status not in allowed.get(row["status"], set()):
        raise HTTPException(409, "Invalid case transition.")
    db.execute("update partner_referrals set status=?, updated_at=? where id=?", (status, int(time.time()), row["id"]))
    event(db, row["id"], actor, status)


class MockHelplineProvider:
    def deliver(self, db, row, settings):
        if row["status"] == "sent":
            transition(db, row, "acknowledged", "mock-helpline")


class WebhookHelplineProvider:
    def endpoint(self, settings):
        return settings.helpline_webhook_url, settings.helpline_api_key

    def deliver(self, db, row, settings):
        url, key = self.endpoint(settings)
        timestamp = int(time.time())
        if not url.startswith("https://") or not key or len(settings.helpline_hmac_secret) < 32:
            raise ValueError("Partner transport is unconfigured.")
        body = json.dumps({"id": row["id"], "reference_code": row["reference_code"],
                           "organization_id": row["organization_id"], "shared_fields": decoded(row["shared_fields"])},
                          separators=(",", ":")).encode()
        response = httpx.post(url, content=body, timeout=3, follow_redirects=False, headers={
            "Content-Type": "application/json", "Authorization": "Bearer " + key, "Idempotency-Key": row["id"],
            "X-Timestamp": str(timestamp), "X-Signature": sign(settings.helpline_hmac_secret, timestamp, body)})
        response.raise_for_status()


class GovernmentCaseProvider(WebhookHelplineProvider):
    def endpoint(self, settings):
        return settings.gov_case_api_url, settings.gov_case_api_key


def deliver_due(store, settings):
    """Serialize consent checks with revocation. Bound each attempt and retry from the durable outbox."""
    now = int(time.time())
    with store.transaction() as db:
        row = db.execute("""select * from partner_referrals where delivery='queued' and status != 'revoked'
                            and organization_id=? and organization_id in (select id from partner_organizations where active=true)
                            and due_at<=? order by due_at limit 1""", (settings.helpline_org_id, now)).fetchone()
        if not row:
            return
        provider = {"mock": MockHelplineProvider, "webhook": WebhookHelplineProvider, "government": GovernmentCaseProvider}
        try:
            provider[settings.helpline_provider]().deliver(db, row, settings)
        except (httpx.HTTPError, ValueError):
            attempts = row["attempts"] + 1
            db.execute("update partner_referrals set attempts=?, due_at=?, delivery=? where id=?",
                       (attempts, now + 2 ** attempts, "failed" if attempts >= 5 else "queued", row["id"]))
            event(db, row["id"], "provider", "delivery_failed")
        else:
            db.execute("update partner_referrals set delivery=? where id=?",
                       ("simulated" if settings.helpline_provider == "mock" else "delivered", row["id"]))
            event(db, row["id"], "provider", "delivery_confirmed")
