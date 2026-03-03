from __future__ import annotations

import asyncio
import json
import logging
import os
import tempfile
from datetime import datetime, timezone
from typing import Callable, Optional

from config import (
    RESULTS_DIR,
    SCALE_FLAGS,
    TARGET_FPS,
    TARGET_HEIGHT,
    TARGET_WIDTH,
    VMAF_BINARY,
    VMAF_MODEL,
    VMAF_THREADS,
)

from .ffprobe import probe_video
from .models import (
    ComparisonJob,
    FrameMetric,
    JobStatus,
    QualityMetrics,
)

log = logging.getLogger(__name__)

ProgressCallback = Callable[[ComparisonJob], None]


class VideoComparator:
    def __init__(self) -> None:
        self._jobs: dict[str, ComparisonJob] = {}
        self._uploaded_files: dict[str, tuple[str, str]] = {}  # file_id -> (path, filename)
        self._callbacks: dict[str, list[ProgressCallback]] = {}

    # ------------------------------------------------------------------
    # File registry
    # ------------------------------------------------------------------
    def register_file(self, file_id: str, path: str, filename: str) -> None:
        self._uploaded_files[file_id] = (path, filename)

    def get_file(self, file_id: str) -> Optional[tuple[str, str]]:
        return self._uploaded_files.get(file_id)

    # ------------------------------------------------------------------
    # Job registry
    # ------------------------------------------------------------------
    def get_job(self, job_id: str) -> Optional[ComparisonJob]:
        return self._jobs.get(job_id)

    def list_jobs(self) -> list[ComparisonJob]:
        return sorted(self._jobs.values(), key=lambda j: j.created_at, reverse=True)

    # ------------------------------------------------------------------
    # Progress notifications
    # ------------------------------------------------------------------
    def subscribe(self, job_id: str, cb: ProgressCallback) -> None:
        self._callbacks.setdefault(job_id, []).append(cb)

    def unsubscribe(self, job_id: str, cb: ProgressCallback) -> None:
        cbs = self._callbacks.get(job_id, [])
        self._callbacks[job_id] = [c for c in cbs if c is not cb]

    async def _notify(self, job: ComparisonJob) -> None:
        for cb in self._callbacks.get(job.id, []):
            try:
                await cb(job)
            except Exception:
                log.debug("progress callback error", exc_info=True)

    # ------------------------------------------------------------------
    # Main comparison pipeline
    # ------------------------------------------------------------------
    async def run(
        self,
        job: ComparisonJob,
        ref_path: str,
        ref_id: str,
        ref_name: str,
        dist_path: str,
        dist_id: str,
        dist_name: str,
    ) -> ComparisonJob:
        self._jobs[job.id] = job

        try:
            job.status = JobStatus.PROCESSING
            job.progress = 5.0
            await self._notify(job)

            log.info("[%s] probing reference: %s", job.id, ref_name)
            job.reference = await asyncio.to_thread(probe_video, ref_path, ref_id, ref_name)
            job.progress = 10.0
            await self._notify(job)

            log.info("[%s] probing distorted: %s", job.id, dist_name)
            job.distorted = await asyncio.to_thread(probe_video, dist_path, dist_id, dist_name)
            job.progress = 15.0
            await self._notify(job)

            log.info("[%s] running VMAF / SSIM / PSNR analysis", job.id)
            job.metrics = await self._analyse(job, ref_path, dist_path)

            job.status = JobStatus.COMPLETED
            job.progress = 100.0
            job.completed_at = datetime.now(timezone.utc).isoformat()
            self._persist(job)
            log.info("[%s] comparison finished", job.id)

        except Exception as exc:
            log.error("[%s] comparison failed: %s", job.id, exc)
            job.status = JobStatus.FAILED
            job.error = str(exc)
            job.completed_at = datetime.now(timezone.utc).isoformat()

        await self._notify(job)
        return job

    # ------------------------------------------------------------------
    # Quality analysis via named pipes + standalone vmaf binary
    # ------------------------------------------------------------------
    async def _analyse(
        self, job: ComparisonJob, ref_path: str, dist_path: str
    ) -> QualityMetrics:
        with tempfile.TemporaryDirectory() as tmp:
            ref_pipe = os.path.join(tmp, "ref.y4m")
            dist_pipe = os.path.join(tmp, "dist.y4m")
            os.mkfifo(ref_pipe)
            os.mkfifo(dist_pipe)

            log_path = os.path.join(tmp, "vmaf.json")
            vf = (
                f"fps={TARGET_FPS},"
                f"scale={TARGET_WIDTH}:{TARGET_HEIGHT}:flags={SCALE_FLAGS},"
                f"setpts=PTS-STARTPTS"
            )

            ref_proc = await asyncio.create_subprocess_exec(
                "ffmpeg", "-y", "-i", ref_path,
                "-vf", vf, "-pix_fmt", "yuv420p",
                "-f", "yuv4mpegpipe", "-strict", "-1",
                ref_pipe,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.PIPE,
            )

            dist_proc = await asyncio.create_subprocess_exec(
                "ffmpeg", "-y", "-i", dist_path,
                "-vf", vf, "-pix_fmt", "yuv420p",
                "-f", "yuv4mpegpipe", "-strict", "-1",
                dist_pipe,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.PIPE,
            )

            vmaf_proc = await asyncio.create_subprocess_exec(
                VMAF_BINARY,
                "-r", ref_pipe,
                "-d", dist_pipe,
                "--model", VMAF_MODEL,
                "--feature", "psnr",
                "--feature", "float_ssim",
                "--json",
                "-o", log_path,
                "--threads", str(VMAF_THREADS),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )

            total_dur = job.reference.duration if job.reference else 0

            async def _track_decode_progress(proc: asyncio.subprocess.Process) -> None:
                buf = b""
                while True:
                    chunk = await proc.stderr.read(4096)
                    if not chunk:
                        break
                    buf += chunk
                    lines = buf.replace(b"\r", b"\n").split(b"\n")
                    buf = lines[-1]
                    for raw in lines[:-1]:
                        self._parse_ffmpeg_progress(raw, job, total_dur)
                        await self._notify(job)

            await asyncio.gather(
                _track_decode_progress(ref_proc),
                dist_proc.wait(),
                vmaf_proc.wait(),
            )
            await ref_proc.wait()

            if vmaf_proc.returncode != 0:
                stderr = await vmaf_proc.stderr.read()
                raise RuntimeError(
                    f"vmaf exited with code {vmaf_proc.returncode}: "
                    f"{stderr.decode(errors='replace')}"
                )

            with open(log_path) as fh:
                data = json.load(fh)

            return self._parse_vmaf_log(data)

    # ------------------------------------------------------------------
    @staticmethod
    def _parse_ffmpeg_progress(
        line: bytes, job: ComparisonJob, total_dur: float
    ) -> None:
        if total_dur <= 0:
            return
        text = line.decode("utf-8", errors="replace")
        if "time=" not in text:
            return
        try:
            time_str = text.split("time=")[1].split()[0]
            h, m, s = time_str.split(":")
            seconds = float(h) * 3600 + float(m) * 60 + float(s)
            pct = min(95.0, 15.0 + (seconds / total_dur) * 80.0)
            job.progress = round(pct, 1)
        except (IndexError, ValueError):
            pass

    # ------------------------------------------------------------------
    @staticmethod
    def _parse_vmaf_log(data: dict) -> QualityMetrics:
        pooled = data.get("pooled_metrics", {})
        frames_raw = data.get("frames", [])

        per_frame: list[FrameMetric] = []
        for fr in frames_raw:
            m = fr.get("metrics", {})
            per_frame.append(
                FrameMetric(
                    frame_num=fr.get("frameNum", 0),
                    vmaf=round(m.get("vmaf", 0), 4),
                    ssim=round(m.get("float_ssim", m.get("ssim", 0)), 6),
                    psnr=round(m.get("psnr_y", m.get("psnr", 0)), 4),
                )
            )

        def _pool(key: str) -> dict:
            val = pooled.get(key, {})
            if isinstance(val, dict):
                return val
            return {}

        vmaf_pool = _pool("vmaf")
        ssim_pool = _pool("float_ssim") or _pool("ssim")
        psnr_pool = _pool("psnr_y") or _pool("psnr")

        vmaf_vals = [f.vmaf for f in per_frame] or [0]
        ssim_vals = [f.ssim for f in per_frame] or [0]
        psnr_vals = [f.psnr for f in per_frame] or [0]

        return QualityMetrics(
            vmaf_mean=round(vmaf_pool.get("mean", 0), 4),
            vmaf_min=round(vmaf_pool.get("min", min(vmaf_vals)), 4),
            vmaf_max=round(vmaf_pool.get("max", max(vmaf_vals)), 4),
            vmaf_harmonic_mean=round(vmaf_pool.get("harmonic_mean", 0), 4),
            ssim_mean=round(ssim_pool.get("mean", 0), 6),
            ssim_min=round(ssim_pool.get("min", min(ssim_vals)), 6),
            ssim_max=round(ssim_pool.get("max", max(ssim_vals)), 6),
            psnr_mean=round(psnr_pool.get("mean", 0), 4),
            psnr_min=round(psnr_pool.get("min", min(psnr_vals)), 4),
            psnr_max=round(psnr_pool.get("max", max(psnr_vals)), 4),
            per_frame=per_frame,
        )

    # ------------------------------------------------------------------
    def _persist(self, job: ComparisonJob) -> None:
        path = RESULTS_DIR / f"{job.id}.json"
        with open(path, "w") as fh:
            fh.write(job.model_dump_json(indent=2))

    def load_persisted(self) -> None:
        for p in RESULTS_DIR.glob("*.json"):
            try:
                job = ComparisonJob.model_validate_json(p.read_text())
                self._jobs[job.id] = job
            except Exception:
                log.warning("failed to load %s", p, exc_info=True)


comparator = VideoComparator()
