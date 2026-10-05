"""User-scoped data access and deletion. Files are purged before their storage indexes."""
import asyncio
from uuid import uuid5, NAMESPACE_DNS
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from app.auth.dependencies import get_current_user
from app.auth.models import AuthenticatedUser
from app.core.config import Settings, get_settings
from app.core.exceptions import UpstreamServiceError
from app.database.dependencies import get_repository
from app.database.in_memory import InMemoryRepository
from app.notifications.repository import get_notification_repository
from app.partners.store import open_store, present
from app.reports.repository import get_report_repository
from app.safety.repository import get_safety_repository
from app.sentinel.repository import get_sentinel_repository

router = APIRouter(prefix="/api/v1/account",tags=["Privacy"])
User = Annotated[AuthenticatedUser,Depends(get_current_user)]
Config = Annotated[Settings,Depends(get_settings)]


def referrals(settings, user_id, purge=False):
    store=open_store(settings.partner_database_url or settings.partner_db_path,settings.helpline_org_id,settings.helpline_organization_name)
    with store.transaction() as db:
        rows=db.execute("select * from partner_referrals where user_id=?",(str(user_id),)).fetchall()
        result=[present(db,r,audit=True) for r in rows]
        if purge:
            for row in rows:
                db.execute("delete from partner_case_events where referral_id=?",(row["id"],))
            db.execute("delete from partner_referrals where user_id=?",(str(user_id),))
            db.execute("delete from consent_records where user_id=?",(str(user_id),))
        return result


def memory_records(user_id, settings, core, purge=False):
    safety=get_safety_repository(settings)
    sentinel=get_sentinel_repository(settings)
    reports=get_report_repository(settings)
    notifications=get_notification_repository(settings)
    incidents={r["id"] for r in core.incidents.values() if r["user_id"]==user_id}
    sessions={r["id"] for r in sentinel.sessions.values() if r["user_id"]==user_id}
    def owned(row):
        return row.get("user_id")==user_id or row.get("incident_id") in incidents or row.get("session_id") in sessions
    tables={"incidents":core.incidents,"evidence":core.evidence,"analyses":core.threat_analyses,
            "contacts":safety.contacts,"checkins":safety.sessions,"reports":reports.reports,"alerts":notifications.alerts,
            "sessions":sentinel.sessions,"anomalies":sentinel.anomalies,"verifications":sentinel.verifications,
            "relays":sentinel.relay_tokens}
    result={}
    for name,table in tables.items():
        result[name]=[]
        for key,row in list(table.items()):
            if not owned(row):
                continue
            result[name].append({k:v for k,v in row.items() if k not in ("token","storage_path","invitation_hash")})
            if purge:
                if name=="evidence":
                    core.storage.pop(row["storage_path"],None)
                if name=="reports":
                    reports.storage.pop(row["storage_path"],None)
                del table[key]
    result["locations"]=[r for sid in sessions for r in sentinel.locations.get(sid,[])]
    result["timeline"]=[r for r in sentinel.timeline_events if owned(r)]
    result["links"]=[r for r in core.incident_links if owned(r)]
    if purge:
        for sid in sessions:
            sentinel.locations.pop(sid,None)
        sentinel.timeline_events[:]=[r for r in sentinel.timeline_events if not owned(r)]
        core.incident_links[:]=[r for r in core.incident_links if not owned(r)]
    return result


async def persistent_records(core,user_id):
    async def rows(client,table,params):
        all_rows=[]
        while True:
            response=await client.get("/rest/v1/"+table,params={**params,"order":"id.asc","offset":len(all_rows),"limit":500})
            response.raise_for_status()
            batch=response.json()
            if not batch:
                return all_rows
            all_rows.extend(batch)
    result={}
    async with core._client() as client:
        for table in ("incidents","evidence","threat_analyses","incident_links","trusted_contacts","safety_sessions","reports",
                      "alerts","sentinel_sessions","sentinel_locations"):
            result[table]=await rows(client,table,{"user_id":"eq."+str(user_id)})
        result["profiles"]=await rows(client,"profiles",{"id":"eq."+str(user_id)})
        for table in ("sentinel_anomalies","sentinel_verifications","sentinel_timeline_events","sentinel_relay_tokens"):
            related={}
            for parent,field in (("sentinel_sessions","session_id"),("incidents","incident_id")):
                if field=="incident_id" and table in ("sentinel_anomalies","sentinel_verifications"):
                    continue
                for record in result[parent]:
                    params={field:"eq."+record["id"]}
                    if table=="sentinel_relay_tokens":
                        data=await client.get("/rest/v1/"+table,params=params)
                        data.raise_for_status()
                        for row in data.json():
                            related[row["alert_id"]]={k:v for k,v in row.items() if k!="token"}
                    else:
                        for row in await rows(client,table,params):
                            related[row["id"]]=row
            result[table]=list(related.values())
    return result


@router.get("/export")
async def export(user:User,settings:Config,core=Depends(get_repository)):
    data=memory_records(user.id,settings,core) if isinstance(core,InMemoryRepository) else await persistent_records(core,user.id)
    data["referrals"]=referrals(settings,user.id) if settings.helpline_enabled else []
    return {"format_version":1,"contents":"Account records and evidence metadata","records":data}


class DeleteAccount(BaseModel):
    confirmation: Literal["DELETE"]


@router.delete("",status_code=204)
async def delete_account(data:DeleteAccount,user:User,settings:Config,core=Depends(get_repository)):
    # Stop sharing before beginning a storage purge. Retry is safe if a storage provider fails.
    if settings.helpline_enabled:
        referrals(settings,user.id,purge=True)
    if isinstance(core, InMemoryRepository):
        memory_records(user.id,settings,core,purge=True)
        return
    records=await persistent_records(core,user.id)
    for table,bucket in (("evidence",settings.supabase_evidence_bucket),("reports",settings.supabase_reports_bucket)):
        for record in records[table]:
            path=record["storage_path"]
            if not path.startswith(f"{user.id}/"):
                raise UpstreamServiceError("Storage ownership check failed.")
            await core._delete_storage_object(bucket,path)
    async with core._client() as client:
        for relay in records["sentinel_relay_tokens"]:
            response=await client.delete("/rest/v1/sentinel_relay_tokens",params={"alert_id":"eq."+relay["alert_id"]})
            response.raise_for_status()
        response=await client.delete("/auth/v1/admin/users/"+str(user.id))
        if response.is_error:
            raise UpstreamServiceError("Account deletion requires a retry.")

_reset_lock = asyncio.Lock()


@router.post("/reset-demo")
async def reset_demo(data: DeleteAccount, user: User, settings: Config, core=Depends(get_repository)):
    from fastapi import HTTPException
    from app.demo_seed import exercise
    if (settings.app_env not in {"development","test"} or not isinstance(core,InMemoryRepository)
        or not settings.allow_mock_auth or settings.notification_provider != "mock" or settings.helpline_provider != "mock"
        or user.id != uuid5(NAMESPACE_DNS,"demo")):
        raise HTTPException(403,"Available only to the synthetic demo account.")
    async with _reset_lock:
        await delete_account(data,user,settings,core)
        def seed():
            with httpx.Client(base_url=f"http://127.0.0.1:{settings.api_port}/api/v1",timeout=45,
                              headers={"Authorization":"Bearer mock-user-demo"}) as client:
                exercise(client,progress=lambda _: None)
        await asyncio.to_thread(seed)
    return {"status":"seeded"}
