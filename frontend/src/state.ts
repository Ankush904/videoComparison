import type { ComparisonJob, MetricKey, VideoInfo } from "./types";

export interface AppState {
  refId: string | null;
  distId: string | null;
  refInfo: VideoInfo | null;
  distInfo: VideoInfo | null;
  currentJob: ComparisonJob | null;
  activeMetric: MetricKey;
}

export const state: AppState = {
  refId: null,
  distId: null,
  refInfo: null,
  distInfo: null,
  currentJob: null,
  activeMetric: "vmaf",
};
