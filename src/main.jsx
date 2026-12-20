import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  MapPin,
  BookOpen,
  Film,
  Settings,
  Plus,
  Search,
  Download,
  Upload,
  Trash2,
  Check,
  ChevronRight,
  Globe2,
  ImagePlus,
  SlidersHorizontal,
  Music2,
  Type,
  Play,
  Pause,
  Split,
  RotateCcw,
  Map as MapIcon,
  NotebookPen,
  ArrowLeft,
  Menu,
  CloudSun,
  MoreHorizontal,
  X,
  SunMedium,
  Camera,
} from "lucide-react";
import { Globe, TravelMap } from "./Maps.jsx";
import { recordPoint, lightCity, reverseCity, watchPosition, isGeolocationAvailable, litCities, litCount } from "./track.js";
import { nearestCity } from "./cities.js";
import { analyzeImage, suggestFromVision } from "./vision.js";
import exifr from "exifr";
import {
  openStore,
  saveState,
  readState,
  makeBackup,
  restoreBackup,
} from "./storage.js";
import {
  initialState,
  captionFor,
  filterStyle,
  splitClip,
  clipFromAsset,
  validLocation,
  download,
  uid,
} from "./model.js";
import "./styles.css";
import Editor from "./Editor.jsx";
import Records from "./Records.jsx";
import Notes from "./Notes.jsx";
import SettingsPage from "./Settings.jsx";
import { mediaInfo } from "./media.js";
import Recognize from "./Recognize.jsx";

const nav = [
  ["home", "总览", Globe2],
  ["recognize", "识图", Camera],
  ["records", "记录", ImagePlus],
  ["footprints", "足迹", MapPin],
  ["editor", "剪辑", Film],
  ["notes", "备忘录", BookOpen],
  ["settings", "设置", Settings],
];

