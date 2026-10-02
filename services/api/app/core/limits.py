"""Fixed-window request and provider quotas with a single-process demo fallback."""
import math
import time
from collections import Counter
from functools import lru_cache
from threading import Lock

from fastapi import HTTPException
from redis import Redis, RedisError

from app.core.config import get_settings

_lock = Lock()
_windows = {}
_SCRIPT = """local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n"""


@lru_cache(maxsize=4)
def connection(url):
    return Redis.from_url(url, socket_connect_timeout=1, socket_timeout=1)


def charge(key, maximum, period, settings=None):
    settings = settings or get_settings()
    now = time.time()
    window = int(now // period)
    retry = max(1, math.ceil((window + 1) * period - now))
    if settings.redis_url:
        try:
            n = connection(settings.redis_url).eval(_SCRIPT, 1, f"shepherd:{window}:{period}:{key}", retry+1)
        except RedisError:
            raise HTTPException(503, "Quota service unavailable.") from None
    elif settings.app_env in {"development", "test"}:
        with _lock:
            previous, counts = _windows.get(period, (window, Counter()))
            if previous != window:
                counts = Counter()
            counts[key] += 1
            n = counts[key]
            _windows[period] = (window, counts)
    else:
        raise HTTPException(503, "Configure shared quotas before serving traffic.")
    if n > maximum:
        raise HTTPException(429, "Request limit reached.", headers={"Retry-After": str(retry)})
