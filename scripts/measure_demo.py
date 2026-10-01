"""Small synthetic localhost latency sample with warm connections and sequential requests."""
import io
import math
import statistics
import time
from datetime import datetime, timezone
from uuid import uuid4

import httpx
from PIL import Image


def measure(label, operation, count=12):
    samples = []
    for _ in range(count):
        started = time.perf_counter()
        operation().raise_for_status()
        samples.append((time.perf_counter() - started) * 1000)
    print(f"{label}: n={count} median={statistics.median(samples):.1f}ms "
          f"p95={sorted(samples)[math.ceil(.95 * count) - 1]:.1f}ms")


if __name__ == "__main__":
    with httpx.Client(base_url="http://127.0.0.1:8000", timeout=45) as client:
        if not client.get("/ready").json().get("synthetic_demo"):
            raise SystemExit("Requires the synthetic local demo.")
        client.headers["Authorization"] = "Bearer mock-user-" + uuid4().hex
        prefix = "/api/v1"
        result = client.post(prefix + "/incidents", json={"title":"Latency fixture","description":"Synthetic example",
            "category":"other","occurred_at":datetime.now(timezone.utc).isoformat()})
        result.raise_for_status()
        incident = result.json()["id"]
        image = io.BytesIO()
        Image.new("RGB", (64, 64), "white").save(image, "PNG")
        measure("Relay read", lambda: client.get(prefix + "/relay/demo-rescue"))
        measure("Text analysis", lambda: client.post(f"{prefix}/incidents/{incident}/analysis", json={"evidence_ids":[]}))
        measure("PNG upload", lambda: client.post(prefix + "/evidence", data={"incident_id":incident},
                files={"file":("sample.png", image.getvalue(),"image/png")}))
