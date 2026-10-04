import hashlib
import hmac
import json
import time
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from app.auth.dependencies import get_current_user
from app.auth.models import AuthenticatedUser
from app.core.config import Settings, get_settings
from app.database.base import BaseRepository
from app.database.dependencies import get_repository
from .store import ReferralStore, event, get_store, present, sign, transition

router = APIRouter(prefix="/api/v1", tags=["Helpline"])
User = Annotated[AuthenticatedUser, Depends(get_current_user)]
Store = Annotated[ReferralStore, Depends(get_store)]
Config = Annotated[Settings, Depends(get_settings)]
BASE = "/integrations/helpline/referrals"
CASES = "/partner/cases"


class Referral(BaseModel):
    model_config = ConfigDict(extra="forbid")
    incident_id: UUID
    organization_id: str
    consent_confirmed: Literal[True]
    fields: list[Literal["summary", "category", "timestamp", "region", "contact_preference"]] = Field(min_length=1, max_length=5)
    summary: str = Field(default="", max_length=1000)
    region: str = Field(default="", max_length=120)
    contact_preference: str = Field(default="", max_length=100)
    confirmation: str = ""


class Note(BaseModel):
    note: str = Field(min_length=1, max_length=1000)


class StatusEvent(BaseModel):
    event_id: UUID
    referral_id: UUID
    status: Literal["acknowledged", "in_review", "closed", "declined"]


@router.get("/integrations/helpline/organizations")
def organizations(store: Store):
    with store.transaction() as db:
        return [dict(r) for r in db.execute("select id,name from partner_organizations where active=true")]


@router.post(BASE, status_code=201)
async def create(data: Referral, user: User, store: Store, settings: Config,
                 repo: Annotated[BaseRepository, Depends(get_repository)],
                 idempotency_key: Annotated[str, Header(min_length=1, max_length=128)]):
    incident = await repo.get_incident(user.id, data.incident_id)
    if data.organization_id != settings.helpline_org_id:
        raise HTTPException(422, "Unknown organization.")
    if {"summary", "region", "contact_preference"}.intersection(data.fields) and data.confirmation != "SHARE":
        raise HTTPException(422, "Type SHARE to confirm sensitive fields.")
    choices = {"summary": data.summary.strip(), "category": incident.category.value, "timestamp": incident.occurred_at.isoformat(),
               "region": data.region.strip(), "contact_preference": data.contact_preference.strip()}
    shared = {key: choices[key] for key in data.fields}
    if not all(shared.values()):
        raise HTTPException(422, "Provide a value for each selected field.")
    fingerprint = hashlib.sha256(data.model_dump_json().encode()).hexdigest()
    owner = str(user.id)
    with store.transaction() as db:
        active = db.execute("select id from partner_organizations where id=? and active=true",
                            (data.organization_id,)).fetchone()
        if not active:
            raise HTTPException(422, "Organization unavailable.")
        row = db.execute("select * from partner_referrals where user_id=? and request_key=?", (owner, idempotency_key)).fetchone()
        if row:
            if row["fingerprint"] != fingerprint:
                raise HTTPException(409, "Idempotency key already used for another request.")
            return present(db, row)
        case, consent = str(uuid4()), str(uuid4())
        now = int(time.time())
        db.execute("insert into consent_records(id,user_id,purpose,scope,granted_at) values(?,?,?,?,?)",
                   (consent, owner, "helpline_referral", json.dumps(data.fields), now))
        delay = settings.helpline_mock_delay_seconds if settings.helpline_provider == "mock" else 0
        db.execute("""insert into partner_referrals(id,reference_code,user_id,incident_id,organization_id,consent_id,
                   status,shared_fields,created_at,updated_at,request_key,fingerprint,delivery,due_at)
                   values(?,?,?,?,?,?,'sent',?,?,?,?,?,'queued',?)""",
                   (case, "SH-" + uuid4().hex[:12].upper(), owner, str(incident.id), data.organization_id, consent,
                    json.dumps(shared), now, now, idempotency_key, fingerprint, now + delay))
        event(db, case, owner, "consent_granted")
        return present(db, db.execute("select * from partner_referrals where id=?", (case,)).fetchone())


@router.get(BASE)
def referrals(user: User, store: Store, incident_id: UUID | None = None):
    with store.transaction() as db:
        sql = "select * from partner_referrals where user_id=?"
        params = [str(user.id)]
        if incident_id:
            sql += " and incident_id=?"
            params.append(str(incident_id))
        return [present(db, row) for row in db.execute(sql + " order by created_at desc", params)]


