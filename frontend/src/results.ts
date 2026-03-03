import type { ComparisonJob, MetricKey, QualityMetrics, VideoInfo } from "./types";
import { renderChart } from "./chart";
import { setupPlayers } from "./player";
import { state } from "./state";
import {
  $,
  formatBitrate,
  formatBytes,
  formatDuration,
  formatMetric,
  psnrQuality,
  qualityColor,
  ssimQuality,
  vmafQuality,
} from "./utils";

/* ── Metric cards ──────────────────────────────────────────────────── */

interface MetricCard {
  name: string;
  value: number;
  min: number;
  max: number;
  quality: string;
}

function buildCards(m: QualityMetrics): MetricCard[] {
  return [
    { name: "VMAF", value: m.vmaf_mean, min: m.vmaf_min, max: m.vmaf_max, quality: vmafQuality(m.vmaf_mean) },
    { name: "SSIM", value: m.ssim_mean, min: m.ssim_min, max: m.ssim_max, quality: ssimQuality(m.ssim_mean) },
    { name: "PSNR", value: m.psnr_mean, min: m.psnr_min, max: m.psnr_max, quality: psnrQuality(m.psnr_mean) },
  ];
}

function renderMetricCards(m: QualityMetrics): void {
  const grid = $("#metrics-grid");
  grid.innerHTML = buildCards(m)
    .map(
      (c) => `
      <div class="metric-card">
        <div class="metric-name">${c.name}</div>
        <div class="metric-value" style="color:${qualityColor(c.quality as never)}">${formatMetric(c.name, c.value)}</div>
        <div class="metric-range">Min ${formatMetric(c.name, c.min)} \u00b7 Max ${formatMetric(c.name, c.max)}</div>
        <span class="quality-badge ${c.quality}">${c.quality}</span>
      </div>`
    )
    .join("");
}

/* ── Info table ────────────────────────────────────────────────────── */

function renderInfoTable(ref: VideoInfo, dist: VideoInfo): void {
  const rows: [string, string | number, string | number][] = [
    ["Filename", ref.filename, dist.filename],
    ["Codec", ref.codec, dist.codec],
    ["Resolution", `${ref.width}\u00d7${ref.height}`, `${dist.width}\u00d7${dist.height}`],
    ["FPS", ref.fps, dist.fps],
    ["Duration", formatDuration(ref.duration), formatDuration(dist.duration)],
    ["Bitrate", formatBitrate(ref.bitrate), formatBitrate(dist.bitrate)],
    ["File Size", formatBytes(ref.size_bytes), formatBytes(dist.size_bytes)],
  ];

  const tbody = $<HTMLTableSectionElement>("#info-table tbody");
  tbody.innerHTML = rows
    .map(
      ([label, a, b]) =>
        `<tr><td><strong>${label}</strong></td><td>${a}</td><td>${b}</td></tr>`
    )
    .join("");
}

/* ── Chart tab wiring ──────────────────────────────────────────────── */

export function initChartTabs(): void {
  document.querySelectorAll<HTMLButtonElement>(".chart-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document
        .querySelectorAll(".chart-tab")
        .forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      const metric = tab.dataset.metric as MetricKey;
      state.activeMetric = metric;

      if (state.currentJob?.metrics?.per_frame) {
        renderChart(state.currentJob.metrics.per_frame, metric);
      }
    });
  });
}

/* ── Export ─────────────────────────────────────────────────────────── */

export function initExport(): void {
  $("#export-btn").addEventListener("click", () => {
    const job = state.currentJob;
    if (!job) return;

    const blob = new Blob([JSON.stringify(job, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `comparison-${job.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

/* ── Show results ──────────────────────────────────────────────────── */

export function showResults(job: ComparisonJob): void {
  const m = job.metrics;
  if (!m) return;

  renderMetricCards(m);

  if (job.reference && job.distorted) {
    renderInfoTable(job.reference, job.distorted);
  }

  setupPlayers(job.reference?.file_id, job.distorted?.file_id);
  renderChart(m.per_frame, state.activeMetric);
}
