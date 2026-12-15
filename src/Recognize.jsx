import React, { useState } from "react";
import { Camera, Check, ImagePlus, MapPin, Sparkles, Upload } from "lucide-react";
import { identifyLandmark } from "./model.js";

export default function Recognize({ setPage, setToast }) {
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const recognize = (file) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setResult(identifyLandmark(file.name));
  };
  return <div className="page recognize-page">
    <section className="recognize-hero glass-panel">
      <div className="recognize-copy">
        <span className="section-kicker">TRAVEL VISION · V2</span>
        <h2>拍下风景，<em>让它说出名字。</em></h2>
        <p>上传一张旅行照片，Traveler 会从本地识图库里匹配可能的景点。</p>
        <label className="primary recognize-upload"><Camera size={17}/> 拍照 / 上传照片<input type="file" accept="image/*" capture="environment" onChange={(e) => recognize(e.target.files[0])}/></label>
        <span className="recognize-tip"><Sparkles size={14}/> 当前为离线识别演示，照片不会上传。</span>
      </div>
      <div className="recognize-preview">
        {preview ? <img src={preview} alt="待识别照片"/> : <div className="recognize-placeholder"><ImagePlus size={34}/><strong>把照片放到这里</strong><span>支持 JPG、PNG、HEIC</span></div>}
      </div>
    </section>
    {result && <section className="recognize-result glass-panel">
      <div className="result-cover"><img src={result.cover} alt=""/></div>
      <div className="result-content"><span className="section-kicker">MATCH FOUND · {Math.round(result.confidence * 100)}%</span><h2>{result.name}</h2><p><MapPin size={15}/> {result.city}</p><div className="confidence"><i style={{width: `${result.confidence * 100}%`}}/></div><span className="result-summary">{result.summary}</span><div className="result-actions"><button className="primary small" onClick={() => { setToast("识别结果已加入记录草稿"); setPage("records"); }}><Check size={15}/> 加入旅行记录</button><button className="text-btn" onClick={() => setResult(null)}>重新识别</button></div></div>
    </section>}
    <section className="recognize-tips"><div><Upload size={18}/><strong>上传原图</strong><span>文件名里的地点线索会帮助匹配</span></div><div><Sparkles size={18}/><strong>即时反馈</strong><span>几秒内看到候选景点和置信度</span></div><div><MapPin size={18}/><strong>继续记录</strong><span>识别后可以补充日期与旅途文案</span></div></section>
  </div>;
}
