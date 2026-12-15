import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload,
  Download,
  Film,
  Play,
  Pause,
  Split,
  Trash2,
  Plus,
  ArrowLeft,
  ArrowRight,
  Music2,
  RotateCcw,
  Check,
  X,
} from "lucide-react";
import { clipFromAsset, splitClip, locateClip, moveClip, trimClip } from "./model.js";
import {
  loadMedia,
  drawTimeline,
  syncTimelineMedia,
  disposeMedia,
} from "./media.js";
import { exportVideo } from "./export.js";
const clock = (s) =>
  `${Math.floor(s / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(s % 60)
    .toString()
    .padStart(2, "0")}`;
export default function Editor({
  state,
  setState,
  assets,
  importFiles,
  setToast,
  saving,
}) {
  const [active, setActive] = useState(0),
    [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(null),
    [tab, setTab] = useState("调整"),
    [result, setResult] = useState(null),
    [exportError, setExportError] = useState('');
  const canvas = useRef(null),
    media = useRef(new Map()),
    music = useRef(null),
    timeRef = useRef(0),
    clipsRef = useRef(state.clips),
    cancel = useRef(false);
  const clips = state.clips,
    clip = clips[active],
    asset = assets.find((a) => a.id === clip?.assetId),
    total = clips.reduce((s, c) => s + c.end - c.start, 0),
    musicAsset = assets.find((a) => a.id === state.musicId);
  clipsRef.current = clips;
  timeRef.current = time;
  const assetKey = clips.map((c) => c.assetId).join(",");
  useEffect(() => {
    let disposed = false;
    setReady(false);
    setPlaying(false);
    const loaded = new Map();
    (async () => {
      try {
        for (const id of new Set(clips.map((c) => c.assetId))) {
          const a = assets.find((a) => a.id === id);
          if (a) {
            const el = await loadMedia(a);
            if (el.tagName === "VIDEO") el.muted = false;
            loaded.set(id, el);
          }
        }
        if (disposed) {
          disposeMedia(loaded);
          return;
        }
        media.current = loaded;
        setReady(true);
        if (timeRef.current === 0 && clips.length)
          setTime(
            Math.min(0.4, (clips[0].end - clips[0].start) / 2),
          );
      } catch (e) {
        if (!disposed) setToast(e.message);
      }
    })();
    return () => {
      disposed = true;
      disposeMedia(loaded);
    };
  }, [assetKey, assets]);
  useEffect(() => {
    if (!canvas.current || !ready) return;
    syncTimelineMedia(clips, media.current, time, playing);
    drawTimeline(canvas.current, clips, media.current, time);
  }, [time, clips, ready, playing]);
  useEffect(() => {
    if (!playing || !ready) return;
    let frame,
      last = performance.now();
    const step = (now) => {
      const next = timeRef.current + (now - last) / 1000;
      last = now;
      if (next >= total) {
        setPlaying(false);
        setTime(0);
        return;
      }
      setTime(next);
      setActive(locateClip(clipsRef.current, next).index);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, ready, total]);
  useEffect(() => {
    const el = music.current;
    if (!el) return;
    el.volume = state.volume ?? 0.5;
    if (Math.abs(el.currentTime - time) > 0.4)
      el.currentTime = el.duration ? time % el.duration : 0;
    if (playing) el.play().catch(() => {});
    else el.pause();
  }, [time, playing, state.volume, state.musicId]);
  const patch = (value) =>
    setState((s) => ({
      ...s,
      clips: s.clips.map((c, i) => (i === active ? { ...c, ...value } : c)),
    }));
  const seek = (t) => {
    setPlaying(false);
    setTime(t);
    setActive(Math.max(0, locateClip(clips, t).index));
  };
  const choose = (i) => {
    setActive(i);
    setPlaying(false);
    setTime(
      clips.slice(0, i).reduce((s, c) => s + c.end - c.start, 0) +
        Math.min(0.4, (clips[i].end - clips[i].start) / 2),
    );
  };
  const add = async (files) => {
    setBusy(true);
    try {
      const added = await importFiles(files, false);
      if (added.length) {
        setState((s) => ({
          ...s,
          clips: [...s.clips, ...added.map(clipFromAsset)],
        }));
        setActive(clips.length);
        setToast("素材已加入时间线");
      }
    } catch (e) {
      setToast(e.message);
    } finally {
      setBusy(false);
    }
  };
  const split = () => {
    if (!clip) return;
    const offset =
      time - clips.slice(0, active).reduce((s, c) => s + c.end - c.start, 0);
    try {
      const pair = splitClip(clip, offset);
      setState((s) => ({
        ...s,
        clips: s.clips.flatMap((c, i) => (i === active ? pair : [c])),
      }));
      setToast("已在播放头位置分割");
    } catch (e) {
      setToast(e.message);
    }
  };
  const reorder = (from, to) => {
    if (to < 0 || to >= clips.length) return;
    const list = moveClip(clips, from, to);
    setState((s) => ({ ...s, clips: list }));
    setActive(to);
    setTime(list.slice(0, to).reduce((sum, c) => sum + c.end - c.start, 0));
    setPlaying(false);
  };
  const trim = (start, end) => {
    if (!clip) return;
    try {
      const next = trimClip(clip, start, end, asset?.type.startsWith("video") ? asset.duration : 60);
      setState((s) => ({ ...s, clips: s.clips.map((c, i) => i === active ? next : c) }));
      setPlaying(false);
      setTime(clips.slice(0, active).reduce((sum, c) => sum + c.end - c.start, 0));
    } catch (e) { setToast(e.message); }
  };
  const clipOffset = clips.slice(0, active).reduce((sum, c) => sum + c.end - c.start, 0);
  const sourceLimit = asset?.type.startsWith("video") ? asset.duration : 60;
  const exporting = progress !== null;
  useEffect(
    () => () => {
      cancel.current = true;
    },
    [],
  );
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );
  useEffect(() => {
    if (!exporting) return;
    const fn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [exporting]);
  useEffect(() => {
    setActive((a) => Math.min(a, Math.max(0, clips.length - 1)));
    setTime((t) => Math.min(t, total));
  }, [clips.length, total]);
  const exportNow = async () => {
    setExportError('');
    setPlaying(false);
    setProgress(0);
    cancel.current = false;
    try {
      const output = await exportVideo(clips, assets, (p) => setProgress(p), {
        music: musicAsset,
        volume: state.volume,
        name: state.projectName,
        signal: () => cancel.current,
      });
      setResult({
        url: URL.createObjectURL(output.blob),
        name: output.name,
        size: output.blob.size,
      });
      setToast("旅行电影已生成，可以预览和保存");
    } catch (e) {
      setExportError(e.message);
      setToast(e.message);
    } finally {
      setProgress(null);
    }
  };
  const importMusic = async (files) => {
    try {
      const next = await importFiles(files, false, true);
      if (next[0]) { setState((s) => ({ ...s, musicId: next[0].id })); setToast("本地音乐已加入配乐轨"); }
    } catch (e) {
      setToast(e.message);
    }
  };
  return (
    <div className="page editor-page">
      {exportError && <div className="export-error" role="alert">{exportError}</div>}
      <div className="editor-top">
        <div className="editor-project">
          <span className="section-kicker">YOUR TRAVEL FILM</span>
          <input
            aria-label="项目名称"
            value={state.projectName || "我的旅行电影"}
            onChange={(e) =>
              setState((s) => ({ ...s, projectName: e.target.value }))
            }
          />
          <span className="save-state">
            <Check size={13} />
            {saving ? "保存中…" : "草稿保存在本地"}
          </span>
        </div>
        <button
          className="primary small"
          disabled={!clips.length || exporting || busy}
          onClick={exportNow}
        >
          <Download size={15} />
          {exporting ? `导出 ${progress}%` : "导出视频"}
        </button>
      </div>
      <fieldset disabled={exporting} className="editor-fieldset">
        <div className="editor-workspace">
          <div className="preview-panel">
            <div className="preview-screen">
              {clips.length ? (
                <canvas
                  ref={canvas}
                  width="1280"
                  height="720"
                  aria-label="剪辑实时预览"
                />
              ) : (
                <div className="empty-preview">
                  <Film size={32} />
                  <strong>把旅途，剪成一部电影。</strong>
                  <span>照片、视频与音乐，都可以从这里开始</span>
                  <label className="primary small">
                    <Upload size={15} /> {busy ? "正在读取…" : "导入素材"}
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/*"
                      onChange={(e) => add(e.target.files)}
                    />
                  </label>
                </div>
              )}
            </div>
            <div className="player-bar">
              <button
                aria-label={playing ? "暂停预览" : "播放预览"}
                className="player-play"
                disabled={!ready || !clips.length}
                onClick={() => {
                  if (time >= total) setTime(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <span>{clock(time)}</span>
              <input
                className="seek-bar"
                aria-label="播放进度"
                type="range"
                min="0"
                max={total || 1}
                step=".01"
                value={Math.min(time, total)}
                onChange={(e) => seek(Number(e.target.value))}
              />
              <span>{clock(total)}</span>
              <span className="resolution">720P</span>
            </div>
          </div>
          <aside className="inspector">
            <div className="inspector-head">
              <span>片段设置</span>
              <span className="muted">
                {clips.length
                  ? `${active + 1} / ${clips.length}`
                  : "未选择素材"}
              </span>
            </div>
            <div className="inspector-tabs">
              {["调整", "裁剪", "文字", "音乐"].map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={tab === t ? "selected" : ""}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === "音乐" ? (
              <div className="music-settings">
                <Music2 size={26} />
                <strong>{musicAsset?.name || "给电影一点氛围"}</strong>
                <label className="upload-btn">
                  <Plus size={15} />
                  {musicAsset ? "更换配乐" : "添加配乐"}
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => importMusic(e.target.files)}
                  />
                </label>
                {musicAsset && (
                  <>
                    <Slider
                      label="配乐音量"
                      value={Math.round((state.volume ?? 0.5) * 100)}
                      min={0}
                      max={100}
                      onChange={(n) =>
                        setState((s) => ({ ...s, volume: n / 100 }))
                      }
                    />
                    <button
                      className="text-btn"
                      onClick={() => setState((s) => ({ ...s, musicId: null }))}
                    >
                      移除配乐
                    </button>
                  </>
                )}
                <small>配乐会从头播放并循环。视频原声保留。</small>
              </div>
            ) : clip ? (
              tab === "裁剪" ? (
                <div className="inspector-section trim-panel">
                  <strong>{clip.name}</strong>
                  <small>保留选中区间，片段自动连续拼接。至少保留 0.1 秒。</small>
                  <label>起点 · {clip.start.toFixed(1)} 秒
                    <input aria-label="裁剪起点滑块" type="range" min="0" max={Math.max(0, clip.end - 0.1)} step="0.1" value={clip.start} onChange={(e) => trim(Number(e.target.value), clip.end)} />
                  </label>
                  <label>终点 · {clip.end.toFixed(1)} 秒
                    <input aria-label="裁剪终点滑块" type="range" min={clip.start + 0.1} max={sourceLimit} step="0.1" value={clip.end} onChange={(e) => trim(clip.start, Number(e.target.value))} />
                  </label>
                  <div className="trim-inputs">
                    <label>起点 / 秒<input aria-label="裁剪起点" type="number" min="0" step="0.1" value={clip.start} onChange={(e) => trim(Number(e.target.value), clip.end)} /></label>
                    <label>终点 / 秒<input aria-label="裁剪终点" type="number" max={sourceLimit} step="0.1" value={clip.end} onChange={(e) => trim(clip.start, Number(e.target.value))} /></label>
                  </div>
                  <div className="trim-actions">
                    <button className="upload-btn" disabled={time - clipOffset < 0.1 || time - clipOffset > clip.end - clip.start - 0.1} onClick={() => trim(clip.start + time - clipOffset, clip.end)}>播放头设为起点</button>
                    <button className="upload-btn" disabled={time - clipOffset < 0.1 || time - clipOffset > clip.end - clip.start} onClick={() => trim(clip.start, clip.start + time - clipOffset)}>播放头设为终点</button>
                    <button className="text-btn" onClick={() => trim(0, asset?.duration || 4)}><RotateCcw size={14} /> 恢复完整片段</button>
                  </div>
                  <small>保留时长 {(clip.end - clip.start).toFixed(1)} 秒 · {asset?.type.startsWith("video") ? `原素材 ${asset.duration.toFixed(1)} 秒` : "照片可调整停留时长"}</small>
                </div>
              ) : tab === "文字" ? (
                <div className="inspector-section">
                  <label>
                    片段字幕
                    <textarea
                      placeholder="把感悟写进画面里…"
                      value={clip.text || ""}
                      maxLength={78}
                      onChange={(e) => patch({ text: e.target.value })}
                    />
                  </label>
                  <small>字幕将显示在画面下方并导出到视频。</small>
                </div>
              ) : (
                <>
                  <div className="filter-grid">
                    {[
                      ["原片", 100, 100, 0, false],
                      ["晴日", 108, 112, 12, false],
                      ["胶片", 95, 85, 16, false],
                      ["黑白", 105, 0, 0, true],
                    ].map(([name, c, s, w, m]) => (
                      <button
                        key={name}
                        onClick={() =>
                          patch({
                            brightness: 100,
                            contrast: c,
                            saturation: s,
                            warmth: w,
                            mono: m,
                          })
                        }
                      >
                        <span
                          style={{
                            backgroundImage: `url(${asset?.thumbnail || "/images/alps.jpg"})`,
                            filter:
                              name === "黑白"
                                ? "grayscale(1)"
                                : name === "胶片"
                                  ? "sepia(.5)"
                                  : "none",
                          }}
                        />
                        {name}
                      </button>
                    ))}
                  </div>
                  <Slider
                    label="亮度"
                    value={clip.brightness}
                    min={50}
                    max={150}
                    onChange={(n) => patch({ brightness: n })}
                  />
                  <Slider
                    label="对比度"
                    value={clip.contrast}
                    min={50}
                    max={150}
                    onChange={(n) => patch({ contrast: n })}
                  />
                  <Slider
                    label="饱和度"
                    value={clip.saturation}
                    min={0}
                    max={180}
                    onChange={(n) => patch({ saturation: n })}
                  />
                  <Slider
                    label="色温"
                    value={clip.warmth}
                    min={-30}
                    max={30}
                    onChange={(n) => patch({ warmth: n })}
                  />
                  <div className="inspector-section">
                    <label>
                      转场
                      <select
                        value={clip.transition}
                        onChange={(e) => patch({ transition: e.target.value })}
                      >
                        <option>淡入淡出</option>
                        <option>直接切换</option>
                      </select>
                    </label>
                    <div className="trim-inputs">
                      <label>
                        起点 / 秒
                        <input
                          aria-label="片段起点"
                          type="number"
                          min="0"
                          max={clip.end - 0.1}
                          step=".1"
                          value={clip.start}
                          onChange={(e) =>
                            patch({
                              start: Math.max(
                                0,
                                Math.min(
                                  Number(e.target.value),
                                  clip.end - 0.1,
                                ),
                              ),
                            })
                          }
                        />
                      </label>
                      <label>
                        {asset?.type.startsWith("video") ? "终点" : "时长"} / 秒
                        <input
                          aria-label="片段终点"
                          type="number"
                          min={clip.start + 0.1}
                          max={
                            asset?.type.startsWith("video")
                              ? asset.duration
                              : 60
                          }
                          step=".1"
                          value={clip.end}
                          onChange={(e) =>
                            patch({
                              end: Math.max(
                                clip.start + 0.1,
                                Math.min(
                                  Number(e.target.value),
                                  asset?.type.startsWith("video")
                                    ? asset.duration
                                    : 60,
                                ),
                              ),
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                </>
              )
            ) : (
              <div className="inspector-empty">
                选中一个片段
                <br />
                让风景拥有你的色彩
              </div>
            )}
          </aside>
        </div>
        <div className="timeline">
          <div className="timeline-head">
            <span>
              主轨拼接 <small>· {clips.length} 个片段 · 拖动排序后自动拼接</small>
            </span>
            <div>
              <button className="upload-btn" disabled={!clip} onClick={() => setTab("裁剪")}>裁剪</button>
              <button className="upload-btn" onClick={() => setTab("音乐")}><Music2 size={14} /> 添加音乐</button>
              <button
                title="在播放头处分割"
                className="icon-btn"
                disabled={!clip}
                onClick={split}
              >
                <Split size={16} />
              </button>
              <button
                title="片段前移"
                className="icon-btn"
                disabled={!clip || active === 0}
                onClick={() => reorder(active, active - 1)}
              >
                <ArrowLeft size={16} />
              </button>
              <button
                title="片段后移"
                className="icon-btn"
                disabled={!clip || active === clips.length - 1}
                onClick={() => reorder(active, active + 1)}
              >
                <ArrowRight size={16} />
              </button>
              <button
                title="删除选中片段"
                className="icon-btn"
                disabled={!clip}
                onClick={() => {
                  setState((s) => ({
                    ...s,
                    clips: s.clips.filter((_, i) => i !== active),
                  }));
                  setActive(0);
                  setTime(0);
                  setPlaying(false);
                }}
              >
                <Trash2 size={16} />
              </button>
              <label className="upload-btn">
                <Plus size={16} />
                <span>{busy ? "读取中…" : "导入素材"}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={(e) => add(e.target.files)}
                />
              </label>
            </div>
          </div>
          {clips.length ? (
            <div className="edit-track-scroll"><div className="edit-track-content" style={{ width: Math.max(640, total * 32) }}>
              <div className="edit-ruler" aria-label="时间线刻度" onClick={(e) => { const rect = e.currentTarget.getBoundingClientRect(); seek(Math.max(0, Math.min(total, (e.clientX - rect.left) / rect.width * total))); }}>
                {Array.from({ length: 9 }, (_, i) => <span key={i}>{clock(total * i / 8)}</span>)}
              </div>
              <div className="edit-playhead" style={{ left: `${total ? time / total * 100 : 0}%` }} />
              <div className="timeline-track">
              {clips.map((c, i) => {
                const a = assets.find((x) => x.id === c.assetId);
                return (
                  <button
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", String(i))
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = Number(e.dataTransfer.getData("text/plain"));
                      if (
                        Number.isInteger(from) &&
                        from >= 0 &&
                        from < clips.length
                      )
                        reorder(from, i);
                    }}
                    key={c.id}
                    style={{ width: `${(c.end - c.start) / total * 100}%` }}
                    aria-label={`片段 ${i + 1}：${c.name}`}
                    className={i === active ? "clip selected" : "clip"}
                    onClick={() => choose(i)}
                  >
                    <div className="clip-thumb">
                      <img alt="" src={a?.thumbnail || "/images/alps.jpg"} />
                    </div>
                    <span>{c.name}</span>
                    <small>{(c.end - c.start).toFixed(1)}s</small>
                  </button>
                );
              })}
              </div>
            </div></div>
          ) : (
            <div className="timeline-empty">
              <span>让回忆在这里连接起来</span>
              <small>导入素材后，可排序、裁剪和分割</small>
            </div>
          )}
          <button className="music-track" onClick={() => setTab("音乐")}>
            <Music2 size={18} />
            <span>{musicAsset ? musicAsset.name : "＋ 添加本地音乐"}</span>
            <small>{musicAsset ? `循环配乐 · 音量 ${Math.round((state.volume ?? 0.5) * 100)}%` : "独立音乐轨 · 支持自选音频"}</small>
          </button>
        </div>
        {assets.some((a) => !a.type.startsWith("audio")) && (
          <div className="asset-library">
            <div className="section-head">
              <h3>本地素材库</h3>
              <span>点击添加到时间线</span>
            </div>
            <div className="library-grid">
              {assets
                .filter((a) => !a.type.startsWith("audio"))
                .map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      setState((s) => ({
                        ...s,
                        clips: [...s.clips, clipFromAsset(a)],
                      }));
                      setActive(clips.length);
                    }}
                  >
                    <img src={a.thumbnail} alt="" />
                    <span>{a.name}</span>
                    <Plus size={14} />
                  </button>
                ))}
            </div>
          </div>
        )}
      </fieldset>
      {result && (
        <div className="modal-backdrop">
          <div
            className="modal export-result"
            role="dialog"
            aria-label="导出完成"
          >
            <button
              aria-label="关闭成片预览"
              className="modal-close"
              onClick={() => setResult(null)}
            >
              <X size={18} />
            </button>
            <span className="section-kicker">YOUR FILM IS READY</span>
            <h2>这一段旅途，成片了。</h2>
            <video
              aria-label="导出的旅行电影"
              src={result.url}
              controls
              playsInline
            />
            <p>
              {result.name} · {(result.size / 1024 / 1024).toFixed(1)} MB
            </p>
            <a className="primary" href={result.url} download={result.name}>
              <Download size={16} /> 保存视频
            </a>
          </div>
        </div>
      )}
      {musicAsset && <audio key={musicAsset.id} ref={music} src={musicAsset.url} loop />}
      {exporting && (
        <div className="export-progress">
          <span>正在本机编码 {progress}% · 请保持页面前台</span>
          <button onClick={() => (cancel.current = true)}>取消导出</button>
        </div>
      )}
    </div>
  );
}
function Slider({ label, value, min, max, onChange }) {
  return (
    <label className="slider-row">
      <span>
        {label}
        <b>{value}</b>
      </span>
      <input
        aria-label={label}
        type="range"
        value={value ?? 100}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
