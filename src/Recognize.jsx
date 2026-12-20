import React, { useState } from "react";
import { Camera, Check, ImagePlus, MapPin, Sparkles, Upload } from "lucide-react";
import { identifyLandmark } from "./model.js";
import { analyzeImage } from "./vision.js";

export default function Recognize({ setPage, setToast }) {
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const [vision, setVision] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);

  const recognize = async (file) => {
    if (!file) return;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setResult(identifyLandmark(file.name));
    setVision(null);
    setAnalyzing(true);
    try {
      const out = await analyzeImage(file);
      setVision(out);
    } catch {
      setVision(null);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="page recognize-page">
      <section className="recognize-hero glass-panel">
        <div className="recognize-copy">
          <span className="section-kicker">TRAVEL VISION · V2</span>
          <h2>拍下风景，<em>让它说出名字。</em></h2>
          <p>上传一张旅行照片，Traveler 会从本地识图库里匹配可能的景点，并用本地模型分析画面内容。</p>
          <label className="primary recognize-upload"><Camera size={17}/> 拍照 / 上传照片<input type="file" accept="image/*" capture="environment" onChange={(e) => recognize(e.target.files[0])}/></label>
          <span className="recognize-tip"><Sparkles size={14}/> 全部在浏览器本地运行，照片不会上传。</span>
        </div>
        <div className="recognize-preview">
          {preview ? <img src={preview} alt="待识别照片"/> : <div className="recognize-placeholder"><ImagePlus size={34}/><strong>把照片放到这里</strong><span>支持 JPG、PNG、HEIC</span></div>}
        </div>
      </section>

      {result && (
        <section className="recognize-result glass-panel">
          <div className="result-cover"><img src={result.cover} alt=""/></div>
          <div className="result-content">
            <span className="section-kicker">MATCH FOUND · {Math.round(result.confidence * 100)}%</span>
            <h2>{result.name}</h2>
            <p><MapPin size={15}/> {result.city}</p>
            <div className="confidence"><i style={{width: `${result.confidence * 100}%`}}/></div>
            <span className="result-summary">{result.summary}</span>
            <div className="result-actions">
              <button className="primary small" onClick={() => { setToast("识别结果已加入记录草稿"); setPage("records"); }}><Check size={15}/> 加入旅行记录</button>
              <button className="text-btn" onClick={() => setResult(null)}>重新识别</button>
            </div>
          </div>
        </section>
      )}

      <section className="vision-card glass-panel">
        <div className="vision-head">
          <span className="section-kicker">LOCAL VISION</span>
          <h3>画面分析</h3>
        </div>
        {analyzing && <p className="vision-note">正在本地分析画面…（首次会下载约 15MB 模型，之后走缓存）</p>}
        {!analyzing && vision?.mode === "model" && (
          <>
            <div className="vision-tags">
              {vision.results.map((r) => (
                <span key={r.label} className="vision-tag">
                  {r.zh} <i>{Math.round(r.score * 100)}%</i>
                </span>
              ))}
            </div>
            <p className="vision-note">由浏览器本地图像分类模型推理，照片未离开设备。</p>
          </>
        )}
        {!analyzing && vision?.mode === "pixel" && (
          <>
            <div className="vision-tags">
              {(vision.pixels?.tags || ["画面较均衡"]).map((t) => <span key={t} className="vision-tag">{t}</span>)}
            </div>
            <p className="vision-note">分类模型暂不可用（首次需联网下载模型），已降级为本地像素分析。</p>
          </>
        )}
        {!analyzing && !vision && <p className="vision-note">上传照片后开始分析。</p>}
      </section>

      <section className="recognize-tips">
        <div><Upload size={18}/><strong>上传原图</strong><span>文件名里的地点线索会帮助匹配</span></div>
        <div><Sparkles size={18}/><strong>即时反馈</strong><span>几秒内看到候选景点和置信度</span></div>
        <div><MapPin size={18}/><strong>继续记录</strong><span>识别后可以补充日期与旅途文案</span></div>
      </section>
    </div>
  );
}