function App() {
  const [page, setPage] = useState("home"),
    [state, setState] = useState(initialState),
    [assets, setAssets] = useState([]),
    [db, setDb] = useState(null),
    [toast, setToast] = useState("");
  const [selected, setSelected] = useState(null),
    [modal, setModal] = useState(null),
    [search, setSearch] = useState(""),
    [saving, setSaving] = useState(false),
    [fatal, setFatal] = useState(""),
    [busy, setBusy] = useState(false);
  const seq = useRef(0),
    savedAssetIds = useRef(new Set());
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await openStore();
        const r = await readState(d);
        if (cancelled) return;
        if (r.state) {
          const seed = initialState();
          setState({ ...seed, ...r.state, profile: { ...seed.profile, ...(r.state.profile || {}) } });
          setAssets(r.assets);
          savedAssetIds.current = new Set(r.assets.map((a) => a.id));
        } else await saveState(d, initialState(), []);
        setDb(d);
      } catch (e) {
        setFatal("本地存储无法打开：" + e.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!db) return;
    const version = ++seq.current;
    setSaving(true);
    const pending = assets.filter((a) => !savedAssetIds.current.has(a.id));
    saveState(db, state, pending)
      .then(() => {
        pending.forEach((a) => savedAssetIds.current.add(a.id));
        if (version === seq.current) setSaving(false);
      })
      .catch((e) => {
        setSaving(false);
        setToast("保存失败，请及时导出备份：" + e.message);
      });
  }, [state, assets, db]);
  useEffect(() => {
    if (!saving) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const viewAssets = useMemo(
    () => assets.map((a) => ({ ...a, url: URL.createObjectURL(a.blob) })),
    [assets],
  );
  useEffect(
    () => () => viewAssets.forEach((a) => URL.revokeObjectURL(a.url)),
    [viewAssets],
  );
  const viewState = useMemo(
    () => ({
      ...state,
      records: state.records.map((r) => {
        const a = viewAssets.find(
          (a) => a.id === r.coverId || a.id === r.mediaIds?.[0],
        );
        return { ...r, cover: a?.thumbnail || r.cover || "/images/alps.jpg" };
      }),
    }),
    [state, viewAssets],
  );
  const removeDemo = () => {
    if (!window.confirm("移除全部示例记录和示例手记？你的个人内容不会受影响。"))
      return;
    setState((s) => ({
      ...s,
      records: s.records.filter((x) => !x.demo),
      notes: s.notes.filter((x) => !x.demo),
    }));
    setToast("示例内容已移除");
  };
  const importFiles = async (files, asRecord = true, audio = false) => {
    if (!files?.length) return [];
    setBusy(true);
    try {
      const next = [];
      let gps = null;
      for (const file of Array.from(files)) {
        if (
          audio
            ? !file.type.startsWith("audio")
            : !file.type.match(/^(image|video)\//)
        )
          throw Error("不支持的文件类型：" + file.name);
        const info = audio ? {} : await mediaInfo(file);
        const asset = {
          id: uid(),
          name: file.name,
          type: file.type,
          blob: file,
          ...info,
        };
        next.push(asset);
        if (!gps && file.type.startsWith("image"))
          try {
            const g = await exifr.gps(file);
            if (g && validLocation(g.latitude, g.longitude))
              gps = { lat: g.latitude, lon: g.longitude };
          } catch {}
      }
      const rawRecord = {
        id: uid(),
        title:
          next.length > 1
            ? "新的一段旅途"
            : next[0].name.replace(/\.[^.]+$/, ""),
        place: gps ? "照片拍摄位置" : "",
        date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10),
        album: "",
        caption: "",
        coverId: next[0].id,
        mediaIds: next.map((a) => a.id),
        lat: gps?.lat ?? null,
        lon: gps?.lon ?? null,
        theme: "自然",
        mood: "平静",
      };
      // Commit original binary media before announcing success or changing routes.
      const newState = asRecord
        ? { ...state, records: [rawRecord, ...state.records] }
        : state;
      await saveState(db, newState, next);
      next.forEach((a) => savedAssetIds.current.add(a.id));
      setAssets((a) => [...a, ...next]);
      if (asRecord) {
        setState((s) => ({ ...s, records: [rawRecord, ...s.records] }));
        setSelected(rawRecord.id);
        setPage("records");
        setModal(null);
        setToast("原始素材和记录已保存到本地");

        // 后台本地视觉分析：有结果时自动补全主题/情绪/文案（不阻塞导入）
        const firstImage = next.find((a) => a.type.startsWith("image"));
        if (firstImage) {
          analyzeImage(firstImage.blob)
            .then((v) => {
              const sug = suggestFromVision(v);
              if (!sug.tags.length) return;
              setState((s) => {
                const rec = s.records.find((r) => r.id === rawRecord.id);
                if (!rec) return s;
                const theme = rec.theme === "自然" && sug.theme ? sug.theme : rec.theme;
                const mood = rec.mood === "平静" && sug.mood ? sug.mood : rec.mood;
                const caption = rec.caption || captionFor(rec.place || "远方", theme, mood);
                return {
                  ...s,
                  records: s.records.map((r) =>
                    r.id === rawRecord.id
                      ? { ...r, theme, mood, caption, aiTags: sug.tags }
                      : r,
                  ),
                };
              });
            })
            .catch(() => {});
        }
      }
      return next;
    } finally {
      setBusy(false);
    }
  };
  const addFiles = (files) =>
    importFiles(files).catch((e) => {
      setToast(e.message);
      return [];
    });
  const updateRecord = async (id, patch) => {
    const next = {
      ...state,
      records: state.records.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    };
    await saveState(db, next);
    setState(next);
  };
  const deleteRecord = (id) => {
    if (
      window.confirm("删除这条旅行记录？素材仍保留在本地素材库和剪辑草稿中。")
    ) {
      setState((s) => ({
        ...s,
        records: s.records.filter((r) => r.id !== id),
      }));
      setSelected(null);
    }
  };
  const navigate = (p) => {
    setPage(p);
    setSearch("");
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  if (fatal)
    return (
      <div className="startup">
        <h1>暂时无法打开Traveler</h1>
        <p>{fatal}</p>
        <button onClick={() => location.reload()}>重新加载</button>
      </div>
    );
  if (!db)
    return (
      <div className="startup">
        <span className="brand-mark"><img src="/images/logo.png" alt="Traveler" /></span>
        <p>正在打开你的Traveler…</p>
      </div>
    );
  return (
    <div className={`app-shell bg-${state.profile.background || "aurora"}`} style={state.profile.background === "custom" && state.profile.customBackground ? { backgroundImage: `url(${state.profile.customBackground})` } : undefined}>
      <div className="ambient ambient-a" />
      <div className="ambient ambient-b" />
      <Sidebar page={page} setPage={navigate} profile={state.profile} />
      <main className="main">
        <Topbar
          page={page}
          search={search}
          setSearch={(v) => {
            setSearch(v);
            if (page !== "records") setPage("records");
          }}
          setModal={setModal}
        />
        {page === "home" && (
          <Home
            state={viewState}
            setPage={navigate}
            setSelected={setSelected}
          />
        )}{" "}
        {page === "recognize" && <Recognize setPage={navigate} setToast={setToast} />}{" "}
        {page === "records" && (
          <Records
            state={viewState}
            assets={viewAssets}
            selected={selected}
            setSelected={setSelected}
            addFiles={addFiles}
            updateRecord={updateRecord}
            search={search}
            setToast={setToast}
            deleteRecord={deleteRecord}
          />
        )}{" "}
        {page === "footprints" && (
          <Footprints
            state={viewState}
            setPage={navigate}
            setSelected={setSelected}
            selected={selected}
            setState={setState}
            setToast={setToast}
          />
        )}{" "}
        {page === "editor" && (
          <Editor
            state={state}
            setState={setState}
            assets={viewAssets}
            importFiles={importFiles}
            setToast={setToast}
            saving={saving}
          />
        )}{" "}
        {page === "notes" && <Notes state={state} setState={setState} />}{" "}
        {page === "settings" && (
          <SettingsPage
            state={state}
            setState={setState}
            db={db}
            assets={assets}
            setAssets={setAssets}
            setToast={setToast}
            removeDemo={removeDemo}
          />
        )}
      </main>
      <BottomNav page={page} setPage={navigate} />
      {modal === "new" && (
        <NewRecord close={() => setModal(null)} addFiles={addFiles} />
      )}{" "}
      {busy && (
        <div className="working-banner" role="status">
          正在读取并保存原始素材…
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
function Sidebar({ page, setPage, profile }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><img src="/images/logo.png" alt="Traveler" /></span>
        <span>Traveler</span>
      </div>
      <div className="brand-sub">把生活留在风景里</div>
      <nav>
        {nav.map(([id, label, Icon]) => (
          <button
            className={page === id ? "nav-item active" : "nav-item"}
            onClick={() => setPage(id)}
            key={id}
          >
            <Icon size={18} />
            <span>{label}</span>
            {id === "records" && <span className="nav-count">本地</span>}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="weather">
          <Check size={18} />
          <div>
            <strong>你的记忆，只属于你</strong>
            <span>本地存储 · 无需注册</span>
          </div>
        </div>
        <div className="profile-mini">
          <div className="avatar">{profile.avatar ? <img src={profile.avatar} alt="" /> : profile.name?.slice(0, 1) || "旅"}</div>
          <div>
            <strong>{profile.name}</strong>
            <span>{profile.bio?.slice(0, 12)}…</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
function BottomNav({ page, setPage }) {
  return (
    <div className="bottom-nav">
      {nav.map(([id, label, Icon]) => (
        <button
          className={page === id ? "active" : ""}
          onClick={() => setPage(id)}
          key={id}
        >
          <Icon size={20} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
function Topbar({ page, search, setSearch, setModal }) {
  const item = nav.find((x) => x[0] === page);
  return (
    <header className="topbar">
      <div>
        <div className="eyebrow">
          {page === "home"
            ? new Date()
                .toLocaleDateString("en-US", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })
                .toUpperCase()
            : "Traveler / " + item?.[1]}
        </div>
        <h1>{page === "home" ? "把每一次出发，留在风景里" : item?.[1]}</h1>
      </div>
      <div className="top-actions">
        <label className="search">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索记录、地点…"
          />
        </label>
        <button className="primary" onClick={() => setModal("new")}>
          <Plus size={17} /> 新记录
        </button>
      </div>
    </header>
  );
}
function Home({ state, setPage, setSelected }) {
  const recent = state.records.slice(0, 3),
    [cover, setCover] = useState(0);
  const destinations = [
    { country: "瑞士", name: "山野之间", image: "/images/alps.jpg" },
    { country: "意大利", name: "湖畔时光", image: "/images/lake.jpg" },
    { country: "日本", name: "京都散步", image: "/images/japan.jpg" },
    { country: "挪威", name: "追逐极光", image: "/images/aurora.jpg" },
  ];
  const current = destinations[cover];
  return (
    <div className="page home-page">
      <section className="hero-grid">
        <article className="hero-card">
          <img src={current.image} alt={current.name} />
          <div className="hero-overlay" />
          <div className="hero-copy">
            <h2>
              山海有期，
              <br />
              <em>生活有迹。</em>
            </h2>
            <p>收藏路上的光，也记录平凡日子里的浪漫。</p>
            <button className="ghost-light" onClick={() => setPage("records")}>
              翻开我的旅行手记 <ChevronRight size={16} />
            </button>
          </div>
          <div className="hero-footer">
            <span>
              <MapPin size={14} />
              {current.country} · 风景灵感
            </span>
            <div className="cover-dots">
              {destinations.map((d, i) => (
                <button
                  key={d.country}
                  aria-label={"切换" + d.country + "封面"}
                  className={cover === i ? "active" : ""}
                  onClick={() => setCover(i)}
                />
              ))}
            </div>
          </div>
        </article>
        <Globe
          compact
          records={state.records}
          onPick={(r) => {
            setSelected(r.id);
            setPage("footprints");
          }}
        />
      </section>
      <div className="journey-stats">
        <div>
          <ImagePlus size={18} />
          <span>收藏的瞬间</span>
          <strong>{state.records.length.toString().padStart(2, "0")}</strong>
        </div>
        <div>
          <MapPin size={18} />
          <span>点亮的足迹</span>
          <strong>
            {state.records
              .filter((r) => validLocation(r.lat, r.lon))
              .length.toString()
              .padStart(2, "0")}
          </strong>
        </div>
        <div>
          <BookOpen size={18} />
          <span>旅行相册</span>
          <strong>
            {new Set(state.records.map((r) => r.album).filter(Boolean)).size
              .toString()
              .padStart(2, "0")}
          </strong>
        </div>
        <p>不必走很远，也能发现新的世界。</p>
      </div>
      <section className="home-section">
        <div className="section-head">
          <div>
            <span className="section-kicker">LITTLE MOMENTS, BIG MEMORIES</span>
            <h2>
              最近的记录{" "}
              {state.records.some((r) => r.demo) && (
                <span className="demo-label">含示例</span>
              )}
            </h2>
          </div>
          <button className="text-btn" onClick={() => setPage("records")}>
            全部记录 <ChevronRight size={15} />
          </button>
        </div>
        {recent.length ? (
          <div className="record-strip">
            {recent.map((r) => (
              <RecordCard
                key={r.id}
                r={r}
                setSelected={setSelected}
                setPage={setPage}
              />
            ))}
          </div>
        ) : (
          <Empty
            title="你的第一段旅途还在等你"
            text="上传照片或视频，把此刻留在Traveler。"
            action={() => setPage("records")}
          />
        )}
      </section>
      <section className="world-section">
        <div className="section-head">
          <div>
            <span className="section-kicker">SOMEWHERE NEW</span>
            <h2>下一站，心动的地方</h2>
          </div>
          <span className="hint">点击切换首页封面</span>
        </div>
        <div className="destination-grid">
          {destinations.map((d, i) => (
            <button
              className="destination"
              key={d.country}
              onClick={() => {
                setCover(i);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <img alt="" loading="lazy" src={d.image} />
              <div>
                <span>{d.country}</span>
                <strong>{d.name}</strong>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      </section>
      <footer className="page-footer">
        <span>Traveler</span>
        <span>让每一段旅途，有迹可循。</span>
        <span>LOCAL FIRST · MADE FOR MEMORIES</span>
      </footer>
    </div>
  );
}
function RecordCard({ r, setSelected, setPage }) {
  return (
    <button
      className="record-card"
      onClick={() => {
        setSelected(r.id);
        setPage("records");
      }}
    >
      <div className="record-img">
        <img src={r.cover || "/images/alps.jpg"} />
        <span className="record-date">
          {r.date?.slice(5).replace("-", " / ")}
        </span>
      </div>
      <div className="record-meta">
        <span>{r.place}</span>
        <strong>{r.title}</strong>
        <small>
          {r.album || "未分类"} · {r.mediaIds?.length || 0} 个素材
        </small>
      </div>
    </button>
  );
}
function Footprints({ state, setPage, setSelected, selected, setState, setToast }) {
  const [mode, setMode] = useState(selected ? "map" : "globe"),
    [focus, setFocus] = useState(state.records.find((r) => r.id === selected));
  const openPoint = (r) => {
    setFocus(r);
    setMode("map");
  };
  const [tracking, setTracking] = useState(false);
  const [gpsState, setGpsState] = useState("stopped");
  const [gpsError, setGpsError] = useState("");
  const [locating, setLocating] = useState("");
  const stopRef = useRef(null);
  const busyRef = useRef(false);
  const abortRef = useRef(null);

  const track = state.track || { cities: {}, last: null, total: 0 };
  const litN = litCount(track);
  const trackRef = useRef(track);
  trackRef.current = track;

  useEffect(() => () => { stopRef.current?.(); abortRef.current?.abort(); }, []);

  async function resolveCity(lat, lng) {
    if (busyRef.current) return;
    busyRef.current = true;
    setLocating("正在识别所在城市…");
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const city = await reverseCity(lat, lng, ac.signal);
    busyRef.current = false;
    setLocating("");
    if (!city) { setGpsError("暂时无法识别所在城市（网络或限流），继续走动会重试"); return; }
    setGpsError("");
    setState((s) => {
      const r = lightCity(s.track, city);
      return r.added ? { ...s, track: r.track } : s;
    });
  }

  function startTracking() {
    setGpsError("");
    if (!isGeolocationAvailable()) { setGpsError("当前浏览器不支持定位"); return; }
    if (stopRef.current) return;
    setTracking(true);
    stopRef.current = watchPosition(
      (lat, lng, accuracy) => {
        // 先基于最新 track 计算（setState 的 updater 是异步的）
        const prev = trackRef.current || { cities: {}, last: null, total: 0 };
        const r = recordPoint(prev, lat, lng, accuracy);
        trackRef.current = r.track;
        setState((s) => ({ ...s, track: r.track }));
        if (r.needCity) resolveCity(lat, lng);
      },
      (err) => {
        setGpsError(err?.message || "定位失败");
        setTracking(false);
        stopRef.current = null;
      },
      setGpsState,
    );
  }
  function stopTracking() {
    stopRef.current?.();
    stopRef.current = null;
    setTracking(false);
    setLocating("");
  }

  return (
    <div className="page footprints-page">
      <div className="footprint-head">
        <div>
          <span className="section-kicker">YOUR FOOTPRINTS</span>
          <h2>走过的地方，都会发光。</h2>
          <p>从一颗星，到一段值得收藏的记忆。</p>
        </div>
        <div className="segmented">
          <button
            className={mode === "globe" ? "selected" : ""}
            onClick={() => setMode("globe")}
          >
            <Globe2 size={15} /> 3D 地球
          </button>
          <button
            className={mode === "map" ? "selected" : ""}
            onClick={() => setMode("map")}
          >
            <MapIcon size={15} /> 平面地图
          </button>
        </div>
      </div>
      <div className="track-panel glass-panel">
        <div className="track-info">
          <span className="track-dot" data-on={tracking ? "1" : "0"} />
          <div>
            <strong>{tracking ? (locating || "正在点亮…") : "点亮足迹"}</strong>
            <small>
              {litN ? `已点亮 ${litN} 座城市` : "打开定位，走过的地方会被点亮"}
              {track.last ? ` · 最后定位 ${nearestCity(track.last.lat, track.last.lng)?.name || `${track.last.lat.toFixed(2)}, ${track.last.lng.toFixed(2)}`}` : ""}
            </small>
          </div>
        </div>
        <button
          className={tracking ? "btn-ghost" : "primary small"}
          onClick={tracking ? stopTracking : startTracking}
        >
          {tracking ? "停止记录" : "开始点亮"}
        </button>
      </div>
      {gpsError && <p className="track-error">定位不可用：{gpsError}。请确认已允许定位，并在 HTTPS 或 localhost 下访问。</p>}
      {litN > 0 && (
        <div className="lit-cities" aria-label="已点亮城市">
          <span className="lit-cities-label">已点亮</span>
          {litCities(track).map((c) => (
            <span key={c.name} className="lit-city" title={`${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}`}>
              <i className="lit-dot" aria-hidden="true" />
              {c.name}
            </span>
          ))}
        </div>
      )}
      {mode === "globe" ? (
        <Globe records={state.records} onPick={openPoint} lit={litCities(track)} />
      ) : (
        <TravelMap records={state.records} focus={focus} onRecord={setFocus} lit={litCities(track)} />
      )}{" "}
      {focus && mode === "map" && (
        <button
          className="map-record"
          onClick={() => {
            setSelected(focus.id);
            setPage("records");
          }}
        >
          <img src={focus.cover} alt="" />
          <div>
            <strong>{focus.title}</strong>
            <span>
              {focus.place} · {focus.date}
            </span>
          </div>
          <span>查看记录</span>
          <ChevronRight size={16} />
        </button>
      )}
      <div className="footprint-list">
        {state.records
          .filter((r) => validLocation(r.lat, r.lon))
          .map((r) => (
            <button key={r.id} onClick={() => openPoint(r)}>
              <span className="pin-dot" />
              <div>
                <strong>{r.place || "拍摄地点"}</strong>
                <small>
                  {r.date}
                  {r.demo ? " · 示例" : ""}
                </small>
              </div>
              <ChevronRight size={15} />
            </button>
          ))}
      </div>
      {!state.records.some((r) => validLocation(r.lat, r.lon)) && (
        <p className="hint">为记录添加拍摄位置，就能点亮第一个足迹。</p>
      )}
    </div>
  );
}
function NewRecord({ close, addFiles }) {
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={close}>
          <X size={18} />
        </button>
        <span className="section-kicker">START A NEW MEMORY</span>
        <h2>记录此刻的风景</h2>
        <p>上传照片或视频，它们会保存在你的本地记录中。</p>
        <label className="dropzone">
          <ImagePlus size={28} />
          <strong>选择照片 / 视频</strong>
          <span>支持浏览器可读取的照片与视频格式</span>
          <input
            type="file"
            multiple
            accept="image/*,video/*"
            onChange={(e) => {
              addFiles(e.target.files);
            }}
          />
        </label>
        <div className="camera-actions">
          <label className="upload-btn">
            拍一张照片
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => addFiles(e.target.files)}
            />
          </label>
          <label className="upload-btn">
            录一段视频
            <input
              type="file"
              accept="video/*"
              capture="environment"
              onChange={(e) => addFiles(e.target.files)}
            />
          </label>
        </div>
        <div className="modal-tip">
          <SunMedium size={16} /> 上传后可以补充地点、日期和旅行文案
        </div>
      </div>
    </div>
  );
}
function Empty({ title, text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <ImagePlus size={22} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      <button className="primary small" onClick={action}>
        <Plus size={15} /> 开始记录
      </button>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);


// PWA：注册 service worker（仅生产构建），实现离线可开
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
