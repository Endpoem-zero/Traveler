# 漫屿 MANYU

本地优先的旅行影像记录 Web App。Concat 仅作为剪辑流程参考，界面与实现为独立的旅行摄影风格。

## 启动

```sh
npm install
npm run dev
```

浏览器打开 http://localhost:5173。保持开发服务运行。手机可在同一局域网访问终端显示的 Network 地址；手机相机/定位等能力可能需要 HTTPS。

```sh
npm test
npm run build
npm run preview
```

## 已实现

- 风景封面切换、真实 Three.js 地球、可点击足迹、OpenStreetMap 平面地图。
- 原始照片/视频导入、EXIF GPS、地点搜索、地图选点、当前位置及手动坐标。
- 记录编辑、相册分组筛选、搜索、本地主题/心情文案、复制文案。
- 剪辑素材库、排序/前后移动、裁剪、播放头分割、滤镜调色、字幕、淡入淡出、配乐与原声混音、720p 本地实时编码和成片预览保存。
- 文字手记、待办、置顶、关联旅行。
- IndexedDB 原始文件持久化、完整 ZIP 备份/恢复、备份校验、浏览器持久存储申请。

## 使用边界

数据属于当前浏览器和当前站点地址，不跨设备同步。关闭重开可恢复；清除站点数据前请导出备份。录制与定位须由用户点击，设备兼容性由浏览器决定。视频支持浏览器可解码的格式，HEIC 等不支持时明确提示转换。导出需保持前台，当前浏览器输出 WebM (VP9/Opus)，其他浏览器按可用编码器选择 MP4/WebM。尚未验证所有 iOS/Android 真机和长视频性能。剪辑目前为一个自动保存项目。

地图/地点搜索联网，用户素材不发送至云或 AI。风景图已下载随应用提供。

## 资源

Unsplash 图片：photo-1464822759023-fed622ff2c3b、photo-1476514525535-07fb3b4ae5f1、photo-1493976040374-85c8e12f0c0e、photo-1531366936337-7c912a4589a7。
地球纹理：https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg
地图：OpenStreetMap；地点搜索：Nominatim。
