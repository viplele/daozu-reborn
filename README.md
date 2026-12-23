<div align="center">

<h1>道祖重修传 · Daozu Reborn</h1>

**道途重启，万法归一。**

一款运行于浏览器的 3D 修仙开放世界游戏，从微末起步，御剑游历七境山海，探索山川秘境，体验自由探索与仙法战斗。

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
  <a href="https://nttd.dnsa.top/">
    <img src="https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%93%E9%AA%8C-nttd.dnsa.top-6D5DFB?style=for-the-badge&logo=googlechrome&logoColor=white" alt="在线体验" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/viplele/daozu-reborn">查看源代码</a> ·
  <a href="guide.html">游戏指南</a> ·
  <a href="changelog.html">更新日志</a>
</p>

---

## 来源与授权关系

- **原作与代码来源**：LeSwinton 的nttd.dnsa.top。本项目在其基础上完成了《道祖重修传》品牌重塑、界面与玩法改造。
- **授权确认**：经项目维护者确认，已获得 LeSwinton 相关代码和素材的授权，允许公开修改后的源代码并允许他人下载。授权原文/授权书未随本仓库提供，建议维护者另行归档。
- **署名**：保留原作者 **LeSwinton** 的署名及主页链接（游戏内「制作」按钮、`assets/theme/intro.css`、`CREDITS.md`）。
- **不属于本项目原创的内容**：`assets/canglan/*`、`assets/wilds/chr/*` 以及派生的 `assets/canglan.js`、`assets/canglan-core.js`、`assets/wilds.js` 来自 `tower-royale` 项目及其素材管线，详见 `CREDITS.md` 和 `THIRD-PARTY-NOTICES.md`。
- **已从公开版移除**：`jieying/`（《凡人修仙传》直接相关内容）、`baixi/` 与 `assets/streetgen.js`（ArcForge 相关）、`assets/music/` 与 `assets/bgm*.js`（未授权商业歌曲）、`vision/` 与 `assets/vision_bundle-*.js`（MediaPipe 手诀模块）、11 张来源待核实的 JPG（改用 `assets/art-placeholder.svg` 占位）、`assets/index-BST19s5C.js`（未引用旧回退包）。原项目内这些文件保持原样，未删除。

## 当前版本功能范围

- 开放世界七境山海与 107 个可探索地点（城镇、村落、宗门、港口、遗迹、山水、秘境）。
- 御剑飞行、地面行走、剑招与仙法、图卷/小地图、设置与画质选项。
- 苍澜峡谷场景与世界补全层 `wilds`。
- 保留基础游戏音效与声音开关；**不加载商业背景音乐**。
- 保留 PWA manifest 与 Service Worker 注册（在线页面与离线兜底）。
- 已关闭：结婴剧情、白汐市/ArcForge 街景、MediaPipe 手诀、外部平台容器 SDK。

![移动端](docs/screenshot-mobile.png)

## 本地运行

无需 npm 安装或构建。需要 Node.js 与本机现代浏览器。

```bash
cd daozu-reborn-public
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
│  ├─ game.js                 主逻辑（已清理 IP/ArcForge/商业音乐/手诀/白汐市入口）
│  ├─ canglan.js / canglan-core.js / wilds.js
│  ├─ canglan/                31 个场景素材
│  ├─ wilds/chr/              13 个角色 GLB
│  ├─ vendor/three-gltf.js    Three.js + GLTFLoader + MeshoptDecoder
│  ├─ theme/                  纸墨 UI 样式
│  ├─ brand/                  品牌图标
│  └─ art-placeholder.svg     公开版占位图
├─ docs/                      实机截图
├─ README.md / CREDITS.md / THIRD-PARTY-NOTICES.md / CONTRIBUTING.md
└─ .gitignore
```

## 技术架构

- 原生 HTML/CSS/ES Modules，无打包步骤；`assets/game.js` 为主入口。
- Three.js r180（MIT）与 GLTFLoader、MeshoptDecoder；WebGL 2 渲染。
- `assets/canglan*.js`、`assets/wilds.js` 为 tower-royale 源码的机械转换产物（MIT）。
- `assets/canglan`、`assets/wilds/chr` 使用本地素材；不使用 R2 线上资源。
- PWA：`manifest.webmanifest` + `sw.js` 导航离线兜底；`index.html` 注册 Service Worker。

## 浏览器兼容

面向支持 WebGL 2 与 ES Modules 的现代桌面/移动浏览器（Chrome、Edge、Firefox、Safari）。移动端建议横屏；需要浏览器允许 WebGL 与硬件加速。未做旧版 IE 兼容。

## 第三方依赖与素材

完整来源与许可证见：

- [`CREDITS.md`](CREDITS.md)：LeSwinton、tower-royale、Quaternius、VRoid、Poly Haven 等来源与署名。
- [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)：Three.js、GLTFLoader、meshoptimizer、tower-royale 的 MIT 文本与 CC0/官方示例条款说明。

## 版权、二次创作与非商业声明

- 本公开版仅用于学习、交流与非商业性二次创作；**禁止商业使用**。
- **本仓库当前没有覆盖全部内容的统一 `LICENSE` 文件**。最终总许可证（例如代码 PolyForm Noncommercial、原创素材 CC BY-NC-SA 等）尚待权利人与维护者确认；在此之前，非商业声明不替代、也不改变第三方原有许可证。
- LeSwinton 授权仅覆盖其有权授权的部分，不扩大到其他第三方项目。
- 第三方 MIT/CC0/官方示例条款仍分别适用；不得删除 `CREDITS.md`、`THIRD-PARTY-NOTICES.md` 或其中的版权声明。
- 不得把第三方代码、模型、贴图或授权素材宣称为本项目原创。
- 不得重新加入《凡人修仙传》直接角色/剧情/专属素材、未授权商业音乐、ArcForge/白汐市未授权代码或未核实来源的 MediaPipe/图片资源。

## 已知限制

- 公开版已移除结婴、白汐市街景、商业音乐、手诀与 11 张待核实图片；对应功能不可用，图片位置使用原创占位图。
- 白汐市地点已从地图数据移除；`assets/streetgen.js` 的依赖已删除，不留下失效 import。
- 外部 `toy-sdk.js` 容器 SDK 已禁用；独立浏览器直接运行，不依赖第三方容器。
- `assets/canglan.js` 的着色器重复注入已修复（苍澜水面不再报 GLSL 重定义）；首次进入苍澜峡谷仍需加载本地素材。

