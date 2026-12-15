import React, { useEffect, useState } from "react";
import {
  Download,
  Upload,
  Trash2,
  ChevronRight,
  HardDrive,
  ShieldCheck,
  Check,
} from "lucide-react";
import { makeBackup, restoreBackup, saveState, readState } from "./storage.js";
import { download, initialState } from "./model.js";
export default function SettingsPage({
  state,
  setState,
  db,
  assets,
  setAssets,
  setToast,
  removeDemo,
}) {
  const [busy, setBusy] = useState(""),
    [persistent, setPersistent] = useState(false),
    [estimate, setEstimate] = useState(null);
  const backgrounds = [
    ["aurora", "极光", "/images/aurora.jpg"],
    ["lake", "湖泊", "/images/lake.jpg"],
    ["alps", "山脉", "/images/alps.jpg"],
    ["japan", "日本", "/images/japan.jpg"],
    ["earth", "星空", "/images/earth.jpg"],
  ];
  const setAvatar = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setState((s) => ({ ...s, profile: { ...s.profile, avatar: reader.result } }));
    reader.readAsDataURL(file);
  };
  const setBackground = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setState((s) => ({ ...s, profile: { ...s.profile, background: "custom", customBackground: reader.result } }));
    reader.readAsDataURL(file);
  };
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistent);
    navigator.storage?.estimate?.().then(setEstimate);
  }, [assets]);
  const bytes = assets.reduce((s, a) => s + a.blob.size, 0),
    size =
      bytes > 1024 * 1024 * 1024
        ? (bytes / 1024 ** 3).toFixed(2) + " GB"
        : (bytes / 1024 ** 2).toFixed(1) + " MB";
  const exportData = async () => {
    setBusy("正在打包原始素材…");
    try {
      await saveState(db, state, assets);
      const b = await makeBackup(db);
      download(
        b,
        "Traveler完整备份-" + new Date().toISOString().slice(0, 10) + ".zip",
        "application/zip",
      );
      setToast("完整备份已导出");
    } catch (e) {
      setToast("备份失败：" + e.message);
    } finally {
      setBusy("");
    }
  };
  const importData = async (file) => {
    if (
      !file ||
      !confirm(
        "导入备份将替换此浏览器里的全部Traveler数据。建议先导出当前备份。确定继续？",
      )
    )
      return;
    setBusy("正在校验并恢复备份…");
    try {
      await restoreBackup(db, await file.arrayBuffer());
      const r = await readState(db);
      setState({ ...initialState(), ...r.state });
      setAssets(r.assets);
      setToast("完整备份已恢复");
    } catch (e) {
      setToast("恢复失败，原数据未修改：" + e.message);
    } finally {
      setBusy("");
    }
  };
  const persist = async () => {
    try {
      if (!navigator.storage?.persist) {
        setToast("此浏览器不提供持久存储申请，请定期备份");
        return;
      }
      const ok = await navigator.storage.persist();
      setPersistent(ok);
      setToast(
        ok
          ? "已获得浏览器持久存储权限"
          : "浏览器尚未授予持久存储，仍可正常保存和备份",
      );
    } catch (e) {
      setToast("申请失败：" + e.message);
    }
  };
  return (
    <div className="page settings-page">
      <div className="settings-grid">
        <section className="settings-card profile-card">
          <div className="settings-card-head">
            <div>
              <span className="section-kicker">YOUR LITTLE ISLAND</span>
              <h2>关于你</h2>
            </div>
            <ShieldCheck size={20} />
          </div>
          <div className="profile-edit">
            <label className="avatar large avatar-picker">{state.profile.avatar ? <img src={state.profile.avatar} alt="当前头像" /> : state.profile.name?.slice(0, 1) || "旅"}<input type="file" accept="image/*" onChange={(e) => setAvatar(e.target.files[0])} /></label>
            <div>
              <input
                aria-label="昵称"
                maxLength={30}
                value={state.profile.name}
                onChange={(e) =>
                  setState((s) => ({
                    ...s,
                    profile: { ...s.profile, name: e.target.value },
                  }))
                }
              />
              <input
                aria-label="个人签名"
                maxLength={100}
                value={state.profile.bio}
                onChange={(e) =>
                  setState((s) => ({
                    ...s,
                    profile: { ...s.profile, bio: e.target.value },
                  }))
                }
              />
            </div>
          </div>
          <div className="background-picker"><span>背景氛围</span><div>{backgrounds.map(([id, label, image]) => <button key={id} className={`${state.profile.background === id ? "selected " : ""}${id === "earth" ? "stars-option" : ""}`} style={id === "earth" ? undefined : { backgroundImage: `url(${image})` }} onClick={() => setState((s) => ({ ...s, profile: { ...s.profile, background: id } }))}>{label}</button>)}<label className={`custom-background ${state.profile.background === "custom" ? "selected" : ""}`} style={state.profile.customBackground ? { backgroundImage: `url(${state.profile.customBackground})` } : undefined}>自定义<input type="file" accept="image/*" onChange={(e) => setBackground(e.target.files[0])} /></label></div></div>
          <p className="settings-help">
            这里是你的本地个人空间。无需注册，也没有人打扰。
          </p>
        </section>
        <section className="settings-card">
          <div className="settings-card-head">
            <div>
              <span className="section-kicker">LOCAL STORAGE</span>
              <h2>把回忆好好保存</h2>
            </div>
            <span className="status-pill">
              <i /> 本地存储
            </span>
          </div>
          <div className="storage-meter">
            <div>
              <span>{assets.length} 个原始素材</span>
              <strong>{size}</strong>
            </div>
            <div className="meter">
              <i
                style={{
                  width: estimate?.quota
                    ? Math.max(
                        0.5,
                        Math.min(
                          100,
                          ((estimate.usage || 0) / estimate.quota) * 100,
                        ),
                      ) + "%"
                    : "0%",
                }}
              />
            </div>
            <small>
              {estimate?.quota
                ? "浏览器可用配额约 " +
                  (estimate.quota / 1024 ** 3).toFixed(1) +
                  " GB"
                : "正在读取存储配额"}{" "}
              · 资料保存在当前浏览器
            </small>
          </div>
          <div className="settings-actions">
            <button disabled={!!busy} onClick={exportData}>
              <Download size={17} /> 导出完整备份 <ChevronRight size={15} />
            </button>
            <label className={busy ? "disabled" : ""}>
              <Upload size={17} /> 导入备份{" "}
              <input
                disabled={!!busy}
                type="file"
                accept=".zip"
                onChange={(e) => {
                  importData(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              <ChevronRight size={15} />
            </label>
            <button onClick={persist} disabled={persistent}>
              <HardDrive size={17} />
              {persistent ? "已获得持久存储权限" : "申请持久存储"}
              <ChevronRight size={15} />
            </button>
          </div>
          {busy && (
            <p role="status" className="hint">
              {busy}
            </p>
          )}
          <p className="settings-help">
            备份包含原始照片、视频、足迹、手记和剪辑草稿。不同设备独立保存，可用备份迁移；清除浏览器数据前请导出备份。
          </p>
        </section>
        <section className="settings-card">
          <div className="settings-card-head">
            <div>
              <span className="section-kicker">A LITTLE INSPIRATION</span>
              <h2>示例内容</h2>
            </div>
          </div>
          <p className="settings-help">
            内置的旅行记录和手记仅用于展示。你可以移除它们，从自己的第一段回忆开始。
          </p>
          <button
            className="danger-btn"
            disabled={
              !state.records.some((r) => r.demo) &&
              !state.notes.some((n) => n.demo)
            }
            onClick={removeDemo}
          >
            <Trash2 size={16} /> 移除示例记录与手记
          </button>
        </section>
        <section className="settings-card">
          <div className="settings-card-head">
            <div>
              <span className="section-kicker">ABOUT TRAVELER</span>
              <h2>Traveler · V1.0.0</h2>
            </div>
          </div>
          <div className="about-lines">
            <span>照片和文案本地处理，不上传到 AI 服务。</span>
            <span>地图和地点搜索使用 OpenStreetMap。</span>
            <span>风景灵感摄影来自 Unsplash，内置照片已缓存。</span>
            <span>视频在本机实时编码，格式由浏览器支持决定。</span>
          </div>
        </section>
      </div>
    </div>
  );
}
