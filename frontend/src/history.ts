import { fetchJob, fetchJobs } from "./api";
import type { ComparisonJob } from "./types";
import { $ } from "./utils";

type JobOpenCallback = (job: ComparisonJob) => void;

export function initHistory(onOpen: JobOpenCallback): void {
  loadHistory(onOpen);
}

export async function loadHistory(onOpen: JobOpenCallback): Promise<void> {
  const list = $("#history-list");

  try {
    const jobs = await fetchJobs();

    if (!jobs.length) {
      list.innerHTML = '<p class="empty-state">No comparisons yet.</p>';
      return;
    }

    list.innerHTML = jobs
      .map((j) => {
        const ref = j.reference?.filename ?? "\u2014";
        const dist = j.distorted?.filename ?? "\u2014";
        const date = new Date(j.created_at).toLocaleString();
        const ms = j.metrics_summary;

        const metricsHtml = ms
          ? `<span>VMAF <strong>${ms.vmaf_mean.toFixed(2)}</strong></span>
             <span>SSIM <strong>${ms.ssim_mean.toFixed(4)}</strong></span>
             <span>PSNR <strong>${ms.psnr_mean.toFixed(2)}</strong></span>`
          : "";

        return `
          <div class="history-item" data-job-id="${j.id}">
            <div class="history-files">
              <span class="filename">${ref}</span>
              <span class="vs">vs</span>
              <span class="filename">${dist}</span>
            </div>
            <div class="history-metrics">${metricsHtml}</div>
            <div>
              <span class="status-badge ${j.status}">${j.status}</span>
              <div class="history-date">${date}</div>
            </div>
          </div>`;
      })
      .join("");

    list.querySelectorAll<HTMLDivElement>(".history-item").forEach((item) => {
      item.addEventListener("click", async () => {
        const jobId = item.dataset.jobId;
        if (!jobId) return;
        try {
          const job = await fetchJob(jobId);
          onOpen(job);
        } catch {
          alert("Failed to load job details");
        }
      });
    });
  } catch {
    list.innerHTML = '<p class="empty-state">Failed to load history.</p>';
  }
}
