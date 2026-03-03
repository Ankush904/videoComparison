import type {
  CompareResponse,
  ComparisonJob,
  JobSummary,
  UploadResponse,
} from "./types";

const API = "/api";

export async function uploadVideo(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API}/upload`, { method: "POST", body: form });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Upload failed" }));
    throw new Error(body.detail ?? "Upload failed");
  }
  return res.json();
}

export async function startComparison(
  referenceId: string,
  distortedId: string
): Promise<CompareResponse> {
  const res = await fetch(`${API}/compare`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      reference_id: referenceId,
      distorted_id: distortedId,
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Compare failed" }));
    throw new Error(body.detail ?? "Failed to start comparison");
  }
  return res.json();
}

export async function fetchJob(
  jobId: string,
  includeFrames = true
): Promise<ComparisonJob> {
  const res = await fetch(
    `${API}/jobs/${jobId}?include_frames=${includeFrames}`
  );
  if (!res.ok) throw new Error("Failed to load job");
  return res.json();
}

export async function fetchJobs(): Promise<JobSummary[]> {
  const res = await fetch(`${API}/jobs`);
  if (!res.ok) throw new Error("Failed to load history");
  return res.json();
}

export function videoUrl(fileId: string): string {
  return `${API}/videos/${fileId}`;
}

export function createJobSocket(jobId: string): WebSocket {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  return new WebSocket(`${proto}//${location.host}/ws/${jobId}`);
}
