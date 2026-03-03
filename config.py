import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = DATA_DIR / "uploads"
RESULTS_DIR = DATA_DIR / "results"

VMAF_MODEL = os.getenv("VMAF_MODEL", "version=vmaf_v0.6.1")
VMAF_BINARY = os.getenv("VMAF_BINARY", "vmaf")

ALLOWED_EXTENSIONS = {".mp4", ".mkv", ".webm", ".avi", ".mov", ".ts", ".flv"}
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", 10 * 1024 ** 3))  # 10 GB

TARGET_FPS = int(os.getenv("TARGET_FPS", 30))
TARGET_WIDTH = int(os.getenv("TARGET_WIDTH", 1920))
TARGET_HEIGHT = int(os.getenv("TARGET_HEIGHT", 1080))
SCALE_FLAGS = os.getenv("SCALE_FLAGS", "bicubic")
VMAF_THREADS = int(os.getenv("VMAF_THREADS", 4))

HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", 8000))

for _d in (DATA_DIR, UPLOAD_DIR, RESULTS_DIR):
    _d.mkdir(parents=True, exist_ok=True)
