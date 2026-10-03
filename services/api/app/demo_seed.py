"""Exercise actual HTTP services using only synthetic data and the mock notification provider."""
import hashlib
import io
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from PIL import Image


TITLE = "Sample journey to the library"


def exercise(client, *, smoke=False, progress=print):
    def request(method, path, **kwargs):
        response = client.request(method, path, **kwargs)
        if response.is_error:
            raise RuntimeError(f"{method} {path.split('?')[0]} returned HTTP {response.status_code}")
        return response.json()
    existing = request("GET","/incidents")
    if not smoke:
        for item in existing["items"]:
            if item["title"] == TITLE and request("GET","/integrations/helpline/referrals?incident_id="+item["id"]):
                progress("Demo user already seeded")
                return
    now = datetime.now(timezone.utc)
    incident = request("POST","/incidents",json={"title":TITLE, "description":"Repeated threatening messages on a sample journey.",
                       "category":"threat","occurred_at":now.isoformat()})["id"]
    progress("Incident created")
    image = io.BytesIO()
    Image.new("RGB",(64,64),"white").save(image,format="PNG")
    data = image.getvalue()
    evidence = request("POST","/evidence",data={"incident_id":incident},files={"file":("sample.png",data,"image/png")})
    assert evidence["sha256"] == hashlib.sha256(data).hexdigest()
    progress("Generated PNG and SHA-256")
    assert request("POST","/evidence/verify",json={"evidence_id":evidence["id"]})["matches"]
    progress("Stored bytes verified")
    analysis = request("POST",f"/incidents/{incident}/analysis",json={"evidence_ids":[evidence["id"]]})
    assert analysis["classification"]["label"] and analysis["risk"]["level"] and analysis["limitations"]
    progress("Core and intelligence analysis")
    contact = request("POST","/trusted-contacts",json={"name":"Demo contact","contact_method":"phone",
                      "contact_value":"+12025550123","consent_confirmed":True})
    assert request("POST","/contact-consent",json={"token":contact["demo_invitation_token"],"granted":True})["recipient_verified"]
    progress("Owner and recipient consent")
    journey = {"destination_name":"Demo library","expected_arrival":(now+timedelta(hours=1)).isoformat(),
               "incident_id":incident,"trusted_contact_ids":[contact["id"]],"is_demo":True}
    session = request("POST","/sentinel/sessions",json=journey)["id"]
    assert request("POST",f"/sentinel/sessions/{session}/location",json={"latitude":28.61,"longitude":77.20,"is_simulated":True})["status"]=="recorded"
    progress("Foreground location")
    alert = request("POST","/sentinel/silent-assist",json={"session_id":session,"incident_id":incident})
    assert alert["escalation"]["contacts_notified"]==1
    relay = "/relay/"+alert["relay_token"]
    assert request("GET",relay)["status"]=="pending"
    progress("Silent Assist and relay")
    assert request("POST",relay+"/acknowledge",json={"responder_name":"Demo responder"})["status"]=="acknowledged"
    progress("Contact acknowledgement")
    report = request("POST","/reports/"+incident,json={})
    assert client.get("/reports/"+report["report_id"]+"/download").content.startswith(b"%PDF-")
    progress("PDF download")
    org = request("GET","/integrations/helpline/organizations")[0]["id"]
    referral = request("POST","/integrations/helpline/referrals", headers={"Idempotency-Key":uuid4().hex},json={
        "incident_id":incident,"organization_id":org,"consent_confirmed":True,"fields":["category"]})
    partner = {"Authorization":"Bearer mock-user-partner"}
    case = request("GET","/partner/cases/"+referral["id"],headers=partner)
    assert case["shared_fields"]=={"category":"threat"}
    request("POST","/partner/cases/"+referral["id"]+"/acknowledge",headers=partner)
    assert request("GET","/integrations/helpline/referrals?incident_id="+incident)[0]["status"]=="acknowledged"
    progress("Scoped referral and partner acknowledgement")
    assert client.get("/relay/demo-expired").status_code==410
    progress("Expired relay")
    if not smoke:
        completed = request("POST","/sentinel/sessions",json=journey)["id"]
        request("POST",f"/sentinel/sessions/{completed}/stop")
        request("POST","/sentinel/sessions",json=journey)
