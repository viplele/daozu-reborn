# CREDITS

本文件记录《道祖重修传》公开版保留的来源、作者与第三方素材。第三方内容不因被本项目使用而变为本项目原创；其原有许可证继续适用。

## 1. 原作者与代码来源

- **LeSwinton** — 网页游戏《一剑山海》原作者；本项目在其代码与素材基础上完成《道祖重修传》品牌重塑与公开版整理。
- 作者主页链接：<https://v.douyin.com/Jw1H3EM>
- 授权说明：经项目维护者确认，已获得 LeSwinton 相关代码和素材的授权，允许公开修改后的源代码并允许他人下载。授权原文未随仓库提供，请维护者归档。
- 保留署名：游戏内「制作 LeSwinton」、`assets/theme/intro.css` 的 `LeSwinton` 署名、`README.md` 与 `THIRD-PARTY-NOTICES.md`。

## 2. `tower-royale` 派生代码

以下文件由 `tower-royale`（苍澜神域）源码机械转换/整理而来，原项目许可证为 MIT，版权人 `Copyright (c) 2026 玛卡巴卡`：

- `assets/canglan.js`
- `assets/canglan-core.js`
- `assets/wilds.js`

MIT 许可全文见 `THIRD-PARTY-NOTICES.md`。这些文件包含 Three.js/工具代码，相关版权声明同样保留。

## 3. 第三方模型与贴图

以下素材来自 `tower-royale` 项目素材管线（`public/assets`），由本项目复制为本地资源。来源按 `tower-royale` 的 `CREDITS.md` 记录；如上游条款与下列摘要有差异，以上游原始条款为准。

### 3.1 `assets/canglan/`（31 个文件）

- **环境模型（6 个）**：`env/fern_02.glb`、`env/namaqualand_boulder_02.glb`、`env/rock_moss_set_01.glb`、`env/rock_moss_set_02.glb`、`env/shrub_02.glb`、`env/tree_stump_01.glb`
  - 来源：Quaternius / Poly Haven（按 tower-royale CREDITS）；CC0 1.0。
- **HDR（1 个）**：`hdr/night.hdr`
  - 来源：Poly Haven；CC0 1.0。
- **PBR 贴图（24 个，12 组 `_c/_n`）**：`bark`、`block`、`brick`、`cliff`、`forest`、`grass`、`marble`、`metal`、`river`、`roof`、`sand`、`wood`
  - 来源：Poly Haven；CC0 1.0。
- tower-royale 原始 CREDITS 中的 Poly Haven 名称：`leafy_grass, forrest_ground_01, ganges_river_pebbles, mossy_rock, mossy_brick_floor, marble_01, clay_roof_tiles_02, fine_grained_wood, medieval_blocks_03, japanese_sycamore, metal_plate, large_sandstone_blocks_01`；模型：`rock_moss_set_01/02, namaqualand_boulder_02, fern_02, shrub_02, tree_stump_01`；HDR：`kloofendal_48d_partly_cloudy_puresky, belfast_sunset_puresky, kloppenheim_02_puresky, qwantani_night_puresky`。

### 3.2 `assets/wilds/chr/`（13 个 GLB）

`Female_Base.glb`、`Female_Peasant.glb`、`Female_Ranger.glb`、`Hair_Beard.glb`、`Hair_Buns.glb`、`Hair_Buzzed.glb`、`Hair_Long.glb`、`Hair_SimpleParted.glb`、`Male_Base.glb`、`Male_Peasant.glb`、`Male_Ranger.glb`、`UAL1.glb`、`UAL2.glb`

- 人体基础网格/动作库/部分角色：Quaternius（`github.com/Dallolz/moorfall-assets`），CC0 1.0。
- VRoid 头部/发型/贴图与 VRoid 官方示例（Shino、Sakurada Fumiriya 等，按 tower-royale CREDITS）：VRoid CC0 模型 / 官方示例条款；来源 `opengameart.org/content/vroid-studio-cc0-models`、`github.com/madjin/vrm-samples`。官方示例条款允许商用、修改与再分发（请以上游条款原文为准）。

## 4. 开源组件

- **Three.js r180**：MIT；Copyright 2010-2025 Three.js Authors。
- **GLTFLoader（three/examples）**：MIT（随 Three.js）。
- **meshoptimizer / MeshoptDecoder**：MIT；Copyright (c) 2016-2025 Arseny Kapoulkine。

完整 MIT 文本见 `THIRD-PARTY-NOTICES.md`。

## 5. 本项目公开版新增/整理内容

- `README.md`、`CREDITS.md`、`THIRD-PARTY-NOTICES.md`、`CONTRIBUTING.md`、`.gitignore`。
- `docs/screenshot-home.png`、`docs/screenshot-game.png`、`docs/screenshot-mobile.png`：由公开版本地运行截图。
- `assets/art-placeholder.svg`：公开版为替换 11 张待核实 JPG 与 2 处内嵌 WebP 创建的原创占位图；不来自第三方。

## 6. 品牌与界面样式

`assets/brand/*`、`assets/theme/*`、`assets/index-Cy6sPX7m.css` 由项目维护者提供。其最终许可/作者归属待总许可证确认；在确认前不将其声称为可独立再许可的第三方素材，也不扩大 LeSwinton 授权范围。

## 7. 已明确移除（不在本仓库）

- `jieying/`：《凡人修仙传》直接角色、剧情、模型、图片、对白/音乐音频。
- `assets/music/`、`assets/bgm.js`、`assets/bgm-gesture.js`：商业歌曲及播放器。
- `baixi/`、`assets/streetgen.js`：ArcForge 引擎/白汐市与解包分析衍生街景生成器。
- `vision/`、`assets/vision_bundle-DGPdMwIz.js`：MediaPipe 手诀模型与 WASM/任务包。
- `assets/*.jpg`（11 张）：来源待核实图片；已用占位图替换引用。
- `assets/index-BST19s5C.js`：未被当前入口引用的旧回退包。
- 外部 `//s1.hdslb.com/.../toy-sdk.js`：已从公开入口移除。
