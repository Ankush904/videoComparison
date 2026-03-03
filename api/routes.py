from __future__ import annotations

import logging
import mimetypes
import os
import uuid
from pathlib import Path

import aiofiles
from fastapi import APIRouter, HTTPException, Request, UploadFile
from starlette.responses import StreamingResponse

from config import ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES, UPLOAD_DIR
from core.comparator import comparator
from core.ffprobe import probe_video
from core.models import (
    CompareRequest,
    CompareResponse,
    ComparisonJob,
    UploadResponse,
)

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api")


# ── Upload ────────────────────────────────────────────────────────────
@router.post("/upload", response_model=UploadResponse)
async def upload_video(file: UploadFile):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {ALLOWED_EXTENSIONS}")

    file_id = uuid.uuid4().hex[:12]
    safe_name = f"{file_id}{ext}"
    dest = UPLOAD_DIR / safe_name

    total = 0
    async with aiofiles.open(dest, "wb") as out:
        while chunk := await file.read(1024 * 1024):
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                os.unlink(dest)
                raise HTTPException(413, "File exceeds maximum upload size")
            await out.write(chunk)

    try:
        info = probe_video(str(dest), file_id, file.filename or safe_name)
    except Exception as exc:
        os.unlink(dest)
        raise HTTPException(422, f"Invalid video file: {exc}") from exc

    comparator.register_file(file_id, str(dest), file.filename or safe_name)

    return UploadResponse(file_id=file_id, filename=file.filename or safe_name, info=info)


# ── Compare ───────────────────────────────────────────────────────────
@router.post("/compare", response_model=CompareResponse)
async def start_comparison(body: CompareRequest):
    ref = comparator.get_file(body.reference_id)
    dist = comparator.get_file(body.distorted_id)
    if ref is None:
        raise HTTPException(404, "Reference file not found")
    if dist is None:
        raise HTTPException(404, "Distorted file not found")

    job = ComparisonJob()

    import asyncio
    asyncio.create_task(
        comparator.run(
            job,
            ref_path=ref[0], ref_id=body.reference_id, ref_name=ref[1],
            dist_path=dist[0], dist_id=body.distorted_id, dist_name=dist[1],
        )
    )

    return CompareResponse(job_id=job.id)


# ── Jobs ──────────────────────────────────────────────────────────────
@router.get("/jobs")
async def list_jobs():
    jobs = comparator.list_jobs()
    stripped = []
    for j in jobs:
        d = j.model_dump(exclude={"metrics"})
        if j.metrics:
            d["metrics_summary"] = {
                "vmaf_mean": j.metrics.vmaf_mean,
                "ssim_mean": j.metrics.ssim_mean,
                "psnr_mean": j.metrics.psnr_mean,
            }
        stripped.append(d)
    return stripped


@router.get("/jobs/{job_id}")
async def get_job(job_id: str, include_frames: bool = True):
    job = comparator.get_job(job_id)
    if job is None:
        raise HTTPException(404, "Job not found")
    if include_frames:
        return job.model_dump()
    d = job.model_dump()
    if d.get("metrics"):
        d["metrics"].pop("per_frame", None)
    return d


# ── Video streaming (range-request support) ───────────────────────────
@router.get("/videos/{file_id}")
async def stream_video(file_id: str, request: Request):
    entry = comparator.get_file(file_id)
    if entry is None:
        raise HTTPException(404, "File not found")

    file_path = Path(entry[0])
    if not file_path.is_file():
        raise HTTPException(404, "File missing from disk")

    file_size = file_path.stat().st_size
    content_type = mimetypes.guess_type(file_path.name)[0] or "video/mp4"

    range_header = request.headers.get("range")
    if range_header:
        try:
            unit, ranges = range_header.split("=", 1)
            start_str, end_str = ranges.split("-", 1)
            start = int(start_str)
            end = int(end_str) if end_str else file_size - 1
        except ValueError:
            raise HTTPException(416, "Invalid range")

        if start >= file_size or end >= file_size or start > end:
            raise HTTPException(416, "Range not satisfiable")

        length = end - start + 1

        async def ranged():
            async with aiofiles.open(file_path, "rb") as f:
                await f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = await f.read(min(65536, remaining))
                    if not chunk:
                        break
                    remaining -= len(chunk)
                    yield chunk

        return StreamingResponse(
            ranged(),
            status_code=206,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
                "Content-Type": content_type,
            },
        )

    async def full():
        async with aiofiles.open(file_path, "rb") as f:
            while chunk := await f.read(65536):
                yield chunk

    return StreamingResponse(
        full(),
        headers={
            "Accept-Ranges": "bytes",
            "Content-Length": str(file_size),
            "Content-Type": content_type,
        },
    )


# ── Health ────────────────────────────────────────────────────────────
@router.get("/health")
async def health():
    return {"status": "ok"}
