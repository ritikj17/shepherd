from tempfile import SpooledTemporaryFile
from uuid import uuid4

from fastapi import HTTPException
from starlette.datastructures import MutableHeaders
from starlette.responses import JSONResponse

from .limits import charge


class RequestBoundary:
    def __init__(self, app, settings):
        self.app = app
        self.settings = settings

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"]
        address = (scope.get("client") or ("unknown",))[0]
        request_id = uuid4().hex

        async def headers(message):
            if message["type"] == "http.response.start":
                h = MutableHeaders(scope=message)
                h["X-Request-ID"] = request_id
                h["Cache-Control"] = "no-store"
            await send(message)

        try:
            if path.startswith("/api/v1/relay/"):
                charge(f"relay:{scope['method']}:{address}", 60 if scope["method"] == "GET" else 15, 60, self.settings)
            elif path.startswith("/api/v1/"):
                charge(f"api:{address}", 600, 60, self.settings)
            if scope["method"] not in ("POST", "PUT", "PATCH"):
                return await self.app(scope, receive, headers)
            maximum = self.settings.max_evidence_upload_bytes + 65536 if path == "/api/v1/evidence" else 256 * 1024
            # Limit the entire stream before the multipart parser, including chunked requests.
            with SpooledTemporaryFile(max_size=256 * 1024) as body:
                count = 0
                while True:
                    message = await receive()
                    if message["type"] == "http.disconnect":
                        return
                    data = message.get("body", b"")
                    count += len(data)
                    if count > maximum:
                        raise HTTPException(413, "Request body too large.")
                    body.write(data)
                    if not message.get("more_body"):
                        break
                body.seek(0)
                async def replay():
                    chunk = body.read(65536)
                    return {"type": "http.request", "body": chunk, "more_body": body.tell() < count}
                return await self.app(scope, replay, headers)
        except HTTPException as exc:
            response = JSONResponse({"error": {"code": {429:"RATE_LIMIT_EXCEEDED",413:"PAYLOAD_TOO_LARGE"}.get(exc.status_code,"UNAVAILABLE"),
                                               "message":exc.detail,"details":{}}}, exc.status_code, headers=exc.headers)
            await response(scope,receive,headers)
