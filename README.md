# VideoCompare

Production-grade video quality comparison tool. Upload a reference and distorted video, and get VMAF, SSIM, and PSNR metrics with per-frame analysis, interactive charts, and synchronized side-by-side playback.

## Features

- **VMAF / SSIM / PSNR** — Full quality metric suite via FFmpeg + libvmaf
- **Per-frame charts** — Interactive per-frame metric visualization (Chart.js)
- **Side-by-side playback** — Synchronized reference vs. distorted video players with seek support
- **Real-time progress** — WebSocket-based progress tracking during analysis
- **Range-request video streaming** — Efficient seeking for large files
- **History** — Browse and revisit past comparisons
- **JSON export** — Download full metric reports
- **Docker-ready** — Multi-stage build, single-command deployment

## Requirements

- Python 3.11+
- Node.js 18+ (for building the TypeScript frontend)
- FFmpeg (any build — libvmaf filter **not** required)
- libvmaf standalone binary (`brew install libvmaf` on macOS)

## Quick Start

### One command (recommended)

```bash
./run.sh
```

This single script handles everything:
1. Ensures Python 3.12 is installed via pyenv
2. Creates a `.venv` virtual environment
3. Installs Python dependencies
4. Builds the TypeScript frontend
5. Starts the server

### Manual

```bash
# Build the frontend
cd frontend && npm install && npm run build && cd ..

# Install Python deps & run
pip install -r requirements.txt
python main.py
```

Open [http://localhost:8000](http://localhost:8000) in your browser.

### Frontend Development

```bash
cd frontend
npm run dev   # watches for changes, rebuilds on save
```

### Docker

```bash
docker compose up --build
```

## Configuration

All settings can be overridden via environment variables:

| Variable | Default | Description |
|---|---|---|
| `HOST` | `0.0.0.0` | Bind address |
| `PORT` | `8000` | Bind port |
| `VMAF_BINARY` | `vmaf` | Path to standalone vmaf binary |
| `VMAF_MODEL` | `version=vmaf_v0.6.1` | VMAF model (version= or path=) |
| `TARGET_FPS` | `30` | FPS for comparison alignment |
| `TARGET_WIDTH` | `1920` | Scale width for comparison |
| `TARGET_HEIGHT` | `1080` | Scale height for comparison |
| `VMAF_THREADS` | `4` | libvmaf thread count |
| `MAX_UPLOAD_BYTES` | `10737418240` | Max upload size (10 GB) |

## API

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/upload` | Upload a video file (multipart) |
| `POST` | `/api/compare` | Start comparison `{reference_id, distorted_id}` |
| `GET` | `/api/jobs` | List all comparisons |
| `GET` | `/api/jobs/{id}` | Get comparison result |
| `GET` | `/api/videos/{file_id}` | Stream uploaded video (supports range requests) |
| `WS` | `/ws/{job_id}` | Real-time progress updates |
| `GET` | `/api/health` | Health check |

## Usage Examples

### curl

```bash
# 1. Upload reference video
curl -X POST http://localhost:8000/api/upload \
  -F 'file=@"/path/to/reference.mp4"'
# → {"file_id": "c2775d4bf149", "filename": "reference.mp4", "info": {...}}

# 2. Upload distorted video
curl -X POST http://localhost:8000/api/upload \
  -F 'file=@"/path/to/distorted.mp4"'
# → {"file_id": "946bb1981af9", "filename": "distorted.mp4", "info": {...}}

# 3. Start comparison (use file_ids from steps 1 & 2)
curl -X POST http://localhost:8000/api/compare \
  -H "Content-Type: application/json" \
  -d '{"reference_id": "c2775d4bf149", "distorted_id": "946bb1981af9"}'
# → {"job_id": "9dba64b881af"}

# 4. Poll for result (use job_id from step 3)
curl "http://localhost:8000/api/jobs/9dba64b881af"

# 5. Poll without per-frame data (lighter response)
curl "http://localhost:8000/api/jobs/9dba64b881af?include_frames=false"

# 6. List all comparisons
curl http://localhost:8000/api/jobs

# 7. Stream a video file
curl http://localhost:8000/api/videos/c2775d4bf149 --output video.mp4

# 8. Health check
curl http://localhost:8000/api/health
```

### Python (`requests`)

```python
import requests
import time

BASE = "http://localhost:8000"

# Upload reference
with open("/path/to/reference.mp4", "rb") as f:
    ref = requests.post(f"{BASE}/api/upload", files={"file": f}).json()

# Upload distorted
with open("/path/to/distorted.mp4", "rb") as f:
    dist = requests.post(f"{BASE}/api/upload", files={"file": f}).json()

# Start comparison
job = requests.post(f"{BASE}/api/compare", json={
    "reference_id": ref["file_id"],
    "distorted_id": dist["file_id"],
}).json()

# Poll until done
while True:
    result = requests.get(f"{BASE}/api/jobs/{job['job_id']}").json()
    print(f"Status: {result['status']} | Progress: {result['progress']}%")
    if result["status"] in ("completed", "failed"):
        break
    time.sleep(2)

# Print metrics
if result["status"] == "completed":
    m = result["metrics"]
    print(f"VMAF: {m['vmaf_mean']}  (min {m['vmaf_min']} / max {m['vmaf_max']})")
    print(f"SSIM: {m['ssim_mean']}")
    print(f"PSNR: {m['psnr_mean']} dB")
```

### Postman

Set an environment variable `base` = `http://localhost:8000`, then configure:

| Method | URL | Body |
|---|---|---|
| POST | `{{base}}/api/upload` | form-data — key: `file`, type: File |
| POST | `{{base}}/api/compare` | raw JSON — `{"reference_id": "...", "distorted_id": "..."}` |
| GET | `{{base}}/api/jobs/{{job_id}}` | — |
| GET | `{{base}}/api/jobs` | — |
| GET | `{{base}}/api/videos/{{file_id}}` | — |
| GET | `{{base}}/api/health` | — |

## Architecture

```
main.py                FastAPI app + WebSocket handler
config.py              Environment-driven configuration
core/
  models.py            Pydantic data models
  ffprobe.py           Video metadata extraction
  comparator.py        Async comparison engine with progress tracking
api/
  routes.py            REST endpoints + video streaming
frontend/
  tsconfig.json        TypeScript configuration
  package.json         esbuild + chart.js
  src/
    types.ts           Shared type definitions
    state.ts           Application state
    api.ts             REST / WebSocket client
    utils.ts           DOM helpers & formatters
    upload.ts          Drag-and-drop upload zones
    player.ts          Synchronized side-by-side video playback
    chart.ts           Per-frame quality metric charts (Chart.js)
    results.ts         Results view rendering
    history.ts         Comparison history view
    app.ts             Entry point — navigation & orchestration
static/
  index.html           Single-page frontend shell
  css/styles.css       Dark-themed responsive UI
  js/app.js            Bundled output (built from frontend/src)
```
