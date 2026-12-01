import { download, locateClip } from "./model.js";
import {
  loadMedia,
  drawTimeline,
  syncTimelineMedia,
  disposeMedia,
} from "./media.js";
export async function exportVideo(
  clips,
  assets,
  onProgress = () => {},
  options = {},
) {
  if (!clips.length) throw new Error("请先添加素材");
  if (!window.MediaRecorder)
    throw new Error("当前浏览器暂不支持导出，请使用 Chrome 或 Edge");
  const mime = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ].find((x) => MediaRecorder.isTypeSupported(x));
  if (!mime) throw Error("浏览器没有可用的视频编码器");
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  await audioContext.resume();
  const destination = audioContext.createMediaStreamDestination(),
    media = new Map(),
    gains = new Map();
  let music = null,
    stream = null,
    recorder = null,
    silence = null;
  try {
    for (const id of new Set(clips.map((c) => c.assetId))) {
      const asset = assets.find((a) => a.id === id);
      if (!asset) throw Error("素材缺失，请重新导入");
      const el = await loadMedia(asset);
      media.set(id, el);
      if (el.tagName === "VIDEO") {
        const source = audioContext.createMediaElementSource(el),
          gain = audioContext.createGain();
        source.connect(gain);
        gain.connect(destination);
        gain.gain.value = 0;
        el.muted = false;
        gains.set(id, gain);
      }
    }
    if (options.music) {
      music = new Audio(options.music.url);
      music.loop = true;
      const source = audioContext.createMediaElementSource(music),
        gain = audioContext.createGain();
      gain.gain.value = options.volume ?? 0.5;
      source.connect(gain);
      gain.connect(destination);
      await music.play();
    }
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    stream = canvas.captureStream(30);
    // An un-driven Web Audio destination never emits samples in some browsers,
    // causing the recorder's audio/video muxer to stall even for photo-only films.
    if (options.music || gains.size) {
      silence = audioContext.createOscillator();
      const silentGain = audioContext.createGain();
      silentGain.gain.value = 0;
      silence.connect(silentGain);
      silentGain.connect(destination);
      silence.start();
      destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 5000000,
    });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    let recorderError;
    const finished = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      recorder.onerror = (e) => {
        recorderError = e.error || Error("视频编码失败");
      };
    });
    const total = clips.reduce((s, c) => s + c.end - c.start, 0);
    syncTimelineMedia(clips, media, 0, true);
    drawTimeline(canvas, clips, media, 0);
    recorder.start(300);
    const start = performance.now();
    await new Promise((resolve, reject) => {
      const frame = () => {
        try {
          if (options.signal?.()) {
            reject(Error("已取消导出"));
            return;
          }
          if (recorderError) throw recorderError;
          const t = Math.min(total, (performance.now() - start) / 1000);
          const i = syncTimelineMedia(clips, media, t, true);
          for (const [id, gain] of gains)
            gain.gain.value = clips[i]?.assetId === id ? 1 : 0;
          drawTimeline(canvas, clips, media, t);
          onProgress(Math.min(99, Math.round((t / total) * 100)));
          if (t >= total) resolve();
          else requestAnimationFrame(frame);
        } catch (e) {
          reject(e);
        }
      };
      frame();
    });
    recorder.stop();
    const blob = await finished;
    if (blob.size < 1000) throw Error("编码器没有生成有效画面，请重试（" + blob.size + " 字节）");
    const name = (options.name || "Traveler旅行电影").replace(/[\\/:*?"<>|]/g, "-");
    onProgress(100);
    return { blob, name: name + "." + (mime.includes("mp4") ? "mp4" : "webm") };
  } finally {
    if (recorder?.state === "recording") recorder.stop();
    music?.pause();
    silence?.stop();
    disposeMedia(media);
    stream?.getTracks().forEach((t) => t.stop());
    await audioContext.close();
  }
}
