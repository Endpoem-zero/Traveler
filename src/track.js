/**
 * 足迹点亮：按"城市/地区"点亮，不是网格。
 * 走 GPS → 反查当前所在城市 → 该城市记一次点亮；点亮后在地球与地图上显示黄标。
 * 反查用 OpenStreetMap Nominatim（只读，不传用户素材）；结果缓存在内存，避免重复请求。
 */

import { nearestCity } from "./cities.js";

/** 与上次查询的距离阈值（米）：走出这个范围才再次反查城市 */
export const CITY_RADIUS = 4000;

export function emptyTrack() {
  return { cities: {}, last: null, total: 0 };
}

/** 两点距离（米），haversine */
export function distanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** 已点亮城市列表 */
export function litCities(track) {
  return Object.values(track?.cities || {});
}

export function litCount(track) {
  return Object.keys(track?.cities || {}).length;
}

/**
 * 反查城市名（Nominatim reverse）。
 * 返回 { name, lat, lng } 或 null。
 */
export async function reverseCity(lat, lng, signal) {
  const url =
    `https://nominatim.openstreetmap.org/reverse?format=json&zoom=10` +
    `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&accept-language=zh`;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const a = data.address || {};
    const name =
      a.city ||
      a.town ||
      a.village ||
      a.municipality ||
      a.county ||
      a.state ||
      data.name ||
      "";
    if (!name) return null;
    // 以城市中心而非用户位置作为黄标落点
    return {
      name,
      lat: Number(data.lat) || lat,
      lng: Number(data.lon) || lng,
    };
  } catch {
    // 网络不可用/限流：退回内置城市表，取最近城市（180km 内）
    return fallbackCity(lat, lng);
  }
}

/** 离线兜底：内置城市表最近匹配 */
export function fallbackCity(lat, lng) {
  const c = nearestCity(lat, lng, 180);
  if (!c) return null;
  return { name: c.name, lat: c.lat, lng: c.lng, source: "offline" };
}

/**
 * 记录一个 GPS 点。
 * 只有进入新城市（或明确不同区域）才点亮；返回 { track, added, needCity }。
 * needCity=true 表示调用方应尽快反查城市名。
 */
export function recordPoint(track, lat, lng, accuracy = null, at = Date.now()) {
  const base = track || emptyTrack();
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { track: base, added: false, needCity: false };
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { track: base, added: false, needCity: false };
  }
  const last = base.last;
  const far = !last || distanceMeters(last, { lat, lng }) > CITY_RADIUS;
  return {
    track: { ...base, last: { lat, lng, accuracy, at }, total: (base.total || 0) + 1 },
    added: false,
    needCity: far,
  };
}

/** 把一个城市点亮（已存在则不重复） */
export function lightCity(track, city, at = Date.now()) {
  const base = track || emptyTrack();
  if (!city?.name) return { track: base, added: false };
  if (base.cities?.[city.name]) return { track: base, added: false };
  return {
    track: {
      ...base,
      cities: {
        ...(base.cities || {}),
        [city.name]: { name: city.name, lat: city.lat, lng: city.lng, at },
      },
    },
    added: true,
  };
}

export function isGeolocationAvailable() {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

/**
 * 持续定位。onPoint(lat, lng, accuracy) 触发；
 * 返回停止函数。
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
