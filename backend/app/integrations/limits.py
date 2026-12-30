from collections import deque
from threading import Lock
from time import monotonic
from uuid import uuid4

from fastapi import HTTPException
from redis import Redis
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from redis.retry import Retry

from app.config import settings

redis = Redis.from_url(
    settings.redis_url, decode_responses=True, socket_timeout=1, socket_connect_timeout=1,
    retry=Retry(NoBackoff(), 0),
)

# Reserve both windows atomically using the Redis clock shared by all workers.
_RESERVE = """
if redis.call('EXISTS', 'mal:shikimori:cooldown') == 1 then
    return 0
end
local now = redis.call('TIME')
local ms = now[1] * 1000 + math.floor(now[2] / 1000)
for i, key in ipairs(KEYS) do
    redis.call('ZREMRANGEBYSCORE', key, '-inf', ms - 60000)
    if redis.call('ZCARD', key) >= 90 or redis.call('ZCOUNT', key, ms - 999, '+inf') >= 5 then
        return 0
    end
    if i == 2 and (redis.call('ZCARD', key) >= 60 or redis.call('ZCOUNT', key, ms - 999, '+inf') >= 3) then
        return 0
    end
end
for _, key in ipairs(KEYS) do
    redis.call('ZADD', key, ms, ARGV[1])
    redis.call('EXPIRE', key, 60)
end
return 1
"""


_requests: deque[float] = deque()
_lock = Lock()


def _reserve_local() -> None:
    with _lock:
        now = monotonic()
        while _requests and now - _requests[0] >= 60:
            _requests.popleft()
        if len(_requests) >= 90 or (len(_requests) >= 5 and now - _requests[-5] < 1):
            raise HTTPException(429, "Слишком много запросов к Shikimori. Повторите позже.")
        _requests.append(now)


def pause_requests():
    try:
        redis.set("mal:shikimori:cooldown", "1", ex=60)
    except RedisError:
        pass


def reserve_request(background: bool = False):
    keys = ['mal:requests']
    if background:
        keys.append('mal:background')
    try:
        if redis.eval(_RESERVE, len(keys), *keys, uuid4().hex):
            return
    except RedisError:
        if background:
            raise
        return _reserve_local()
    raise HTTPException(429, "Слишком много запросов к Shikimori. Повторите позже.")
