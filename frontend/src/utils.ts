import type { QualityLevel } from "./types";

/* ── DOM helpers ───────────────────────────────────────────────────── */

export function $<T extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document
): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Element not found: ${selector}`);
  return el;
}

export function $$(
  selector: string,
  root: ParentNode = document
): NodeListOf<HTMLElement> {
  return root.querySelectorAll(selector);
}

/* ── Formatters ────────────────────────────────────────────────────── */

export function formatDuration(sec: number): string {
  if (!sec) return "\u2014";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatBitrate(bps: number): string {
  if (!bps) return "\u2014";
  if (bps >= 1e6) return `${(bps / 1e6).toFixed(2)} Mbps`;
  if (bps >= 1e3) return `${(bps / 1e3).toFixed(0)} kbps`;
  return `${bps} bps`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "\u2014";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(2)} MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(0)} KB`;
  return `${bytes} B`;
}

export function formatMetric(name: string, value: number): string {
  return name === "SSIM" ? value.toFixed(6) : value.toFixed(2);
}

/* ── Quality helpers ───────────────────────────────────────────────── */

export function vmafQuality(v: number): QualityLevel {
  if (v >= 90) return "excellent";
  if (v >= 75) return "good";
  if (v >= 50) return "fair";
  return "poor";
}

export function ssimQuality(v: number): QualityLevel {
  if (v >= 0.99) return "excellent";
  if (v >= 0.95) return "good";
  if (v >= 0.9) return "fair";
  return "poor";
}

export function psnrQuality(v: number): QualityLevel {
  if (v >= 40) return "excellent";
  if (v >= 35) return "good";
  if (v >= 30) return "fair";
  return "poor";
}

const QUALITY_COLORS: Record<QualityLevel, string> = {
  excellent: "#22c55e",
  good: "#3b82f6",
  fair: "#f59e0b",
  poor: "#ef4444",
};

export function qualityColor(level: QualityLevel): string {
  return QUALITY_COLORS[level];
}
