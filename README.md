<div align="center">

<h1>道祖重修传 · Daozu Reborn</h1>

一款运行于浏览器的 3D 修仙网页项目，包含七境山海、角色移动与御剑、场景交互和基础战斗。项目仍在整理中，具体内容以当前版本为准。

游戏为纯静态、零构建的网页项目；本仓库是《道祖重修传》的**独立公开整理版**。

<p>
  <img src="https://img.shields.io/badge/Web%203D-6D5DFB?style=for-the-badge&logo=webgl&logoColor=white" alt="Web 3D" />
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/WebGL%202-990000?style=for-the-badge&logo=webgl&logoColor=white" alt="WebGL 2" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA" />
  <img src="https://img.shields.io/badge/Open%20World-3B82F6?style=for-the-badge&logo=openstreetmap&logoColor=white" alt="Open World" />
  <img src="https://img.shields.io/badge/Browser%20Game-7C3AED?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Browser Game" />
</p>

</div>

<p align="center">
  <a href="https://nttd.dnsa.top/">
    <img src="docs/screenshot-home.png" alt="《道祖重修传》游戏首页截图" width="100%" />
  </a>
</p>
<p align="center"><sub>游戏首页 · 七境山海与御剑探索</sub></p>

<p align="center">
  <img src="docs/screenshot-game.png" alt="《道祖重修传》实机画面截图" width="100%" />
</p>
<p align="center"><sub>实机画面 · 3D 场景与角色探索</sub></p>

## 核心特色

- **御剑飞行** — 在 3D 世界中自由移动与飞行。
- **七境山海** — 探索不同区域构成的开放世界。
- **自由探索** — 包含城镇、村落、宗门、港口、遗迹、山水与秘境等地点。
- **仙法战斗** — 使用剑招与仙法体验战斗。
- **3D 场景交互** — 通过实时 3D 场景实现探索和互动。
- **PWA 支持** — 提供渐进式 Web 应用相关能力及离线兜底。

## 快速入口

<p align="center">
  <a href="https://nttd.dnsa.top/">在线体验</a> ·
  <a href="https://github.com/viplele/daozu-reborn">查看源代码</a> ·
  <a href="guide.html">游戏指南</a> ·
  <a href="changelog.html">更新日志</a>
</p>

---

## 来源与署名

- **原作与代码来源**：LeSwinton 的 nttd.dnsa.top。本项目在其基础上整理并修改为《道祖重修传》。
- **署名**：保留原作者 **LeSwinton** 的署名及主页链接（游戏内「制作」按钮、`assets/theme/intro.css`、`CREDITS.md`）。
- **第三方内容**：第三方组件与素材的来源和许可记录见 `CREDITS.md` 与 `THIRD-PARTY-NOTICES.md`。
- 部分素材的来源与许可仍在核实中，在确认前不建议商用或再分发。

## 当前版本功能范围

- 七境山海与 107 个可探索地点（城镇、村落、宗门、港口、遗迹、山水、秘境）。
- 御剑飞行、地面行走、剑招与仙法、图卷/小地图、设置与画质选项。
- 苍澜峡谷场景与世界补全层 `wilds`。
- 基础游戏音效与声音开关。
- 保留 PWA manifest 与 Service Worker 注册（在线页面与离线兜底）。

![移动端](docs/screenshot-mobile.png)

## 本地运行

无需 npm 安装或构建。需要 Node.js 与本机现代浏览器。

```bash
cd daozu-reborn
node server.js
# 打开 http://localhost:8123/
```

如端口被占用，可指定端口（PowerShell）：

```powershell
$env:PORT = "8124"; node server.js
# 打开 http://localhost:8124/
```

也可将本目录直接放到任意静态 HTTP 服务器；请勿直接用 `file://` 打开模块入口。`server.js` 已关闭目录列表。

## 目录结构

```text
.
├─ index.html / guide.html / changelog.html
├─ manifest.webmanifest / sw.js / robots.txt / sitemap.xml
├─ server.js / _headers
├─ assets/
│  ├─ game.js                 主逻辑
│  ├─ canglan.js / canglan-core.js / wilds.js
│  ├─ canglan/                31 个场景素材
│  ├─ wilds/chr/              13 个角色 GLB
│  ├─ vendor/three-gltf.js    Three.js + GLTFLoader + MeshoptDecoder
│  ├─ theme/                  纸墨 UI 样式
│  ├─ index-Cy6sPX7m.css      页面样式
│  ├─ brand/                  品牌图标
│  └─ art-placeholder.svg     占位图
├─ docs/                      截图
├─ README.md / CREDITS.md / THIRD-PARTY-NOTICES.md / CONTRIBUTING.md
└─ .gitignore
```

## 技术架构

- 原生 HTML/CSS/ES Modules，无打包步骤；`assets/game.js` 为主入口。
- Three.js r180（MIT）与 GLTFLoader、MeshoptDecoder；WebGL 2 渲染。
- 使用仓库内本地模型与贴图素材。
- PWA：`manifest.webmanifest` + `sw.js` 导航离线兜底；`index.html` 注册 Service Worker。

## 浏览器兼容

面向支持 WebGL 2 与 ES Modules 的现代桌面/移动浏览器（Chrome、Edge、Firefox、Safari）。移动端建议横屏；需要浏览器允许 WebGL 与硬件加速。未做旧版 IE 兼容。

## 第三方依赖与素材

完整来源与许可证见：

- [`CREDITS.md`](CREDITS.md)：来源与署名。
- [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)：第三方 MIT 文本与 CC0/官方示例条款说明。

## 版权与使用说明

- 本仓库用于学习、交流与非商业性二次创作；**禁止商业使用**。
- 本仓库当前没有覆盖全部内容的统一 `LICENSE` 文件；第三方 MIT/CC0/官方示例条款仍分别适用。
- 使用或再分发时，请保留 `CREDITS.md`、`THIRD-PARTY-NOTICES.md` 中的版权与许可声明。
- 不得将第三方代码、模型、贴图或素材声称为本项目原创。

## 已知限制

- 部分模型、贴图、音效和界面仍为临时或占位内容，相关功能可能尚未完成。
- 移动端适配、性能和兼容性仍在调整。
- 首次进入苍澜峡谷需要加载本地素材。
