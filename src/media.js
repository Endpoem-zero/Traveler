import { filterStyle, locateClip } from "./model.js";
export function loadMedia(asset) {
  return new Promise((resolve, reject) => {
    const video = asset.type.startsWith("video"),
      el = document.createElement(video ? "video" : "img");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("读取素材超时：" + asset.name));
    }, 20000);
    const cleanup = () => {
      clearTimeout(timer);
      el.onload = null;
      el.onloadeddata = null;
      el.onerror = null;
    };
    const success = () => {
      cleanup();
      resolve(el);
    };
    el.onload = success;
    el.onloadeddata = success;
    el.onerror = () => {
      cleanup();
      reject(
        new Error(
          "浏览器无法读取 " + asset.name + "，请转换为 JPG/PNG 或 H.264 MP4",
        ),
      );
    };
    if (video) {
      el.preload = "auto";
      el.playsInline = true;
      el.muted = true;
    }
    el.src = asset.url;
  });
}
export async function mediaInfo(file) {
  const url = URL.createObjectURL(file);
  try {
    const media = await loadMedia({ type: file.type, name: file.name, url });
    const video = file.type.startsWith("video");
    if (video && (!Number.isFinite(media.duration) || media.duration <= 0))
      throw Error("无法读取视频时长");
    const canvas = document.createElement("canvas"),
      w = media.videoWidth || media.naturalWidth,
      h = media.videoHeight || media.naturalHeight;
    canvas.width = 400;
    canvas.height = Math.max(1, Math.round((h / w) * 400));
    canvas.getContext("2d").drawImage(media, 0, 0, canvas.width, canvas.height);
    const duration = video ? media.duration : 4;
    const thumbnail = canvas.toDataURL("image/jpeg", 0.72);
    if (video) {
      media.pause();
      media.removeAttribute("src");
      media.load();
    }
    return { duration, thumbnail, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function drawTimeline(canvas, clips, media, time) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#14211b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const { index, local } = locateClip(clips, time);
  if (index < 0) return;
  const c = clips[index],
    el = media.get(c.assetId);
  if (!el) return;
  const w = el.videoWidth || el.naturalWidth,
    h = el.videoHeight || el.naturalHeight;
  if (!w || !h) return;
  const duration = c.end - c.start;
  ctx.save();
  ctx.filter = filterStyle(c);
  ctx.globalAlpha =
    c.transition === "淡入淡出"
      ? Math.max(0, Math.min(1, local / 0.35, (duration - local) / 0.35))
      : 1;
  const scale = Math.min(canvas.width / w, canvas.height / h);
  ctx.drawImage(
    el,
    (canvas.width - w * scale) / 2,
    (canvas.height - h * scale) / 2,
    w * scale,
    h * scale,
  );
  ctx.restore();
  if (c.text) {
    const size = Math.round(canvas.width / 30);
    ctx.font = `500 ${size}px -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(12,25,18,.66)";
    const lines = c.text.match(/.{1,26}/gu) || [];
    ctx.fillRect(
      0,
      canvas.height - size * (lines.length + 1.4),
      canvas.width,
      size * (lines.length + 1.4),
    );
    ctx.fillStyle = "#fff";
    lines
      .slice(0, 3)
      .forEach((line, i) =>
        ctx.fillText(
          line,
          canvas.width / 2,
          canvas.height - size * (lines.length - i) * 1.15,
        ),
      );
  }
}
export function syncTimelineMedia(clips, media, time, playing) {
  const { index, local } = locateClip(clips, time);
  const active = clips[index];
  for (const [id, el] of media) {
    if (el.tagName !== "VIDEO") continue;
    if (active?.assetId === id) {
      const target = Math.min(active.end - 0.001, active.start + local);
      if (Math.abs(el.currentTime - target) > (playing ? 0.25 : 0.01))
        el.currentTime = Math.max(0, target);
      if (playing && el.paused) el.play().catch(() => {});
      if (!playing) el.pause();
    } else el.pause();
  }
  return index;
}
export function disposeMedia(media) {
  for (const el of media.values()) {
    if (el.tagName === "VIDEO") {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
  }
}
