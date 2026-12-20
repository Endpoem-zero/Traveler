/**
 * 本地视觉分析（AI 可选增强）。
 * 优先尝试 Transformers.js 的 MobileNetV2 图像分类（浏览器端推理，照片不上传）。
 * 模型不可用（首次需下载 ~15MB、离线或网络受限）时，退回本地像素分析，界面如实标注。
 */

const LABEL_ZH = {
  seashore: "海边", beach: "海滩", lakeside: "湖畔", valley: "山谷", alp: "高山",
  mountain: "山脉", volcano: "火山", cliff: "悬崖", geyser: "地热", coral_reef: "珊瑚礁",
  sandbar: "沙洲", promontory: "海角", palace: "宫殿", castle: "城堡", monastery: "寺庙",
  church: "教堂", mosque: "清真寺", bridge: "桥", suspension_bridge: "吊桥",
  street: "街道", alley: "小巷", marketplace: "集市", shopping_center: "商圈",
  boathouse: "水边小屋", lakeshore: "湖岸", garden: "花园", greenhouse: "温室",
  forest: "森林", bamboo: "竹林", maple: "枫树", cliff_dwelling: "崖居",
  pier: "码头", marina: "码头", wreck: "沉船", vessel: "船", canoe: "独木舟",
  island: "岛屿", islet: "小岛", peak: "山峰", glacier: "冰川",
  sunrise: "日出", sunset: "日落", dusk: "黄昏", night: "夜晚",
  snow: "雪景", rain: "雨景", fog: "雾", cloud: "云",
  ballroom: "大厅", library: "图书馆", museum: "博物馆",
};

export function zhLabel(en = "") {
  const k = String(en).toLowerCase().replace(/\s+/g, "_");
  if (LABEL_ZH[k]) return LABEL_ZH[k];
  for (const key of Object.keys(LABEL_ZH)) {
    if (k.includes(key)) return LABEL_ZH[key];
  }
  return en.replace(/_/g, " ");
}

let classifierPromise = null;

/** 尝试加载分类模型；失败返回 null（不抛错，调用方降级） */
export async function loadClassifier() {
  if (classifierPromise) return classifierPromise;
  classifierPromise = (async () => {
    try {
      const mod = await import("@xenova/transformers");
      const { pipeline, env } = mod;
      if (env) {
        env.useBrowserCache = true;
        env.allowLocalModels = false;
      }
      const pipe = await pipeline("image-classification", "Xenova/mobilenet_v2_1.0_224", {
        quantized: true,
      });
      return pipe;
    } catch {
      return null;
    }
  })();
  return classifierPromise;
}

/** 用模型对图片 blob 分类，返回 [{label, score}] */
export async function classifyWithModel(blob) {
  const pipe = await loadClassifier();
  if (!pipe) return null;
  const url = URL.createObjectURL(blob);
  try {
    const out = await pipe(url, { topk: 5 });
    return out.map((r) => ({ label: r.label, zh: zhLabel(r.label), score: r.score }));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 本地像素分析：读取主色调/亮度/对比度，给出可解释的提示 */
export async function analyzePixels(blob) {
  try {
    const bmp = await createImageBitmap(blob);
    const size = 48;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bmp, 0, 0, size, size);
    bmp.close?.();
    const { data } = ctx.getImageData(0, 0, size, size);
    let r = 0, g = 0, b = 0, lum = 0, sat = 0;
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const R = data[i], G = data[i + 1], B = data[i + 2];
      r += R; g += G; b += B;
      const L = 0.299 * R + 0.587 * G + 0.114 * B;
      lum += L;
      const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
      sat += mx ? (mx - mn) / mx : 0;
    }
    r /= n; g /= n; b /= n; lum /= n; sat /= n;
    const maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
    const hue = maxc === minc ? 0 : (maxc === r ? ((g - b) / (maxc - minc)) % 6 : maxc === g ? (b - r) / (maxc - minc) + 2 : (r - g) / (maxc - minc) + 4) * 60;

    const tags = [];
    if (b > r + 12 && b > g) tags.push("偏蓝：可能含天空或海面");
    if (g > r && g > b && sat > 0.18) tags.push("偏绿：可能含植被或山野");
    if (lum < 60) tags.push("较暗：可能为夜景或室内");
    if (lum > 175) tags.push("较亮：可能为晴天或雪景");
    if (sat < 0.12) tags.push("低饱和：画面偏灰或雾感");
    if (hue >= 15 && hue <= 45 && sat > 0.25) tags.push("暖色：可能为黄昏或秋景");

    return {
      avg: { r: Math.round(r), g: Math.round(g), b: Math.round(b) },
      lum: Math.round(lum),
      sat: Number(sat.toFixed(2)),
      tags,
    };
  } catch {
    return null;
  }
}

/** 统一入口：优先模型，失败退回像素分析 */
export async function analyzeImage(blob) {
  const model = await classifyWithModel(blob);
  if (model && model.length) {
    return { mode: "model", results: model };
  }
  const pixels = await analyzePixels(blob);
  return { mode: "pixel", pixels };
}

/**
 * 把视觉分析结果翻译成「记录主题 / 情绪 / 标签」，供导入记录时自动填充。
 * 模型结果（标签）与像素结果（色调）都能给出建议；无法判断时返回 null 字段，调用方保持原值。
 */
export function suggestFromVision(vision) {
  if (!vision) return { theme: null, mood: null, tags: [], caption: "" };

  const labels = [];
  if (vision.mode === "model") {
    vision.results.forEach((r) => labels.push(String(r.label).toLowerCase().replace(/\s+/g, "_")));
  } else if (vision.mode === "pixel") {
    vision.pixels?.tags?.forEach((t) => labels.push(String(t)));
  }
  const has = (...keys) => keys.some((k) => labels.some((l) => l.includes(k)));

  let theme = null;
  if (has("seashore", "beach", "coral_reef", "sandbar", "lakeshore", "seashore", "海边", "海面")) theme = "海边";
  else if (has("palace", "castle", "monastery", "church", "mosque", "street", "marketplace", "bridge", "tower", "arch", "建筑", "城市")) theme = "人文";
  else if (has("alp", "valley", "mountain", "peak", "glacier", "forest", "volcano", "cliff", "garden", "湖畔", "山", "森林", "雪景")) theme = "自然";
  else if (has("street", "downtown")) theme = "城市";

  let mood = null;
  if (has("sunrise", "sunset", "dusk", "暖色", "黄昏")) mood = "治愈";
  else if (has("snow", "glacier", "fog", "低饱和", "夜景", "night")) mood = "平静";
  else if (has("beach", "seashore", "coral_reef", "较亮")) mood = "自由";

  const tags = vision.mode === "model"
    ? vision.results.slice(0, 3).map((r) => r.zh || r.label)
    : (vision.pixels?.tags || []).slice(0, 2);

  return { theme, mood, tags, caption: "" };
}
