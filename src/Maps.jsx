import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, ArrowUpRight, Globe2 } from "lucide-react";
import { validLocation } from "./model.js";
export function Globe({ records, onPick, lit = [], compact = false }) {
  const ref = useRef(),
    pick = useRef(onPick);
  pick.current = onPick;
  const [failed, setFailed] = useState(false);
  const located = records.filter((r) => validLocation(r.lat, r.lon));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.z = 3.25;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const group = new THREE.Group();
    group.rotation.y = -0.2;
    scene.add(group);
    const texture = new THREE.TextureLoader().load("/images/earth.jpg");
    texture.colorSpace = THREE.SRGBColorSpace;
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }),
    );
    group.add(globe);
    scene.add(new THREE.AmbientLight(0xc9e7d6, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(-3, 3, 4);
    scene.add(key);
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.045, 48, 32),
      new THREE.MeshBasicMaterial({
        color: 0x82c3af,
        opacity: 0.12,
        transparent: true,
        side: THREE.BackSide,
      }),
    );
    group.add(atmosphere);
    const markers = [];
    // 统一的黄标：记录与点亮城市共用同一套几何/材质，肉眼完全一致
    const addMarker = (lat, lng, record) => {
      const phi = ((90 - lat) * Math.PI) / 180,
        theta = ((Number(lng) + 180) * Math.PI) / 180;
      const pos = new THREE.Vector3(
        -Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      );
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.027, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd689 }),
      );
      marker.position.copy(pos).multiplyScalar(1.025);
      if (record) marker.userData.record = record;
      group.add(marker);
      if (record) markers.push(marker);
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.035, 0.045, 24),
        new THREE.MeshBasicMaterial({
          color: 0xffd689,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65,
        }),
      );
      halo.position.copy(pos).multiplyScalar(1.025);
      halo.lookAt(pos.clone().multiplyScalar(2));
      group.add(halo);
    };
    located.forEach((r) => addMarker(r.lat, r.lon, r));
    // 点亮的城市：同款黄标（不绑定记录，只做视觉标记）
    (lit || []).forEach((c) => {
      if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
      addMarker(c.lat, c.lng);
    });
    let dragging = false,
      lastX = 0,
      lastY = 0,
      moved = 0;
    const ray = new THREE.Raycaster();
    const down = (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      moved = 0;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX,
        dy = e.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      group.rotation.y += dx * 0.006;
      group.rotation.x = Math.max(
        -1,
        Math.min(1, group.rotation.x + dy * 0.003),
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = (e) => {
      dragging = false;
      if (moved < 5) {
        const rect = el.getBoundingClientRect();
        ray.setFromCamera(
          new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            (-(e.clientY - rect.top) / rect.height) * 2 + 1,
          ),
          camera,
        );
        const hits = ray.intersectObjects([...markers, globe]);
        if (hits[0]?.object.userData.record)
          pick.current?.(hits[0].object.userData.record);
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.position.z = w / h < 0.8 ? 4.1 : 3.25;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame;
    const render = () => {
      if (!dragging && !reduced && !document.hidden) group.rotation.y += 0.0006;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    render();
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      texture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [records, lit]);
  return (
    <div className={"globe-wrap " + (compact ? "compact-globe" : "")}>
      <div className="globe-heading">
        <span>
          <span className="live-dot" /> 我的世界
        </span>
        <Globe2 size={16} />
      </div>
      <div
        className="globe-canvas"
        ref={ref}
        aria-label="可拖动旋转的足迹地球"
      />
      {failed && (
        <div className="globe-fallback">
          <img src="/images/earth.jpg" alt="地球地图" />
          <p>当前设备使用静态地图，可点击下方地点查看。</p>
        </div>
      )}
      <div className="globe-bottom">
        <div>
          <strong>{located.length.toString().padStart(2, "0")}</strong>
          <span>个点亮的地点</span>
        </div>
        <p>
          世界很大，慢慢留下足迹。
          <br />
          <small>拖动旋转 · 点击金色标记</small>
        </p>
      </div>
      {!compact && (
        <div className="globe-accessible-points">
          {located.map((r) => (
            <button key={r.id} onClick={() => onPick?.(r)}>
              <MapPin size={13} />
              {r.place || "拍摄地点"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const EMPTY_RECORDS = [];
export function TravelMap({
  records = EMPTY_RECORDS,
  focus,
  pick,
  onRecord,
  lit,
  height = 420,
}) {
  const ref = useRef(),
    mapRef = useRef(),
    pickRef = useRef(pick),
    recordRef = useRef(onRecord);
  pickRef.current = pick;
  recordRef.current = onRecord;
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    const map = L.map(ref.current, { scrollWheelZoom: true }).setView(
      [30, 25],
      2,
    );
    mapRef.current = map;
    // 底图源链：OSM 官方瓦片在部分网络不可达（整块白板），依次降级到 Esri / 高德。
    // Esri 为 WGS84，与项目记录的 GPS 坐标对齐；高德为 GCJ-02，仅作最后的可用性兜底。
    const TILE_SOURCES = [
      {
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        options: { attribution: "Tiles © Esri", maxZoom: 19 },
      },
      {
        url: "https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}",
        options: { attribution: "© 高德地图", subdomains: "1234", maxZoom: 18 },
      },
      {
        url: "https://tile.openstreetmap.de/{z}/{x}/{y}.png",
        options: { attribution: "© OpenStreetMap contributors", maxZoom: 19 },
      },
    ];
    let sourceIdx = 0;
    let activeTiles = null;
    let failedTiles = 0;
    const attachTiles = () => {
      const src = TILE_SOURCES[sourceIdx];
      const layer = L.tileLayer(src.url, src.options).addTo(map);
      activeTiles = layer;
      layer.on("tileerror", () => {
        failedTiles += 1;
        setTileError(true);
        if (failedTiles >= 3 && sourceIdx < TILE_SOURCES.length - 1) {
          failedTiles = 0;
          map.removeLayer(layer);
          sourceIdx += 1;
          attachTiles();
        }
      });
      layer.on("tileload", () => setTileError(false));
    };
    attachTiles();
    let chosen;
    const located = records.filter((r) => validLocation(r.lat, r.lon));
    located.forEach((r) => {
      const popup = document.createElement("div");
      popup.textContent = r.place || "拍摄地点";
      L.circleMarker([r.lat, r.lon], {
        radius: 7,
        color: "#fff",
        fillColor: "#315c49",
        fillOpacity: 1,
        weight: 3,
      })
        .addTo(map)
        .bindTooltip(popup)
        .on("click", () => recordRef.current?.(r));
    });
    // 已点亮的城市：金色标记 + 小光环，与「点亮」语义一致
    const litCities = Array.isArray(lit) ? lit : Object.values(lit || {});
    litCities.forEach((c) => {
      if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
      L.circleMarker([c.lat, c.lng], {
        radius: 7,
        color: "#fff",
        weight: 3,
        fillColor: "#ffd689",
        fillOpacity: 1,
      })
        .addTo(map)
        .bindTooltip(c.name || "已点亮");
    });
    if (litCities.length) {
      map.fitBounds(
        litCities.map((c) => [c.lat, c.lng]),
        { padding: [45, 45], maxZoom: 15 },
      );
    } else if (located.length) {
      map.fitBounds(located.map((r) => [r.lat, r.lon]), { padding: [45, 45], maxZoom: 7 });
    }
    if (pickRef.current)
      map.on("click", (e) => {
        if (chosen) chosen.remove();
        chosen = L.circleMarker(e.latlng, {
          radius: 8,
          color: "#fff",
          fillColor: "#315c49",
          fillOpacity: 1,
        }).addTo(map);
        pickRef.current(e.latlng);
      });
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [records, lit]);
  useEffect(() => {
    if (focus && validLocation(focus.lat, focus.lon) && mapRef.current) {
      const map = mapRef.current;
      map.setView([focus.lat, focus.lon], 8);
      const m = L.circleMarker([focus.lat, focus.lon], {
        radius: 9,
        color: "#fff",
        fillColor: "#d8ad58",
        fillOpacity: 1,
      }).addTo(map);
      return () => m.remove();
    }
  }, [focus?.lat, focus?.lon]);
  return (
    <div className="map-container">
      <div style={{ height }} className="leaflet-map" ref={ref} />
      {tileError && (
        <span className="map-notice">地图底图加载不稳定，位置标记仍保留。</span>
      )}
      {pick && <span className="map-notice">点击地图设置拍摄地点</span>}
    </div>
  );
}
