import JSZip from "jszip";
export function openStore(name = "manyu-local-v1") {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("state");
      req.result.createObjectStore("assets", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function saveState(db, state, assets = []) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["state", "assets"], "readwrite");
    tx.objectStore("state").put(state, "app");
    for (const asset of assets) tx.objectStore("assets").put(asset);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("保存已中断"));
  });
}
export async function readState(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["state", "assets"]);
    const s = tx.objectStore("state").get("app"),
      a = tx.objectStore("assets").getAll();
    tx.oncomplete = () => resolve({ state: s.result, assets: a.result });
    tx.onerror = () => reject(tx.error);
  });
}
export async function makeBackup(db) {
  const { state, assets } = await readState(db);
  const zip = new JSZip();
  zip.file(
    "manifest.json",
    JSON.stringify({
      format: "manyu",
      version: 1,
      state,
      assets: assets.map(({ blob, ...rest }) => rest),
    }),
  );
  for (const a of assets) zip.file(`media/${a.id}`, await a.blob.arrayBuffer());
  return zip.generateAsync({ type: "uint8array", compression: "STORE" });
}
export async function restoreBackup(db, bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file("manifest.json");
  if (!entry) throw new Error("不是Traveler备份文件");
  const data = JSON.parse(await entry.async("string"));
  if (
    data.format !== "manyu" ||
    data.version !== 1 ||
    !Array.isArray(data.state?.records) ||
    !Array.isArray(data.state?.notes) ||
    !Array.isArray(data.state?.clips) ||
    !Array.isArray(data.assets)
  )
    throw new Error("备份格式不完整");
  const strings = (item, keys) => keys.every(key => item[key] == null || typeof item[key] === 'string');
  for (const list of [data.state.records, data.state.notes, data.state.clips]) {
    const seen = new Set();
    for (const item of list) {
      if (!item || typeof item.id !== 'string' || seen.has(item.id)) throw Error('备份内容无效');
      seen.add(item.id);
    }
  }
  if (data.state.profile && !strings(data.state.profile, ['name','bio'])) throw Error('个人资料格式无效');
  for (const r of data.state.records) {
    if (!strings(r,['title','place','album','caption','date']) || (r.mediaIds != null && !Array.isArray(r.mediaIds))) throw Error('记录格式无效');
  }
  for (const n of data.state.notes) {
    if (!strings(n,['title','text','album','updated']) || (n.tasks != null && (!Array.isArray(n.tasks) || n.tasks.some(t=>!t || typeof t.id!=='string' || typeof t.text!=='string')))) throw Error('手记格式无效');
  }
  for (const c of data.state.clips) {
    if (typeof c.assetId!=='string' || !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.start<0 || c.end<=c.start) throw Error('剪辑时间范围无效');
  }
  const assets = [];
  const ids = new Set();
  for (const a of data.assets) {
    if (!a || typeof a.id !== "string" || ids.has(a.id) || typeof a.type!=='string' || typeof a.name!=='string')
      throw new Error("备份素材 ID 无效");
    ids.add(a.id);
    const f = zip.file(`media/${a.id}`);
    if (!f) throw new Error("备份缺少素材，原数据未修改");
    assets.push({
      ...a,
      blob: new Blob([await f.async("uint8array")], { type: a.type }),
    });
  }
  for (const r of data.state.records)
    for (const id of r.mediaIds || [])
      if (!ids.has(id)) throw new Error("记录引用的素材不存在");
  for (const c of data.state.clips)
    if (c.assetId && !ids.has(c.assetId)) throw new Error("剪辑素材不存在");
  if (data.state.musicId && !ids.has(data.state.musicId))
    throw new Error("配乐素材不存在");
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["state", "assets"], "readwrite");
    tx.objectStore("assets").clear();
    tx.objectStore("state").put(data.state, "app");
    assets.forEach((a) => tx.objectStore("assets").put(a));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
