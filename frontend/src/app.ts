import { createJobSocket, fetchJob, startComparison } from "./api";
import { loadHistory } from "./history";
import { initChartTabs, initExport, showResults } from "./results";
import { state } from "./state";
import type { ComparisonJob, WsMessage } from "./types";
import { initUploadZone, type UploadSlot } from "./upload";
import { $, $$ } from "./utils";

/* ── Navigation ────────────────────────────────────────────────────── */

function switchView(name: string): void {
  $$(".view").forEach((v) => v.classList.remove("active"));
  $$(".nav-btn").forEach((b) => b.classList.remove("active"));
  $(`#${name}-view`).classList.add("active");
  $(`.nav-btn[data-view="${name}"]`).classList.add("active");
  if (name === "history") loadHistory(openJobResult);
}

$$(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const view = btn.dataset.view;
    if (view) switchView(view);
  });
});

/* ── Upload zones ──────────────────────────────────────────────────── */

function onUploadChange(role: "ref" | "dist", slot: UploadSlot): void {
  if (role === "ref") {
    state.refId = slot.fileId;
    state.refInfo = slot.info;
  } else {
    state.distId = slot.fileId;
    state.distInfo = slot.info;
  }
  updateCompareBtn();
}

const refZone = initUploadZone("ref-zone", "ref-input", "ref", onUploadChange);
const distZone = initUploadZone("dist-zone", "dist-input", "dist", onUploadChange);

function updateCompareBtn(): void {
  $<HTMLButtonElement>("#compare-btn").disabled = !(state.refId && state.distId);
}

/* ── Comparison flow ───────────────────────────────────────────────── */

$<HTMLButtonElement>("#compare-btn").addEventListener("click", runComparison);

async function runComparison(): Promise<void> {
  if (!state.refId || !state.distId) return;

  $<HTMLButtonElement>("#compare-btn").disabled = true;
  $("#progress-section").classList.remove("hidden");
  $<HTMLDivElement>("#progress-fill").style.width = "0%";
  $("#progress-pct").textContent = "0%";
  $("#progress-status").textContent = "Starting comparison\u2026";

  try {
    const { job_id } = await startComparison(state.refId, state.distId);
    listenToJob(job_id);
  } catch (err) {
    alert(err instanceof Error ? err.message : "Failed");
    $("#progress-section").classList.add("hidden");
    updateCompareBtn();
  }
}

/* ── WebSocket progress ────────────────────────────────────────────── */

function listenToJob(jobId: string): void {
  const ws = createJobSocket(jobId);

  ws.onmessage = (evt: MessageEvent) => {
    const msg: WsMessage = JSON.parse(evt.data as string);
    const pct = Math.round(msg.progress);

    $<HTMLDivElement>("#progress-fill").style.width = `${pct}%`;
    $("#progress-pct").textContent = `${pct}%`;

    if (msg.status === "processing") {
      $("#progress-status").textContent =
        pct < 15 ? "Analysing video streams\u2026" : "Running quality analysis\u2026";
    } else if (msg.status === "completed" && msg.result) {
      $("#progress-status").textContent = "Complete!";
      ws.close();
      state.currentJob = msg.result;
      setTimeout(() => openJobResult(msg.result!), 400);
    } else if (msg.status === "failed") {
      $("#progress-status").textContent = `Failed: ${msg.error ?? "Unknown error"}`;
      ws.close();
      setTimeout(() => {
        $("#progress-section").classList.add("hidden");
        updateCompareBtn();
      }, 3000);
    }
  };

  ws.onerror = () => {
    $("#progress-status").textContent = "Connection lost. Polling\u2026";
    ws.close();
    pollJob(jobId);
  };
}

function pollJob(jobId: string): void {
  const tick = async (): Promise<void> => {
    try {
      const data = await fetchJob(jobId);
      const pct = Math.round(data.progress);
      $<HTMLDivElement>("#progress-fill").style.width = `${pct}%`;
      $("#progress-pct").textContent = `${pct}%`;

      if (data.status === "completed") {
        state.currentJob = data;
        openJobResult(data);
        return;
      }
      if (data.status === "failed") {
        $("#progress-status").textContent = `Failed: ${data.error ?? "Unknown"}`;
        return;
      }
      setTimeout(tick, 1500);
    } catch {
      setTimeout(tick, 3000);
    }
  };
  tick();
}

/* ── Open a finished job ───────────────────────────────────────────── */

function openJobResult(job: ComparisonJob): void {
  state.currentJob = job;
  switchView("results");
  $$(".nav-btn").forEach((b) => b.classList.remove("active"));
  showResults(job);
}

/* ── Back button ───────────────────────────────────────────────────── */

$("#back-btn").addEventListener("click", () => {
  switchView("upload");
  $("#progress-section").classList.add("hidden");
  refZone.clear();
  distZone.clear();
});

/* ── Init once ─────────────────────────────────────────────────────── */

initChartTabs();
initExport();
