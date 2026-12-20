# Traveler · 把生活留在风景里

一个本地优先的**旅行影像手记与短片创作应用**：把散落的照片和视频整理成有地点、有情绪的记录，用地图点亮走过的城市，再在一个地方剪成可以保存的旅行短片。  
Web / PWA 与 Android 端共用同一份界面与数据模型，**数据只保存在本机，不需要账号**。

> 线上体验：[https://43.108.58.173.sslip.io/](https://43.108.58.173.sslip.io/)（也可安装为 PWA）

![Traveler 首页](docs/screenshots/home.jpg)

## 功能

- **素材与记录**：批量导入照片/视频，读取 EXIF 时间与 GPS；支持地点搜索、地图选点、当前位置、手动坐标四种定位兜底。记录可设置主题与情绪，自动生成配套文案并可复制。
- **足迹地图**：Three.js 实时渲染的 3D 地球 + Leaflet 平面地图双视图。金色标记与记录共用同一套视觉，GPS 定位到城市后点亮，点亮记录持久化在本地。
- **旅行短片剪辑**：单轨时间线，支持片段排序、裁剪、分割、滤镜调色、字幕、转场/淡入淡出、配乐与原声混音；Canvas + MediaRecorder 实时编码导出 1280×720 短片，带进度与取消。
- **端侧视觉分析**：可选使用 Transformers.js 在设备本地运行 MobileNetV2 做图像分类，标签映射到主题、情绪与文案；模型不可用时自动降级为像素统计（主色调/亮度/饱和度），不把规则伪装成模型。
- **备忘录与数据安全**：旅行手记、待办、置顶；所有数据存 IndexedDB，支持整包 ZIP 备份/恢复、校验与失败不破坏原数据。
- **PWA 离线**：Service Worker 缓存应用外壳，可安装到桌面并离线打开。
- **Android 端**：Flutter 外壳内嵌同一份 Web 构建产物，通过本地回环服务加载；接入了原生定位授权、文件选择、保存到系统下载目录，界面与功能与网页端一致。

| 足迹 · 3D 地球 | 足迹 · 平面地图 |
| --- | --- |
| ![3D 地球](docs/screenshots/footprints-globe.jpg) | ![平面地图](docs/screenshots/footprints-map.jpg) |

## 技术栈

| 层 | 技术 |
| --- | --- |
| Web 前端 | React 19、Vite 6、原生 CSS（深色玻璃主题） |
| 可视化 | Three.js（3D 地球）、Leaflet（2D 地图，Esri 底图，高德 / OSM.de 自动降级） |
| 数据 | IndexedDB 双仓库、ZIP 备份（JSZip） |
| 媒体 | Canvas、MediaRecorder、Web Audio、exifr |
| 端侧 AI | @xenova/transformers（MobileNetV2，可选加载，像素降级兜底） |
| Android | Flutter 3.50 / Dart 3.14、flutter_inappwebview、permission_handler、Kotlin（MediaStore 保存） |
| 质量 | node:test + fake-indexeddb（10 个单元测试）；Flutter 本地资源服务 2 个 Dart 测试 |

## 架构速览

```
├─ src/                     React 源码
│  ├─ main.jsx              应用壳、状态、路由、数据编排
│  ├─ Editor.jsx / export.js 剪辑与实时导出
│  ├─ Maps.jsx              3D 地球 + Leaflet 平面地图
│  ├─ vision.js / Recognize.jsx 本地视觉分析与识图页
│  ├─ track.js / cities.js  城市点亮、Nominatim 反查、131 城离线兜底
│  ├─ model.js / storage.js 数据模型、IndexedDB、备份
│  ├─ Settings.jsx / Records.jsx / …  各页面
├─ public/                  图标、图片、manifest、sw.js
├─ tests/                   node:test 单元测试
├─ docs/                    设计文档、截图、设计系统等
├─ traveler_app/            Flutter Android 工程
│  ├─ lib/main.dart         本地 HttpServer + WebView 外壳 + blob 下载桥
│  └─ android/…/MainActivity.kt  MediaStore 写入下载目录
└─ 参赛材料/                大赛六份文档最终稿（含团队标识）
```

**Android 壳的数据链路**：Flutter 启动后从内置 assets 起一个 `http://127.0.0.1:18765` 的本地静态服务 → WebView 打开同一份网页端 → 固定端口保证 origin 稳定、IndexedDB 数据跨启动保留。网页里的 `<a download>`（`blob:`）由注入脚本拦截，分块传给 Flutter，再由 Kotlin 写入系统「下载/Traveler」。

## 快速开始（Web）

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # 单元测试
npm run build    # 生产构建 → dist/
npm run preview
```

## 构建 Android 端

环境：Flutter 3.50.1 / Dart 3.14.0 / JDK 17 / Android SDK Platform 37（compileSdk 37）。

```sh
cd traveler_app
flutter pub get
flutter build apk --release
# 产物：build/app/outputs/flutter-apk/app-release.apk
```

> 依赖说明：`flutter_inappwebview_android` 6.1.5 的 build.gradle 里有一处 `proguard-android.txt`，在 Gradle 9.5 下需要改成 `proguard-android-optimize.txt`。项目当前 APK 使用调试密钥签名，适合自测安装；上架应用商店需换正式签名。

## 已验证 / 已知边界

- 网页端：10 个单元测试全部通过；线上首页、3D 地球、平面地图在桌面浏览器中实测可用；GPS 城市点亮的离线兜底（131 城最近匹配）与视觉分析降级路径有测试覆盖。
- Android：release APK 构建成功，v2.0.0 已在安卓真机安装并确认可启动、显示与网页端一致的界面；v2.0.1 修复平面地图底图后重新构建，APK 内资源与线上构建逐字节核对一致。**v2.0.1 的定位、文件选择、导出视频、保存到下载等运行时路径未逐项真机验证。**
- 端侧图像分类模型的端到端推理在当前网络环境未验证成功（HuggingFace 不可达），实际使用中会自动走像素降级；不宣称已验证的识别效果。
- 数据属于当前浏览器/当前站点地址，不跨设备同步；普通刷新不丢，清除站点数据前请导出备份。
- 实时导出耗时约等于成片时长，导出期间需保持页面在前台；输出格式依浏览器编码能力为 WebM（VP9/Opus）或 MP4。
- 地图与地点搜索需要联网；底图由 Esri World Street Map（WGS84）提供，连续加载失败时自动降级到高德（GCJ-02，标记可能偏移）与 OSM.de。3D 地球纹理为本地资源，离线可用。
- 单一样本的定性用户访谈用于提炼需求假设，不代表总体比例。

## 素材与致谢

- 风景照片：Unsplash（photo-1464822759023-fed622ff2c3b、photo-1476514525535-07fb3b4ae5f1、photo-1493976040374-85c8e12f0c0e、photo-1531366936337-7c912a4589a7）
- 地球纹理：three.js examples `earth_atmos_2048.jpg`
- 地图数据：© Esri；© 高德地图；© OpenStreetMap contributors
- 地点搜索/反查：Nominatim（OpenStreetMap）
- 团队标识：本项目团队原创

## License

个人项目，仅用于学习、展示与作品集用途。
