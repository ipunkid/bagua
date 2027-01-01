# 周易 · 机械八卦罗盘

现代东方留白美学 × 略微 3D 化老黄铜机械八卦罗盘 × 竖排宣纸签 Web 应用。

## 核心特性

- **老黄铜 3D 机械罗盘**：SVG 矢量分层绘制周天 360° 游标刻度、地盘正针二十四山、后天八卦与五行环，外露啮合齿轮随拨盘联动反旋，内置阻尼磁针与天心十道红线。
- **手机水平仪联动 3D 倾斜**：接入 `DeviceOrientationEvent`（兼容 iOS `webkitCompassHeading` / 授权弹窗与 Android `deviceorientationabsolute`），手机前后/左右倾角实时同步驱动顶部水平仪气泡与中央罗盘的微微 3D 倾斜、黄铜侧边厚度位移、柔和投影与金属高光。
- **八门横向机械刻度拨盘**：替代传统 Tab，包含 `居家 · 工位 · 事业 · 问象 · 财运 · 姻缘 · 学业 · 出行` 八大主题，带阻尼吸附与 Web Audio 棘轮微音效。
- **竖排宣纸签（纸签）与存签海报**：定盘后弹出右起竖排（`writing-mode: vertical-rl`）宣纸签，展示完整六十四卦象、朱红四字印章、《周易·象传》、场景化现代建议及「宜 / 忌」，支持一键导出高清 PNG 竖排签文海报。
- **字体排版规范**：除罗盘盘面传统雕刻字体外，全站界面与竖排签文均采用 **Noto Serif SC**。

## 本地运行与构建

```bash
npm install
npm run dev      # 本地开发调试
npm run build    # TypeScript 类型检查 + 生产构建至 dist/
npm run preview  # 预览构建产物
```

> **手机真机定位提示**：iOS Safari 与 Android Chrome 仅在 **HTTPS** 环境下开放方向与罗盘传感器。将 `dist/` 部署到任意支持 HTTPS 的静态托管平台（如 Cloudflare Pages、Vercel、Netlify 或 Cloud Run）后，用手机浏览器打开并点击右上角「实景感应」即可体验真机定位与水平仪联动 3D 倾斜。
