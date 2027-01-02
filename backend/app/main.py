from contextlib import asynccontextmanager
from threading import Event, Thread

from fastapi import FastAPI
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles

from app.auth.router import router as auth_router
from app.catalog import refresh
from app.catalog.router import router as catalog_router
from app.config import settings
from app.users.router import router as users_router
from app.watchlist.router import router as watchlist_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = Event()
    worker = Thread(target=refresh.run, args=(stop,), daemon=True)
    worker.start()
    try:
        yield
    finally:
        stop.set()
        worker.join(timeout=2)


app = FastAPI(title="mal", lifespan=lifespan)


@app.get("/healthz", response_class=PlainTextResponse, include_in_schema=False)
async def healthz():
    return PlainTextResponse("ok", headers={"Cache-Control": "no-store"})


app.include_router(auth_router)
app.include_router(watchlist_router)
app.include_router(users_router)
app.include_router(catalog_router)

avatar_directory = settings.media_dir / "avatars"
avatar_directory.mkdir(parents=True, exist_ok=True)

app.mount(
    "/media/avatars",
    StaticFiles(directory=avatar_directory),
    name="avatars",
)
