export const uid = () => globalThis.crypto.randomUUID();
export const validLocation = (lat, lon) =>
  lat !== "" &&
  lon !== "" &&
  lat != null &&
  lon != null &&
  Number.isFinite(Number(lat)) &&
  Number.isFinite(Number(lon)) &&
  Math.abs(Number(lat)) <= 90 &&
  Math.abs(Number(lon)) <= 180;
export function splitClip(clip, offset) {
  const len = clip.end - clip.start;
  if (offset <= 0.05 || offset >= len - 0.05)
    throw new Error("请将播放位置移到片段中间再分割");
  return [
    { ...clip, end: clip.start + offset },
    { ...clip, id: uid(), start: clip.start + offset },
  ];
}
export function locateClip(clips, time) {
  let sum = 0;
  for (let i = 0; i < clips.length; i++) {
    const len = clips[i].end - clips[i].start;
    if (time < sum + len || i === clips.length - 1)
      return { index: i, local: Math.max(0, Math.min(time - sum, len)) };
    sum += len;
  }
  return { index: -1, local: 0 };
}
export function captionFor(place = "远方", theme = "自然", mood = "平静") {
  const p = place.trim() || "远方";
  const lines = {
    自然: "把脚步交给山川，把时间留给风。",
    城市: "穿过街角的光影，收集一座城的日常。",
    海边: "海风经过的地方，心事也变得轻盈。",
    人文: "在陌生的街巷里，遇见生活的另一种模样。",
  };
  const ending = {
    平静: "不赶路，慢慢感受。",
    治愈: "这一刻，值得好好收藏。",
    快乐: "快乐有了具体的形状。",
    自由: "去哪里都好，只要在路上。",
  };
  return `${p}。${lines[theme] || lines.自然}${ending[mood] || ending.平静}`;
}
export const filterStyle = (c = {}) =>
  `brightness(${c.brightness ?? 100}%) contrast(${c.contrast ?? 100}%) saturate(${c.saturation ?? 100}%) sepia(${Math.max(0, c.warmth ?? 0)}%) hue-rotate(${Math.min(0, c.warmth ?? 0)}deg) grayscale(${c.mono ? 100 : 0}%)`;
export function clipFromAsset(a) {
  return {
    id: uid(),
    assetId: a.id,
    name: a.name,
    start: 0,
    end: a.duration || 4,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    warmth: 0,
    transition: "淡入淡出",
    text: "",
  };
}
export function initialState() {
  return {
    profile: { name: "旅行家", bio: "走慢一点，世界会更近一点。" },
    records: [
      {
        id: "demo-1",
        demo: true,
        title: "山野之间，自有答案",
        place: "瑞士 · 阿尔卑斯",
        country: "瑞士",
        lat: 46.58,
        lon: 8.0,
        date: "2026-10-18",
        album: "阿尔卑斯漫游",
        caption: "把日子放慢，把山风装进口袋。此刻，只听见自己的呼吸。",
        cover: "/images/alps.jpg",
        mediaIds: [],
        theme: "自然",
      },
      {
        id: "demo-2",
        demo: true,
        title: "在湖边，浪费一个下午",
        place: "意大利 · 多洛米蒂",
        country: "意大利",
        lat: 46.49,
        lon: 12.05,
        date: "2026-10-20",
        album: "阿尔卑斯漫游",
        caption: "不需要安排的时光，也可以很美。",
        cover: "/images/lake.jpg",
        mediaIds: [],
        theme: "自然",
      },
      {
        id: "demo-3",
        demo: true,
        title: "把京都的秋天寄给你",
        place: "日本 · 京都",
        country: "日本",
        lat: 35.01,
        lon: 135.77,
        date: "2026-11-09",
        album: "京都散步",
        caption: "转过街角，遇见一场慢下来的秋天。",
        cover: "/images/japan.jpg",
        mediaIds: [],
        theme: "人文",
      },
      {
        id: "demo-4",
        demo: true,
        title: "等一场天空的来信",
        place: "挪威 · 特罗姆瑟",
        country: "挪威",
        lat: 69.65,
        lon: 18.96,
        date: "2026-11-22",
        album: "追光之旅",
        caption: "夜色很深，光却正在抵达。",
        cover: "/images/aurora.jpg",
        mediaIds: [],
        theme: "自然",
      },
    ],
    notes: [
      {
        id: "note-demo",
        demo: true,
        title: "下一次出发之前",
        text: "相机充满电，留一点时间给没有计划的风景。",
        album: "",
        pinned: true,
        tasks: [
          { id: "t1", text: "整理相机和备用电池", done: true },
          { id: "t2", text: "带上一本空白的手账", done: false },
        ],
        updated: new Date().toISOString(),
      },
    ],
    clips: [],
    musicId: null,
    volume: 0.5,
  };
}
export function download(data, name, type = "application/octet-stream") {
  const url = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
