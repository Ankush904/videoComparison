export interface VideoInfo {
  file_id: string;
  filename: string;
  codec: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  bitrate: number;
  size_bytes: number;
}

export interface FrameMetric {
  frame_num: number;
  vmaf: number;
  ssim: number;
  psnr: number;
}

export interface QualityMetrics {
  vmaf_mean: number;
  vmaf_min: number;
  vmaf_max: number;
  vmaf_harmonic_mean: number;
  ssim_mean: number;
  ssim_min: number;
  ssim_max: number;
  psnr_mean: number;
  psnr_min: number;
  psnr_max: number;
  per_frame: FrameMetric[];
}

export interface ComparisonJob {
  id: string;
  status: "pending" | "processing" | "completed" | "failed";
  progress: number;
  reference: VideoInfo | null;
  distorted: VideoInfo | null;
  metrics: QualityMetrics | null;
  error: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface UploadResponse {
  file_id: string;
  filename: string;
  info: VideoInfo;
}

export interface CompareResponse {
  job_id: string;
}

export interface WsMessage {
  job_id: string;
  status: string;
  progress: number;
  result?: ComparisonJob;
  error?: string;
}

export interface JobSummary {
  id: string;
  status: string;
  progress: number;
  reference: VideoInfo | null;
  distorted: VideoInfo | null;
  error: string | null;
  created_at: string;
  completed_at: string | null;
  metrics_summary?: {
    vmaf_mean: number;
    ssim_mean: number;
    psnr_mean: number;
  };
}

export type MetricKey = "vmaf" | "ssim" | "psnr";
export type QualityLevel = "excellent" | "good" | "fair" | "poor";
