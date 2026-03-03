import { videoUrl } from "./api";
import { $, formatTime } from "./utils";

const SYNC_THRESHOLD = 0.15;

export function setupPlayers(
  refFileId: string | undefined,
  distFileId: string | undefined
): void {
  const refV = $<HTMLVideoElement>("#ref-player");
  const distV = $<HTMLVideoElement>("#dist-player");
  const playBtn = $<HTMLButtonElement>("#play-btn");
  const seekBar = $<HTMLInputElement>("#seek-bar");
  const timeDisp = $<HTMLSpanElement>("#time-display");
  const playIcon = $<HTMLElement>("#play-icon");
  const pauseIcon = $<HTMLElement>("#pause-icon");

  if (refFileId) refV.src = videoUrl(refFileId);
  if (distFileId) distV.src = videoUrl(distFileId);

  let syncing = false;

  const showPlay = (): void => {
    playIcon.classList.remove("hidden");
    pauseIcon.classList.add("hidden");
  };

  const showPause = (): void => {
    playIcon.classList.add("hidden");
    pauseIcon.classList.remove("hidden");
  };

  playBtn.onclick = () => {
    if (refV.paused) {
      refV.play();
      distV.play();
      showPause();
    } else {
      refV.pause();
      distV.pause();
      showPlay();
    }
  };

  refV.ontimeupdate = () => {
    if (syncing) return;
    syncing = true;

    const dur = refV.duration || 1;
    seekBar.value = String(Math.round((refV.currentTime / dur) * 1000));
    timeDisp.textContent = `${formatTime(refV.currentTime)} / ${formatTime(dur)}`;

    if (Math.abs(distV.currentTime - refV.currentTime) > SYNC_THRESHOLD) {
      distV.currentTime = refV.currentTime;
    }

    syncing = false;
  };

  seekBar.oninput = () => {
    const dur = refV.duration || 1;
    const t = (Number(seekBar.value) / 1000) * dur;
    refV.currentTime = t;
    distV.currentTime = t;
  };

  refV.onended = () => {
    showPlay();
    distV.pause();
  };
}
