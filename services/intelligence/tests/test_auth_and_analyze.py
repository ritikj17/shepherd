import os
import base64
import pytest
from fastapi.testclient import TestClient

# Ensure the app is imported using the package path
from app.main import app

client = TestClient(app)

# Helper to set token env for each test
@pytest.fixture(autouse=True)
def set_token(monkeypatch):
    # Set a deterministic token for testing
    monkeypatch.setenv("AI_SERVICE_TOKEN", "test-token")
    yield
    # Cleanup after test
    monkeypatch.delenv("AI_SERVICE_TOKEN", raising=False)

# Helper to build a minimal valid request payload
def build_payload(related=False, invalid_timestamp=False):
    evidence = [
        {
            "evidence_id": "00000000-0000-0000-0000-000000000001",
            "mime_type": "image/png",
            "content_base64": base64.b64encode(b"test").decode()
        }
    ]
    payload = {
        "incident_id": "00000000-0000-0000-0000-000000000000",
        "description": "sample description",
        "evidence": evidence,
    }
    if related:
        related_incident = {
            "incident_id": "00000000-0000-0000-0000-000000000002",
            "type": "phishing",
            "severity": "high",
            "timestamp": "2023-01-01T12:00:00Z" if not invalid_timestamp else "invalid-timestamp",
            "location": "NY",
            "status": "open"
        }
        payload["related_incidents"] = [related_incident]
    return payload

# ---------- Authentication tests ----------

def test_successful_authentication():
    response = client.post(
        "/api/v1/analyze",
        json=build_payload(),
        headers={"Authorization": "Bearer test-token"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["incident_id"] == "00000000-0000-0000-0000-000000000000"
    assert data["risk"]["level"] in ["insufficient_data", "low", "moderate", "high"]

def test_missing_authorization_header():
    response = client.post("/api/v1/analyze", json=build_payload())
    assert response.status_code == 401
    assert response.json() == {
        "error": {
            "code": "UNAUTHORIZED",
            "message": "Missing Authorization header",
            "details": {}
        }
    }

def test_invalid_token():
    response = client.post(
        "/api/v1/analyze",
        json=build_payload(),
        headers={"Authorization": "Bearer wrong-token"}
    )
    assert response.status_code == 401
    assert response.json() == {
        "error": {
            "code": "UNAUTHORIZED",
            "message": "Invalid token",
            "details": {}
        }
    }

def test_missing_ai_service_token(monkeypatch):
    # Remove the env var to trigger config error
    monkeypatch.delenv("AI_SERVICE_TOKEN", raising=False)
    response = client.post(
        "/api/v1/analyze",
        json=build_payload(),
        headers={"Authorization": "Bearer test-token"}
    )
    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "CONFIG_ERROR",
            "message": "AI_SERVICE_TOKEN not set",
            "details": {}
        }
    }

# ---------- Payload validation tests ----------

def test_invalid_mime_type():
    payload = build_payload()
    payload["evidence"][0]["mime_type"] = "application/pdf"  # unsupported
    response = client.post(
        "/api/v1/analyze",
        json=payload,
        headers={"Authorization": "Bearer test-token"}
    )
    # OCR will raise an error which is turned into a 400 with OCR_ERROR envelope
    assert response.status_code == 400
    err = response.json()
    assert err["error"]["code"] == "OCR_ERROR"

def test_malformed_base64():
    payload = build_payload()
    payload["evidence"][0]["content_base64"] = "!!!notbase64!!!"
    response = client.post(
        "/api/v1/analyze",
        json=payload,
        headers={"Authorization": "Bearer test-token"}
    )
    assert response.status_code == 400
    err = response.json()
    assert err["error"]["code"] == "OCR_ERROR"

# ---------- Related incidents tests ----------

def test_related_incidents_present():
    response = client.post(
        "/api/v1/analyze",
        json=build_payload(related=True),
        headers={"Authorization": "Bearer test-token"}
    )
    assert response.status_code == 200
    # Ensure request succeeded – the field is optional and ignored by the service
    data = response.json()
    assert "risk" in data

def test_invalid_related_incident_timestamp():
    response = client.post(
        "/api/v1/analyze",
        json=build_payload(related=True, invalid_timestamp=True),
        headers={"Authorization": "Bearer test-token"}
    )
    # Pydantic validation error should be returned as 422 with our envelope
    assert response.status_code == 422
    err = response.json()
    assert err["error"]["code"] == "VALIDATION_ERROR"
    # Details should contain the field causing the failure
    assert any("timestamp" in d.get("loc", []) for d in err["error"]["details"])

