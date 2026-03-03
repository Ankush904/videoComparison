from __future__ import annotations

import asyncio
import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from api.routes import router as api_router
from config import BASE_DIR, HOST, PORT
from core.comparator import comparator
from core.models import ComparisonJob

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)
log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    comparator.load_persisted()
    log.info("loaded %d persisted comparison(s)", len(comparator.list_jobs()))
    yield
    log.info("shutting down")


app = FastAPI(
    title="VideoCompare",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


# ── WebSocket for real-time job progress ──────────────────────────────
@app.websocket("/ws/{job_id}")
async def ws_progress(ws: WebSocket, job_id: str):
    await ws.accept()
    queue: asyncio.Queue[dict] = asyncio.Queue()

    async def on_progress(job: ComparisonJob):
        payload = {
            "job_id": job.id,
            "status": job.status.value,
            "progress": job.progress,
        }
        if job.status == "completed":
            payload["result"] = job.model_dump()
        elif job.status == "failed":
            payload["error"] = job.error
        await queue.put(payload)

    comparator.subscribe(job_id, on_progress)
    try:
        job = comparator.get_job(job_id)
        if job and job.status in ("completed", "failed"):
            payload = {
                "job_id": job.id,
                "status": job.status.value,
                "progress": job.progress,
            }
            if job.status == "completed":
                payload["result"] = job.model_dump()
            elif job.status == "failed":
                payload["error"] = job.error
            await ws.send_text(json.dumps(payload))
            return

        while True:
            msg = await queue.get()
            await ws.send_text(json.dumps(msg))
            if msg["status"] in ("completed", "failed"):
                break
    except WebSocketDisconnect:
        pass
    finally:
        comparator.unsubscribe(job_id, on_progress)


# ── Serve frontend ────────────────────────────────────────────────────
app.mount("/", StaticFiles(directory=str(BASE_DIR / "static"), html=True), name="static")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=HOST, port=PORT, reload=True)
