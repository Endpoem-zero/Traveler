/**
 * 足迹点亮：把 GPS 走过的区域按固定网格点亮。
 * 用网格而不是连续轨迹，是为了让「去过哪里」可累积、可去重、可持久化。
 */

/** 网格边长（度）。0.002° ≈ 220m，步行经过一个街区就会点亮一格。 */
export const TRACK_STEP = 0.002;

/** 空轨迹 */
export function emptyTrack() {
  return { lit: {}, last: null, total: 0 };
}

/** 经纬度 → 网格键 */
export function cellKey(lat, lng, step = TRACK_STEP) {
  return `${Math.floor(lat / step)}|${Math.floor(lng / step)}`;
}

/** 网格键 → 格子中心点 */
export function cellCenter(key, step = TRACK_STEP) {
  const [a, b] = key.split("|").map(Number);
  return { lat: (a + 0.5) * step, lng: (b + 0.5) * step };
}

/**
 * 记录一个 GPS 点。只有进入新格子时 lit 才变化，避免高空刷新触发频繁保存。
 * 返回 { track, added }，added 表示是否点亮了新格子。
 */
export function recordPoint(track, lat, lng, accuracy = null, at = Date.now()) {
  const base = track || emptyTrack();
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { track: base, added: false };
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return { track: base, added: false };

  const key = cellKey(lat, lng);
  if (base.lit[key]) {
    return {
      track: { ...base, last: { lat, lng, accuracy, at }, total: (base.total || 0) + 1 },
      added: false,
    };
  }
  const lit = { ...base.lit, [key]: { lat, lng, at } };
  return {
    track: { ...base, lit, last: { lat, lng, accuracy, at }, total: (base.total || 0) + 1 },
    added: true,
  };
}

/** 已点亮的格子数组 */
export function litCells(track, step = TRACK_STEP) {
  const lit = track?.lit || {};
  return Object.keys(lit).map((k) => ({ key: k, ...cellCenter(k, step) }));
}

/** 点亮格数 */
export function litCount(track) {
  return Object.keys(track?.lit || {}).length;
}

/** 是否正在记录（由 UI 持有，不持久化） */
export function isGeolocationAvailable() {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

/**
 * 启动持续定位。返回停止函数。
 * 位置更新较频繁（1s 级别），仅在进入新格子时触发 onPoint 的 added=true。
 */
export function watchPosition(onPoint, onError, onState) {
  if (!isGeolocationAvailable()) {
    onError?.(new Error("当前浏览器不支持定位"));
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      onPoint(latitude, longitude, accuracy);
    },
    (err) => onError?.(err),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
  );
  onState?.("watching");
  return () => {
    navigator.geolocation.clearWatch(id);
    onState?.("stopped");
  };
}
