from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field  # pyright: ignore[reportMissingImports]


class JobStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class VideoInfo(BaseModel):
    file_id: str
    filename: str
    codec: str = ""
    width: int = 0
    height: int = 0
    fps: float = 0.0
    duration: float = 0.0
    bitrate: int = 0
    size_bytes: int = 0


class FrameMetric(BaseModel):
    frame_num: int
    vmaf: float
    ssim: float
    psnr: float


class QualityMetrics(BaseModel):
    vmaf_mean: float = 0.0
    vmaf_min: float = 0.0
    vmaf_max: float = 0.0
    vmaf_harmonic_mean: float = 0.0
    ssim_mean: float = 0.0
    ssim_min: float = 0.0
    ssim_max: float = 0.0
    psnr_mean: float = 0.0
    psnr_min: float = 0.0
    psnr_max: float = 0.0
    per_frame: list[FrameMetric] = Field(default_factory=list)


class ComparisonJob(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:12])
    status: JobStatus = JobStatus.PENDING
    progress: float = 0.0
    reference: Optional[VideoInfo] = None
    distorted: Optional[VideoInfo] = None
    metrics: Optional[QualityMetrics] = None
    error: Optional[str] = None
    created_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    completed_at: Optional[str] = None


class UploadResponse(BaseModel):
    file_id: str
    filename: str
    info: VideoInfo


class CompareRequest(BaseModel):
    reference_id: str
    distorted_id: str


class CompareResponse(BaseModel):
    job_id: str
