import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, ArrowUpRight, Globe2 } from "lucide-react";
import { validLocation } from "./model.js";
export function Globe({ records, onPick, compact = false }) {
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
    located.forEach((r) => {
      const phi = ((90 - r.lat) * Math.PI) / 180,
        theta = ((Number(r.lon) + 180) * Math.PI) / 180;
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
      marker.userData.record = r;
      group.add(marker);
      markers.push(marker);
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
  }, [records]);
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
    const tiles = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "© OpenStreetMap contributors", maxZoom: 19 },
    ).addTo(map);
    tiles.on("tileerror", () => setTileError(true));
    tiles.on("tileload", () => setTileError(false));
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
    // 已点亮的区域：按 0.002° 网格绘制半透明方块
    const litCells = Object.values(lit || {});
    if (litCells.length) {
      const STEP = 0.002;
      const renderer = L.canvas({ padding: 0.5 });
      litCells.forEach((c) => {
        if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) return;
        L.rectangle(
          [
            [c.lat - STEP / 2, c.lng - STEP / 2],
            [c.lat + STEP / 2, c.lng + STEP / 2],
          ],
          {
            renderer,
            stroke: false,
            fillColor: "#5b7cfa",
            fillOpacity: 0.32,
            interactive: false,
          },
        ).addTo(map);
      });
    }
    if (litCells.length) {
      map.fitBounds(
        litCells.map((c) => [c.lat, c.lng]),
        { padding: [45, 45], maxZoom: 16 },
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
