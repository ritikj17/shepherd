"""PostgREST storage for the authenticated Sentinel service."""
from datetime import datetime, timezone
from fastapi.encoders import jsonable_encoder
import httpx

from app.core.exceptions import GoneError, NotFoundError, UpstreamServiceError
from app.models.sentinel import ContactRelayData, LiveIncidentEvent, SentinelSessionResponse
from app.sentinel.repository import BaseSentinelRepository


class SupabaseSentinelRepository(BaseSentinelRepository):
    def __init__(self, settings):
        self.url = settings.effective_supabase_url + "/rest/v1/"
        self.headers = {"apikey": settings.supabase_service_role_key,
                        "Authorization": "Bearer " + settings.supabase_service_role_key,
                        "Prefer": "return=representation"}

    async def request(self, method, table, data=None, **filters):
        async with httpx.AsyncClient(base_url=self.url, headers=self.headers, timeout=15) as client:
            response = await client.request(method, table, json=jsonable_encoder(data), params=filters)
        if response.status_code == 410:
            raise GoneError()
        if response.is_error:
            raise UpstreamServiceError("Sentinel storage request failed.")
        return response.json()

    async def create_session(self, user_id, data):
        payload = data.model_dump(mode="json", exclude={"route_checkpoints"})
        row = await self.request("POST", "rpc/start_sentinel_session", {"p_user": user_id, "p_data": payload})
        return SentinelSessionResponse(**row)

    async def session(self, user_id, **filters):
        rows = await self.request("GET", "sentinel_sessions", user_id=f"eq.{user_id}", limit=1, **filters)
        if rows:
            row = rows[0]
            row["expected_arrival"] = datetime.fromisoformat(row["expected_arrival"])
            return row
        return None

    async def get_session(self, user_id, session_id):
        return await self.session(user_id, id=f"eq.{session_id}")

    async def get_active_session(self, user_id):
        return await self.session(user_id, status="in.(active,paused)")

    async def update_session_status(self, user_id, session_id, status, concern=None):
        data = {"status": status.value}
        if concern:
            data["concern_level"] = concern.value
        rows = await self.request("PATCH", "sentinel_sessions", data, user_id=f"eq.{user_id}", id=f"eq.{session_id}")
        if not rows:
            raise NotFoundError("Session not found.")
        return SentinelSessionResponse(**rows[0])

    async def record_location(self, user_id, session_id, location):
        data = location.model_dump(exclude_none=True)
        data.update(user_id=user_id, session_id=session_id)
        rows = await self.request("POST", "sentinel_locations", data)
        rows[0]["timestamp"] = datetime.fromisoformat(rows[0]["timestamp"])
        return rows[0]

    async def get_location_history(self, user_id, session_id, limit=50):
        rows = await self.request("GET", "sentinel_locations", user_id=f"eq.{user_id}", session_id=f"eq.{session_id}",
                                  order="timestamp.desc", limit=limit)
        for row in rows:
            row["timestamp"] = datetime.fromisoformat(row["timestamp"])
        return list(reversed(rows))

    async def record_anomaly(self, anomaly):
        await self.request("POST", "sentinel_anomalies", anomaly)
        return anomaly

    async def get_active_anomalies(self, session_id):
        return await self.request("GET", "sentinel_anomalies", session_id=f"eq.{session_id}", resolved="eq.false")

    async def create_verification(self, verification):
        await self.request("POST", "sentinel_verifications", verification)
        return verification

    async def get_pending_verification(self, session_id):
        rows = await self.request("GET", "sentinel_verifications", session_id=f"eq.{session_id}", status="eq.pending", limit=1)
        return rows[0] if rows else None

    async def resolve_verification(self, verification_id, status, response_note=None):
        rows = await self.request("PATCH", "sentinel_verifications", {"status": status.value,
                                  "responded_at": datetime.now(timezone.utc), "user_response": response_note},
                                  id=f"eq.{verification_id}", status="eq.pending")
        if not rows:
            raise NotFoundError("Pending verification not found.")
        return rows[0]

    async def record_timeline_event(self, event):
        await self.request("POST", "sentinel_timeline_events", event)
        return event

    async def list_timeline_events(self, user_id, incident_id=None, session_id=None):
        if not incident_id and not session_id:
            return []
        # The service verifies ownership of both parent resources before querying.
        filters = {k: f"eq.{v}" for k, v in {"incident_id": incident_id, "session_id": session_id}.items() if v}
        rows = await self.request("GET", "sentinel_timeline_events", order="timestamp.asc", **filters)
        return [LiveIncidentEvent(**row) for row in rows]

    async def create_relay_token(self, relay_data):
        await self.request("POST", "sentinel_relay_tokens", relay_data)
        return relay_data.token

    async def get_relay_data(self, token):
        row = await self.request("POST", "rpc/get_relay_by_token", {"p_token": token})
        return ContactRelayData(**row) if row else None

    async def acknowledge_relay(self, token, responder_name, responder_note=None):
        row = await self.request("POST", "rpc/acknowledge_relay",
                                 {"p_token": token, "p_name": responder_name, "p_note": responder_note})
        if not row:
            raise NotFoundError("Relay not found.")
        return ContactRelayData(**row)
