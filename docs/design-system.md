# 漫屿 · Design System
方向：旅行摄影编辑感，暖灰画布、浅玻璃导航、墨绿主按钮、深色地球，留白优先。
| Token | Value | 用途 |
|---|---|---|
| canvas | #f5f6f3 | 背景 |
| ink | #243831 | 主文字 |
| muted | #68766e | 次文字 |
| accent | #315c49 | 按钮/焦点 |
| glass | rgba(255,255,255,.76) | 导航与浮层 |
| border | rgba(35,56,47,.10) | 分隔 |
| error | #b34839 | 错误 |
| typography | 12/14/16/22/32/56px, system-ui/PingFang SC | 六级字阶 |
| spacing | 4/8/12/16/24/32/48px | 4px 基准 |
| radius | 12/22/32px | 控件/卡片/大容器 |
| elevation | 0 8px 32px #2438310a | 轻阴影 |
| glass effect | blur(24px) saturate(150%) | 最多四个固定区域 |
| motion | 120/200/280ms | 尊重减少动态效果设置 |
布局：桌面 216px 导航，主内容最大 1480px；手机底部导航、单列卡片、剪辑面板纵向排列。点击目标至少 44px。动效只集中于地球，玻璃不叠加。
