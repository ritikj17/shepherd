"""Own only the loopback processes started by this checkout."""
import json
import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / ".shepherd"
RUNTIME.mkdir(mode=0o700, exist_ok=True)
STATE = RUNTIME / "processes.json"
SERVICES = [
    ("intelligence", "services/intelligence", 8001, "/health", [".venv/bin/python", "-m", "uvicorn", "app.main:app"]),
    ("api", "services/api", 8000, "/health", [".venv/bin/python", "-m", "uvicorn", "app.main:app"]),
    ("web", "apps/web", 3000, "/", ["node", "node_modules/next/dist/bin/next", "dev"]),
]


def identity(pid):
    return subprocess.run(["ps", "-p", str(pid), "-o", "lstart="], capture_output=True, text=True).stdout.strip()


def stop(state):
    for name, (pid, started) in state.items():
        if started and identity(pid) == started and os.getpgid(pid) == pid:
            os.killpg(pid, signal.SIGTERM)
            for _ in range(80):
                if identity(pid) != started:
                    break
                time.sleep(.05)
    STATE.unlink(missing_ok=True)


def healthy(port, path):
    try:
        with urlopen(f"http://127.0.0.1:{port}{path}", timeout=3) as response:
            return response.status == 200
    except OSError:
        return False


def main():
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    if sys.argv[1] == "stop":
        stop(state)
        return
    new = {}
    try:
        for name, directory, port, path, cmd in SERVICES:
            if name in state and identity(state[name][0]) == state[name][1] and healthy(port,path):
                continue
            with socket.socket() as sock:
                if sock.connect_ex(("127.0.0.1", port)) == 0:
                    raise RuntimeError(f"Port {port} already belongs to another process.")
            host_arg = "--hostname" if name == "web" else "--host"
            options = [host_arg, "127.0.0.1", "--port", str(port)]
            if name != "web":
                options += ["--no-access-log"]
            with (RUNTIME / (name + ".log")).open("ab") as log:
                proc = subprocess.Popen(cmd + options, cwd=ROOT/directory, stdout=log, stderr=log,
                                        start_new_session=True, stdin=subprocess.DEVNULL)
            new[name] = (proc.pid, identity(proc.pid))
            for _ in range(120):
                if proc.poll() is not None:
                    raise RuntimeError(f"{name} failed to start. See .shepherd/{name}.log")
                if healthy(port,path):
                    break
                time.sleep(.5)
            else:
                raise RuntimeError(f"{name} readiness timed out.")
        STATE.write_text(json.dumps({**state, **new}))
    except BaseException:
        stop(new)
        if state:
            STATE.write_text(json.dumps(state))
        raise
    print("Web http://localhost:3000   API http://localhost:8000   Intelligence http://localhost:8001")


if __name__ == "__main__":
    main()
