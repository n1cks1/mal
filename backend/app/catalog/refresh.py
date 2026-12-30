import logging
from datetime import UTC, datetime
from threading import Event
from time import monotonic, sleep

from fastapi import HTTPException
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.catalog import service
from app.catalog.models import AnimeBase
from app.catalog.schema import AnimeSearchResult
from app.db import SessionLocal
from app.integrations import shikimori
from app.integrations.limits import redis
from app.watchlist.models import WatchEntryBase

logger = logging.getLogger(__name__)
QUEUE = "mal:anime:queue"
ACTIVE = "mal:anime:active"
CACHE = "mal:anime:summary:"
FAILED = "mal:anime:failed:"

# A lease returns abandoned work to the queue after a worker crash.
_CLAIM = """
if redis.call('EXISTS', 'mal:shikimori:cooldown') == 1 then
    return {}
end
local now = tonumber(redis.call('TIME')[1])
for _, id in ipairs(redis.call('ZRANGEBYSCORE', KEYS[2], '-inf', now)) do
    redis.call('ZREM', KEYS[2], id)
    redis.call('ZADD', KEYS[1], 'NX', now, id)
end
local ids = redis.call('ZRANGE', KEYS[1], 0, 49, 'WITHSCORES')
for i = 1, #ids, 2 do
    local id = ids[i]
    redis.call('ZREM', KEYS[1], id)
    redis.call('ZADD', KEYS[2], now + 60, id)
end
return ids
"""

_ENQUEUE = """
local now = redis.call('TIME')
local score = now[1] + now[2] / 1000000
local pending = 0
for i = 1, #ARGV, 2 do
    local id = ARGV[i]
    if redis.call('ZSCORE', KEYS[2], id) then
        pending = pending + 1
    elseif redis.call('EXISTS', KEYS[3] .. id) == 0 then
        pending = pending + 1
        local priority = tonumber(ARGV[i + 1])
        -- Lower scores run first. A newer status outranks older statuses,
        -- and a requested episode outranks any status.
        if priority == 0 then
            redis.call('ZADD', KEYS[1], 'NX', score, id)
        else
            redis.call('ZADD', KEYS[1], 'LT', -score - priority * 10000000000, id)
        end
        redis.call('DEL', KEYS[4] .. id)
    end
end
return pending
"""


def enqueue(priorities: dict[str, int]) -> int:
    if not priorities:
        return 0
    args = [value for pair in priorities.items() for value in pair]
    return redis.eval(_ENQUEUE, 4, QUEUE, ACTIVE, CACHE, FAILED, *args)


def schedule(session: Session, user_id: int, status: str | None = None) -> int:
    rows = session.execute(
        select(AnimeBase, WatchEntryBase.status)
        .join(WatchEntryBase, WatchEntryBase.anime_id == AnimeBase.id)
        .where(WatchEntryBase.user_id == user_id, AnimeBase.source == service.SOURCE)
    )
    priorities = {
        anime.external_id: int(entry_status == status)
        for anime, entry_status in rows
        if not anime.poster_url or service.needs_refresh(anime)
    }
    if not priorities:
        return 0
    try:
        if status is not None:
            return enqueue(priorities)
        with redis.pipeline() as pipe:
            queued, active = pipe.zmscore(QUEUE, priorities).zmscore(ACTIVE, priorities).execute()
        return sum(a is not None or b is not None for a, b in zip(queued, active))
    except RedisError:
        return 0


def check_episode(external_id: str) -> AnimeSearchResult:
    try:
        enqueue({external_id: 2})
        deadline = monotonic() + 10
        while monotonic() < deadline:
            cached = redis.get(CACHE + external_id)
            if cached:
                return AnimeSearchResult.model_validate_json(cached)
            if redis.exists(FAILED + external_id):
                break
            sleep(0.15)
    except RedisError as exc:
        raise HTTPException(503, "Проверка серий временно недоступна. Повторите позже.") from exc
    raise HTTPException(504, "Не удалось проверить выход серии. Повторите позже.")


def process_batch() -> bool:
    claimed = redis.eval(_CLAIM, 2, QUEUE, ACTIVE)
    if not claimed:
        return False
    ids = claimed[::2]
    started = datetime.now(UTC)
    summaries = {}
    try:
        raw = shikimori.get_anime_batch(ids)
        if not isinstance(raw, list):
            raise ValueError("Invalid Shikimori response")
        for item in raw:
            try:
                summary = service.parse_summary(item)
            except (ValueError, KeyError, TypeError, AttributeError):
                continue
            if summary.external_id in ids:
                summaries[summary.external_id] = summary
        with SessionLocal() as session:
            for summary in summaries.values():
                service.update_summary(session, summary, started)
            session.commit()
    except HTTPException as exc:
        if exc.status_code == 429:
            with redis.pipeline() as pipe:
                pipe.zrem(ACTIVE, *ids)
                pipe.zadd(QUEUE, dict(zip(ids, claimed[1::2])), nx=True)
                pipe.execute()
            return False
        summaries.clear()
    except Exception:
        logger.exception("Failed to refresh anime")
        summaries.clear()
    with redis.pipeline() as pipe:
        for id in ids:
            if id in summaries:
                pipe.set(CACHE + id, summaries[id].model_dump_json(), ex=3600)
            else:
                pipe.set(FAILED + id, "1", ex=30)
        pipe.zrem(ACTIVE, *ids)
        pipe.execute()
    return True


def run(stop: Event):
    while not stop.is_set():
        try:
            if process_batch():
                continue
        except RedisError:
            stop.wait(5)
        stop.wait(0.5)