# ---------- Graph endpoint test ----------

def test_graph_endpoint():
    response = client.get(
        "/api/v1/graph/00000000-0000-0000-0000-000000000000",
        headers={"Authorization": "Bearer test-token"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["incident_id"] == "00000000-0000-0000-0000-000000000000"
    assert data["nodes"][0]["id"] == data["incident_id"]
    assert data["edges"] == []


# ---------- Regression tests for Issue 1 & Issue 2 ----------

def test_analyze_description_only_influences_classification():
    """Verify description is classified even when evidence is empty."""
    payload = {
        "incident_id": "00000000-0000-0000-0000-000000000099",
        "description": "He threatens to kill me with violent action if I leave",
        "evidence": [],
    }
    response = client.post(
        "/api/v1/analyze",
        json=payload,
        headers={"Authorization": "Bearer test-token"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["classification"]["label"] == "threat"
    assert data["classification"]["confidence"] > 0
    assert len(data["indicators"]) > 0


def test_threat_matching_request_returns_valid_200_not_500():
    """Regression test: Ensure threat indicator matches do not crash compute_risk with AttributeError."""
    payload = {
        "incident_id": "00000000-0000-0000-0000-000000000098",
        "description": "Subject is stalking online and monitoring my social media accounts daily",
        "evidence": [],
    }
    response = client.post(
        "/api/v1/analyze",
        json=payload,
        headers={"Authorization": "Bearer test-token"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["classification"]["label"] == "cyberstalking"
    assert "risk" in data
    assert data["risk"]["level"] in ["insufficient_data", "low", "moderate", "high"]


def test_analyze_empty_inputs_safe():
    """Verify empty description and empty evidence handled gracefully."""
    payload = {
        "incident_id": "00000000-0000-0000-0000-000000000097",
        "description": "",
        "evidence": [],
    }
    response = client.post(
        "/api/v1/analyze",
        json=payload,
        headers={"Authorization": "Bearer test-token"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["classification"]["label"] == "other"
    assert data["classification"]["confidence"] == 0.0


@pytest.mark.parametrize("deployment,consent,expected", [(True,False,0),(False,True,0),(True,True,1)])
def test_external_text_consent(monkeypatch, deployment, consent, expected):
    from unittest.mock import Mock
    fake = Mock(return_value=None)
    monkeypatch.setenv("ALLOW_EXTERNAL_AI",str(deployment).lower())
    monkeypatch.setattr("app.api.classify_with_gemini",fake)
    payload=dict(build_payload(),allow_external_ai=consent)
    assert client.post("/api/v1/analyze",json=payload,headers={"Authorization":"Bearer test-token"}).status_code==200
    assert fake.call_count==expected


@pytest.mark.parametrize("deployment,consent,expected", [(False,True,False),(True,False,False),(True,True,True)])
def test_external_image_permission_is_independent_of_text(monkeypatch, deployment, consent, expected):
    from unittest.mock import Mock
    ocr = Mock(return_value={"status":"completed","extracted_text":"synthetic","text_available":True})
    text_provider = Mock(return_value=None)
    monkeypatch.setattr("app.api.perform_ocr", ocr)
    monkeypatch.setattr("app.api.classify_with_gemini", text_provider)
    monkeypatch.setenv("ALLOW_EXTERNAL_IMAGE_AI", str(deployment))
    monkeypatch.setenv("ALLOW_EXTERNAL_AI", "true")
    payload = dict(build_payload(), allow_external_ai=False, allow_external_image_ai=consent)
    response = client.post("/api/v1/analyze",json=payload,headers={"Authorization":"Bearer test-token"})
    assert response.status_code == 200
    assert ocr.call_args.args[-1] is expected
    text_provider.assert_not_called()


def test_documented_processing_routes_require_service_identity():
    schema = client.get("/openapi.json").json()
    for template, operations in schema["paths"].items():
        if template in {"/health", "/ready"}:
            continue
        path = template.replace("{incident_id}", "00000000-0000-4000-8000-000000000001")
        for method in operations:
            for headers in ({}, {"Authorization": "Bearer invalid"}):
                assert client.request(method, path, headers=headers).status_code in (401,403), (method, template)
