import {
  CategoryScale,
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import type { TooltipItem } from "chart.js";
import type { FrameMetric, MetricKey } from "./types";
import { $ } from "./utils";

Chart.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  LineController,
  Filler,
  Tooltip
);

const MAX_POINTS = 2000;

const COLORS: Record<MetricKey, string> = {
  vmaf: "#3b82f6",
  ssim: "#22c55e",
  psnr: "#f59e0b",
};

let instance: Chart<"line"> | null = null;

export function renderChart(frames: FrameMetric[], metric: MetricKey): void {
  if (instance) instance.destroy();

  const canvas = $<HTMLCanvasElement>("#metrics-chart");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const step = frames.length > MAX_POINTS ? Math.ceil(frames.length / MAX_POINTS) : 1;
  const labels: number[] = [];
  const values: number[] = [];

  for (let i = 0; i < frames.length; i += step) {
    labels.push(frames[i].frame_num);
    values.push(frames[i][metric]);
  }

  const color = COLORS[metric];

  instance = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: metric.toUpperCase(),
          data: values,
          borderColor: color,
          backgroundColor: color + "18",
          fill: true,
          pointRadius: 0,
          borderWidth: 1.5,
          tension: 0.2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#1e293b",
          titleColor: "#e2e8f0",
          bodyColor: "#94a3b8",
          borderColor: "#334155",
          borderWidth: 1,
          padding: 10,
          callbacks: {
            title: (items: TooltipItem<"line">[]) => `Frame ${items[0].label}`,
            label: (item: TooltipItem<"line">) =>
              `${metric.toUpperCase()}: ${(item.parsed.y ?? 0).toFixed(4)}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: "Frame", color: "#64748b" },
          ticks: { color: "#64748b", maxTicksLimit: 20 },
          grid: { color: "#1e293b" },
        },
        y: {
          title: { display: true, text: metric.toUpperCase(), color: "#64748b" },
          ticks: { color: "#64748b" },
          grid: { color: "#1e293b" },
        },
      },
    },
  });
}

export function destroyChart(): void {
  if (instance) {
    instance.destroy();
    instance = null;
  }
}
