# THIRD-PARTY-NOTICES

本文件保留《道祖重修传》公开版使用的第三方代码/素材的版权与许可声明。各组件按其原许可证适用；本项目总许可证尚未确定时，不改变以下条款。

## 1. MIT License（Three.js / GLTFLoader / meshoptimizer / tower-royale 派生代码）

以下版权声明覆盖对应组件：

- Three.js / three.js authors: `Copyright © 2010-2025 Three.js Authors`
- GLTFLoader（Three.js examples，随 Three.js 分发）: 同上
- meshoptimizer / MeshoptDecoder: `Copyright (c) 2016-2025 Arseny Kapoulkine`
- tower-royale 派生代码（`assets/canglan.js`、`assets/canglan-core.js`、`assets/wilds.js`）: `Copyright (c) 2026 玛卡巴卡`

MIT License 全文：

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

对应位置：
- `assets/game.js`（内联 Three.js / GLTFLoader 使用）；
- `assets/vendor/three-gltf.js`（文件内已保留 Three.js MIT 文本）；
- `assets/wilds.js`、`assets/canglan.js`、`assets/canglan-core.js`（含 Three.js/工具衍生的部分）；
- `assets/canglan/*`、`assets/wilds/chr/*` 的复制/再分发须同时保留 `CREDITS.md` 与本文件。

## 2. CC0 1.0（Quaternius / VRoid CC0 / Poly Haven）

`assets/canglan/*`（6 个环境 GLB、1 个 HDR、24 个 PBR 贴图）与 `assets/wilds/chr/*`（13 个 GLB）来自 tower-royale 的素材管线，按 tower-royale `CREDITS.md` 记录：

- **Quaternius**：人体骨架/基础网格/动作库（UAL1/UAL2）、部分角色、模型；来源 `https://quaternius.com`，文件取自 `https://github.com/Dallolz/moorfall-assets`；CC0 1.0。
- **VRoid CC0 模型**：头部/发型/贴图；来源 `https://opengameart.org/content/vroid-studio-cc0-models`、`https://github.com/madjin/vrm-samples`；CC0 1.0。
- **Poly Haven**：PBR 贴图、岩石/灌木模型、HDR 天空；来源 `https://polyhaven.com`；CC0 1.0。
- **VRoid 官方示例（Shino、Sakurada Fumiriya 等）**：按 tower-royale CREDITS 记录，使用条款允许商用、修改与再分发；请以 VRoid/上游官方条款原文为准（`https://vroid.pixiv.help` / `github.com/madjin/vrm-samples`）。

CC0 1.0 不要求署名，但本项目保留 `CREDITS.md` 以记录来源。若上游条款与摘要不同，以上游原文为准。

## 3. 本项目新增占位与文档

- `assets/art-placeholder.svg`、`docs/screenshot-*.png`、`README.md`、`CREDITS.md`、`THIRD-PARTY-NOTICES.md`、`CONTRIBUTING.md` 为本公开版新增；其许可待项目总许可证最终确认。
- 未包含任何字体文件（无 SIL OFL 字体副本）；界面使用系统字体。

## 4. 已移除、不在本仓库的第三方内容

以下内容已从公开版移除，不适用本仓库许可：

- MediaPipe Tasks Vision / HandLandmarker（`vision/`、`vision_bundle`）：原为 Apache-2.0 候选，但许可证/模型条款未随仓库确认，已移除。
- ArcForge / 白汐市（`baixi/`、`assets/streetgen.js`）：授权未确认，已移除。
- 商业歌曲（`assets/music/`、`assets/bgm*.js`）：未获授权，已移除。
- 《凡人修仙传》直接相关内容（`jieying/`）：未获授权，已移除；主站相关直接名称/对照数据亦已清理。
- 11 张来源待核实 JPG 与 2 处内嵌 WebP：已从公开版移除并用原创占位 SVG 替换引用。
- 外部 `//s1.hdslb.com/.../toy-sdk.js`：已从 `index.html` 移除，不再加载。
