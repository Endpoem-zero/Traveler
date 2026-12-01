import React, { useEffect, useState } from "react";
import {
  Upload,
  ChevronRight,
  Check,
  MapPin,
  Search,
  NotebookPen,
  Trash2,
  Map as MapIcon,
  Copy,
  ImagePlus,
  X,
} from "lucide-react";
import { captionFor, validLocation } from "./model.js";
import { TravelMap } from "./Maps.jsx";
export default function Records({
  state,
  assets,
  selected,
  setSelected,
  addFiles,
  updateRecord,
  search,
  setToast,
  deleteRecord,
}) {
  const [album, setAlbum] = useState("all");
  const records = state.records.filter(
    (r) =>
      (r.title + r.place + r.album)
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (album === "all" || (r.album || "未分类") === album),
  );
  const current = records.find((r) => r.id === selected) || records[0];
  return (
    <div className="page records-page">
      <div className="records-toolbar">
        <div className="filter-tabs">
          <button
            className={album === "all" ? "selected" : ""}
            onClick={() => setAlbum("all")}
          >
            全部记录 <span>{state.records.length}</span>
          </button>
          <select
            aria-label="按旅行相册筛选"
            value={album}
            onChange={(e) => setAlbum(e.target.value)}
          >
            <option value="all">旅行相册 · 全部</option>
            {[...new Set(state.records.map((r) => r.album || "未分类"))].map(
              (a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ),
            )}
          </select>
        </div>
        <label className="upload-btn">
          <Upload size={17} /> 上传照片 / 视频
          <input
            multiple
            type="file"
            accept="image/*,video/*"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="records-layout">
        <div className="record-list">
          {records.map((r) => (
            <button
              key={r.id}
              className={
                current?.id === r.id ? "record-row active" : "record-row"
              }
              onClick={() => setSelected(r.id)}
            >
              <img src={r.cover} alt="" />
              <div>
                <strong>{r.title}</strong>
                <span>
                  {r.place || "待补充地点"}
                  {r.demo ? " · 示例" : ""}
                </span>
                <small>
                  {r.date} · {r.mediaIds?.length || 0} 个素材
                </small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        {current ? (
          <RecordDetail
            key={current.id}
            r={current}
            assets={assets}
            albums={[
              ...new Set(state.records.map((r) => r.album).filter(Boolean)),
            ]}
            updateRecord={updateRecord}
            setToast={setToast}
            deleteRecord={deleteRecord}
          />
        ) : (
          <div className="empty">
            <ImagePlus size={28} />
            <h3>{search ? "没有找到这段记忆" : "收藏你的第一段记忆"}</h3>
            <p>
              {search
                ? "试试其他标题或地点。"
                : "上传照片、视频，记录此刻的风景。"}
            </p>
            <label className="upload-btn">
              <Upload size={16} /> 上传素材
              <input
                type="file"
                multiple
                accept="image/*,video/*"
                onChange={(e) => addFiles(e.target.files)}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
function RecordDetail({
  r,
  assets,
  albums,
  updateRecord,
  setToast,
  deleteRecord,
}) {
  const [draft, setDraft] = useState(r),
    [placeQuery, setPlaceQuery] = useState(""),
    [results, setResults] = useState([]),
    [searching, setSearching] = useState(false),
    [showMap, setShowMap] = useState(false),
    [saving, setSaving] = useState(false),
    [mediaId, setMediaId] = useState(r.mediaIds?.[0]);
  const selectedAsset = assets.find((a) => a.id === mediaId);
  const save = async () => {
    if (
      (draft.lat != null || draft.lon != null) &&
      !validLocation(draft.lat, draft.lon)
    ) {
      setToast("请填写有效经纬度，或同时清空两个坐标");
      return;
    }
    setSaving(true);
    try {
      const { cover, ...patch } = draft;
      await updateRecord(r.id, patch);
      setToast("记录已保存");
    } catch (e) {
      setToast("保存失败：" + e.message);
    } finally {
      setSaving(false);
    }
  };
  const searchPlace = async () => {
    if (!placeQuery.trim() || searching) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(placeQuery)}`,
        { signal: AbortSignal.timeout(12000) },
      );
      if (!res.ok) throw Error();
      const data = await res.json();
      setResults(data);
      if (!data.length) setToast("未找到地点，试试城市名称或直接在地图上选点");
    } catch {
      setToast("地点搜索暂不可用，可以在地图选点或填写坐标");
    } finally {
      setSearching(false);
    }
  };
  const position = () => {
    if (!navigator.geolocation) {
      setToast("当前浏览器不支持定位");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setDraft((d) => ({
          ...d,
          lat: p.coords.latitude,
          lon: p.coords.longitude,
        }));
        setShowMap(true);
      },
      () => setToast("无法获取当前位置，可在地图上选点"),
      { timeout: 10000 },
    );
  };
  const update = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  return (
    <div className="record-detail">
      <div className="detail-cover">
        {selectedAsset?.type.startsWith("video") ? (
          <video
            key={selectedAsset.id}
            src={selectedAsset.url}
            poster={selectedAsset.thumbnail}
            controls
            playsInline
          />
        ) : (
          <img src={selectedAsset?.url || r.cover} alt={r.title} />
        )}
        <span className="detail-date">
          {r.date}
          {r.demo ? " · 示例记录" : ""}
        </span>
      </div>
      <div className="detail-content">
        <div className="detail-title">
          <div>
            <span className="section-kicker">{r.album || "随手记录"}</span>
            <input
              aria-label="记录标题"
              className="title-input"
              value={draft.title}
              onChange={(e) => update("title", e.target.value)}
            />
          </div>
          <button className="primary small" disabled={saving} onClick={save}>
            <Check size={16} />
            {saving ? "保存中" : "保存"}
          </button>
        </div>
        <div className="detail-fields">
          <label>
            地点
            <input
              placeholder="这段记忆发生在哪里？"
              value={draft.place || ""}
              onChange={(e) => update("place", e.target.value)}
            />
          </label>
          <label>
            日期
            <input
              type="date"
              value={draft.date || ""}
              onChange={(e) => update("date", e.target.value)}
            />
          </label>
          <label>
            旅行相册
            <input
              list="albums"
              placeholder="输入名称即可创建"
              value={draft.album || ""}
              onChange={(e) => update("album", e.target.value)}
            />
            <datalist id="albums">
              {albums.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </label>
        </div>
        <div className="location-tools">
          <div className="place-search">
            <input
              value={placeQuery}
              placeholder="搜索拍摄地点"
              onChange={(e) => setPlaceQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && searchPlace()}
            />
            <button
              className="text-btn"
              disabled={searching}
              onClick={searchPlace}
            >
              <Search size={14} />
              {searching ? "搜索中" : "搜索"}
            </button>
          </div>
          <button className="text-btn" onClick={position}>
            <MapPin size={14} /> 当前位置
          </button>
          <button className="text-btn" onClick={() => setShowMap(!showMap)}>
            <MapIcon size={14} />
            {showMap ? "收起地图" : "地图选点"}
          </button>
          {results.length > 0 && (
            <div className="place-results">
              {results.map((x) => (
                <button
                  key={x.place_id}
                  onClick={() => {
                    setDraft((d) => ({
                      ...d,
                      lat: Number(x.lat),
                      lon: Number(x.lon),
                      place: x.display_name.split(",").slice(0, 2).join(" · "),
                    }));
                    setResults([]);
                    setShowMap(true);
                  }}
                >
                  {x.display_name}
                </button>
              ))}
            </div>
          )}
          <div className="coord-row">
            <label>
              纬度
              <input
                type="number"
                min="-90"
                max="90"
                step="any"
                value={draft.lat ?? ""}
                onChange={(e) =>
                  update(
                    "lat",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
            </label>
            <label>
              经度
              <input
                type="number"
                min="-180"
                max="180"
                step="any"
                value={draft.lon ?? ""}
                onChange={(e) =>
                  update(
                    "lon",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
            </label>
            <span>
              {validLocation(draft.lat, draft.lon)
                ? "保存后点亮足迹"
                : "可从照片位置、地图或坐标设置"}
            </span>
          </div>
          {showMap && (
            <TravelMap
              focus={draft}
              height={240}
              pick={(p) =>
                setDraft((d) => ({
                  ...d,
                  lat: Number(p.lat.toFixed(6)),
                  lon: Number(p.lng.toFixed(6)),
                }))
              }
            />
          )}
        </div>
        <div className="caption-box">
          <div className="caption-head">
            <span>
              <NotebookPen size={16} /> 旅行文案
            </span>
            <button
              className="text-btn"
              onClick={() =>
                update(
                  "caption",
                  captionFor(
                    draft.place,
                    draft.theme || "自然",
                    draft.mood || "平静",
                  ),
                )
              }
            >
              生成文案
            </button>
          </div>
          <div className="caption-options">
            <label>
              主题
              <select
                value={draft.theme || "自然"}
                onChange={(e) => update("theme", e.target.value)}
              >
                {["自然", "城市", "海边", "人文"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              心情
              <select
                value={draft.mood || "平静"}
                onChange={(e) => update("mood", e.target.value)}
              >
                {["平静", "治愈", "快乐", "自由"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <span>本地生成 · 自由改写</span>
          </div>
          <textarea
            aria-label="旅行文案"
            placeholder="写下风景带给你的感受，或生成一段灵感…"
            value={draft.caption || ""}
            onChange={(e) => update("caption", e.target.value)}
          />
          <button
            className="text-btn copy-caption"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft.caption || "");
                setToast("文案已复制");
              } catch {
                setToast("无法访问剪贴板，请选中文字复制");
              }
            }}
          >
            <Copy size={13} /> 复制文案
          </button>
        </div>
        <div className="media-preview">
          {(r.mediaIds || []).map((id) => {
            const a = assets.find((x) => x.id === id);
            return a ? (
              <button
                onClick={() => setMediaId(id)}
                className={"media-thumb " + (id === mediaId ? "active" : "")}
                key={id}
              >
                <img src={a.thumbnail} alt={a.name} />
                <span>{a.name}</span>
              </button>
            ) : null;
          })}
        </div>
        <div className="record-bottom">
          <span>{r.demo ? "示例可自由编辑或删除" : "原始素材保存在本机"}</span>
          <button
            className="text-btn danger-text"
            onClick={() => deleteRecord(r.id)}
          >
            <Trash2 size={14} /> 删除记录
          </button>
        </div>
      </div>
    </div>
  );
}
