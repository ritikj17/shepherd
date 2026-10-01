"""Seed or smoke-test a local, explicitly mock-only stack."""
import sys
from pathlib import Path
from uuid import uuid4
import httpx
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"services/api"))
from app.demo_seed import exercise


def main():
    for url in ["http://127.0.0.1:8000/health","http://127.0.0.1:8001/health","http://127.0.0.1:3000/"]:
        httpx.get(url,timeout=45).raise_for_status()
    if not httpx.get("http://127.0.0.1:8000/ready").json().get("synthetic_demo"):
        raise SystemExit("Synthetic fixtures require local mock authentication, notifications and referrals.")
    print("PASS All three services respond")
    smoke = "--smoke" in sys.argv
    token = "mock-user-" + (uuid4().hex if smoke else "demo")
    with httpx.Client(base_url="http://127.0.0.1:8000/api/v1",timeout=45,headers={"Authorization":"Bearer "+token}) as client:
        exercise(client,smoke=smoke,progress=lambda name:print("PASS",name,flush=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("FAIL",exc,file=sys.stderr)
        raise
