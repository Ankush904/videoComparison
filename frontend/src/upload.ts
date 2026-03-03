import { uploadVideo } from "./api";
import type { VideoInfo } from "./types";
import { $, formatBitrate, formatBytes, formatDuration } from "./utils";

export interface UploadSlot {
  fileId: string | null;
  info: VideoInfo | null;
}

type ChangeHandler = (role: "ref" | "dist", slot: UploadSlot) => void;

export interface UploadZoneHandle {
  clear(): void;
}

export function initUploadZone(
  zoneId: string,
  inputId: string,
  role: "ref" | "dist",
  onChange: ChangeHandler
): UploadZoneHandle {
  const zone = $<HTMLDivElement>(`#${zoneId}`);
  const input = $<HTMLInputElement>(`#${inputId}`);
  const prompt = $<HTMLDivElement>(".upload-prompt", zone);
  const preview = $<HTMLDivElement>(".upload-preview", zone);
  const video = $<HTMLVideoElement>("video", preview);
  const meta = $<HTMLDivElement>(".file-meta", preview);
  const removeBtn = $<HTMLButtonElement>(".remove-btn", preview);

  const slot: UploadSlot = { fileId: null, info: null };

  function clear(): void {
    if (video.src) URL.revokeObjectURL(video.src);
    video.src = "";
    preview.classList.add("hidden");
    prompt.classList.remove("hidden");
    slot.fileId = null;
    slot.info = null;
    onChange(role, slot);
  }

  async function handleFile(file: File): Promise<void> {
    prompt.classList.add("hidden");
    preview.classList.remove("hidden");
    video.src = URL.createObjectURL(file);
    meta.innerHTML =
      '<span style="grid-column:1/-1;color:var(--accent)">Uploading\u2026</span>';

    try {
      const data = await uploadVideo(file);
      const info = data.info;
      slot.fileId = data.file_id;
      slot.info = info;

      meta.innerHTML = `
        <span><strong>Codec:</strong> ${info.codec}</span>
        <span><strong>Resolution:</strong> ${info.width}\u00d7${info.height}</span>
        <span><strong>FPS:</strong> ${info.fps}</span>
        <span><strong>Duration:</strong> ${formatDuration(info.duration)}</span>
        <span><strong>Bitrate:</strong> ${formatBitrate(info.bitrate)}</span>
        <span><strong>Size:</strong> ${formatBytes(info.size_bytes)}</span>
      `;
      onChange(role, slot);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Upload failed");
      clear();
    }
  }

  /* click to browse */
  zone.addEventListener("click", (e) => {
    if (removeBtn.contains(e.target as Node)) return;
    if (!preview.classList.contains("hidden")) return;
    input.click();
  });

  /* drag & drop */
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("dragover");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("dragover");
    const files = e.dataTransfer?.files;
    if (files?.length) handleFile(files[0]);
  });

  /* file input change */
  input.addEventListener("change", () => {
    if (input.files?.length) handleFile(input.files[0]);
    input.value = "";
  });

  /* remove button */
  removeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    clear();
  });

  return { clear };
}
