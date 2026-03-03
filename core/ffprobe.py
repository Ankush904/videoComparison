from __future__ import annotations

import json
import logging
import subprocess

from .models import VideoInfo

log = logging.getLogger(__name__)


def probe_video(path: str, file_id: str, filename: str) -> VideoInfo:
    cmd = [
        "ffprobe",
        "-v", "quiet",
        "-print_format", "json",
        "-show_format",
        "-show_streams",
        path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {result.stderr}")

    data = json.loads(result.stdout)
    video_stream = next(
        (s for s in data.get("streams", []) if s.get("codec_type") == "video"),
        None,
    )
    if video_stream is None:
        raise ValueError(f"No video stream found in {filename}")

    fmt = data.get("format", {})

    fps = 0.0
    fps_str = video_stream.get("r_frame_rate", "0/1")
    try:
        num, den = map(int, fps_str.split("/"))
        fps = round(num / den, 3) if den else 0.0
    except (ValueError, ZeroDivisionError):
        pass

    return VideoInfo(
        file_id=file_id,
        filename=filename,
        codec=video_stream.get("codec_name", "unknown"),
        width=int(video_stream.get("width", 0)),
        height=int(video_stream.get("height", 0)),
        fps=fps,
        duration=float(fmt.get("duration", 0)),
        bitrate=int(fmt.get("bit_rate", 0)),
        size_bytes=int(fmt.get("size", 0)),
    )