@router.post(BASE + "/{case_id}/revoke")
def revoke(case_id: UUID, user: User, store: Store):
    with store.transaction() as db:
        row = db.execute("select * from partner_referrals where id=? and user_id=?", (str(case_id), str(user.id))).fetchone()
        if not row:
            raise HTTPException(404, "Referral unavailable.")
        if row["status"] != "revoked":
            now = int(time.time())
            db.execute("update consent_records set revoked_at=? where id=?", (now, row["consent_id"]))
            db.execute("update partner_referrals set status='revoked',shared_fields='{}',delivery='stopped',updated_at=? where id=?", (now, str(case_id)))
            event(db, str(case_id), user.id, "revoked")
        return {"status": "revoked"}


def partner(user: User, settings: Config):
    if not settings.partner_portal_enabled or not user.partner_org or user.partner_role not in {"admin","case_worker","viewer"}:
        raise HTTPException(403, "Partner access required.")
    return user


Partner = Annotated[AuthenticatedUser, Depends(partner)]


def scoped(db, case, org):
    row = db.execute("""select r.* from partner_referrals r join consent_records c on c.id=r.consent_id
            join partner_organizations o on o.id=r.organization_id and o.active=true
                      where r.id=? and r.organization_id=? and c.revoked_at is null""", (str(case), org)).fetchone()
    if not row:
        raise HTTPException(404, "Case unavailable.")
    return row


@router.get(CASES)
def cases(actor: Partner, store: Store, status: str = "", search: str = "", limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
    with store.transaction() as db:
        rows = db.execute("""select r.* from partner_referrals r join consent_records c on c.id=r.consent_id
            join partner_organizations o on o.id=r.organization_id and o.active=true
            where r.organization_id=? and c.revoked_at is null and (?='' or status=?) and reference_code like ?
            order by created_at desc,id limit ? offset ?""", (actor.partner_org,status,status,"%"+search+"%",limit,offset)).fetchall()
        for row in rows:
            event(db, row["id"], actor.id, "list")
        return [present(db,r) for r in rows]


@router.get(CASES + "/{case_id}")
def detail(case_id: UUID, actor: Partner, store: Store):
    with store.transaction() as db:
        row = scoped(db, case_id, actor.partner_org)
        event(db,row["id"],actor.id,"view")
        return present(db,row)


@router.get(CASES + "/{case_id}/audit")
def audit(case_id: UUID, actor: Partner, store: Store):
    with store.transaction() as db:
        row = scoped(db,case_id,actor.partner_org)
        event(db,row["id"],actor.id,"audit")
        return present(db,row,audit=True)["events"]


def update(case_id, actor, store, target, note=None):
    if actor.partner_role == "viewer":
        raise HTTPException(403, "Case worker access required.")
    with store.transaction() as db:
        row = scoped(db,case_id,actor.partner_org)
        transition(db,row,target,actor.id)
        if note:
            event(db,row["id"],actor.id,"note",note)
        return present(db,scoped(db,case_id,actor.partner_org))


@router.post(CASES + "/{case_id}/acknowledge")
def acknowledge(case_id: UUID, actor: Partner, store: Store):
    return update(case_id,actor,store,"acknowledged")


@router.post(CASES + "/{case_id}/notes")
def notes(case_id: UUID, data: Note, actor: Partner, store: Store):
    return update(case_id,actor,store,"in_review",data.note)


@router.post(CASES + "/{case_id}/close")
def close(case_id: UUID, actor: Partner, store: Store):
    return update(case_id,actor,store,"closed")


@router.post("/integrations/helpline/webhooks/status")
async def callback(request: Request, data: StatusEvent, settings: Config, store: Store,
                   x_timestamp: Annotated[int, Header()], x_signature: Annotated[str, Header()]):
    now = int(time.time())
    if len(settings.partner_webhook_secret) < 32 or abs(now - x_timestamp) > 300 or not hmac.compare_digest(
        sign(settings.partner_webhook_secret,x_timestamp,await request.body()).encode(), x_signature.encode()):
        raise HTTPException(401, "Invalid callback signature or timestamp.")
    with store.transaction() as db:
        row = scoped(db,data.referral_id,settings.helpline_org_id)
        inserted = db.execute("insert into partner_webhook_events values(?,?) on conflict(event_id) do nothing", (str(data.event_id),now))
        if not inserted.rowcount:
            raise HTTPException(409, "Callback already processed.")
        transition(db,row,data.status,"partner-webhook")
    return {"status": data.status}
