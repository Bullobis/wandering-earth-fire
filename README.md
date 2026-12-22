# 流浪地球：火种 · 四幕同人游戏

一个只用浏览器就能玩的《流浪地球》同人 3D 网页游戏：四幕剧情、第一人称探索、履带运载车、太空电梯、领航员空间站与 MOSS。three.js 与全部 3D 资产打包成**单个 HTML 文件**，双击即可离线游玩，同时适配桌面与手机（横屏体验更佳）。

![冰原运载](docs/screenshots/02-ice-truck.png)

| 行星发动机 · 拆解点火 | 运载车驾驶舱 · 第一人称 |
|---|---|
| ![](docs/screenshots/01-planet-engine.png) | ![](docs/screenshots/03-cockpit-fp.png) |
| **太空电梯 · 轿厢入座** | **空间站 · 出舱与队友协作** |
| ![](docs/screenshots/04-elevator-cabin.png) | ![](docs/screenshots/05-station-eva.png) |
| **主控站 · MOSS 550W** | **酒瓶砸 MOSS** |
| ![](docs/screenshots/06-moss.png) | ![](docs/screenshots/07-smash-moss.png) |
| **步行走进主控站**（V7） | **B 区连接通道**（V7） |
| ![](docs/screenshots/09-station-walk.png) | ![](docs/screenshots/10-passage-corridor.png) |

## 在线试玩与本地构建

- 在线版：GitHub Pages 从 `docs/` 发布，打开仓库 Pages 地址（`https://bullobis.github.io/wandering-earth-fire/`）即可游玩；也可下载 `docs/index.html` 后双击本地打开。
- 本地从源码构建：
  ```
  npm install
  node build.mjs docs/index.html
  ```
  `build.mjs` 会把 `assets_src/` 里的 GLB/贴图转成 base64，用 esbuild 打包 `src/` 成一个单文件 HTML。生成后的打开方式：直接双击。

## 四幕流程
1. **行星发动机**：环绕观察，点击机体找出 3 处故障（点火核心 / 磁约束线圈 / 燃料喷注器），可整机拆解（E 键或「拆解」按钮）；找齐后执行重聚变点火 → 过场进入下一幕。
2. **冰原运载**：W/↑ 油门，S/↓ 刹车，A/D 或 ←/→ 转向，Shift 加力，空格 手刹，P 暂停（手机有屏幕按钮）。倒计时内过 3 个检查点并把火石送到发动机 → 点火长镜头。
3. **太空电梯 · 轿厢**（第一人称）：以 1.68 m 视高走进 SEV-02 轿厢，走到任意一张座椅旁按 E / 点「坐下」入座，再选择上升方式——**自动上升**（轿厢自行稳住速度）、**手动·外景视角**（从左排/右排座位看轿厢沿缆索爬升）、**手动·第一人称**（坐在座位上看前窗与缆索，按住「加力」/ W / 空格上升）。三种方式都要把速度保持在绿色区间穿过 3 道导向环完成同步校准；超速累积结构过载，过载满或同步窗口关闭则失败。抵达方舟国际空间站。
4. **空间站**（第一人称）：A 区走廊 → 备品柜柜顶拿伏特加酒瓶（可选，主控站台面有备用）→ 走廊尽头舱门「出舱」→ 舱外甲板与队友张鹏配合：拉泄压杆（控制台 A）→ 队友步行去配电箱断电（约 6 秒，骨骼行走动画）→ 到配电箱 B 确认读数 → 回 A 合点火旁路 → 自己走回气闸舱门按「返回空间站」→ 滑门已解锁，沿 A 区走廊走回另一端 → 右转进入 L 形「B 区连接通道」（向东 → 向南 → 向西左转）→ 走进主控站、一直走到 MOSS 面前才触发对话（第一人称原位对话 5 句，期间可转头不可走）→ 对话结束后在台面拿酒瓶、走到 MOSS 前抬头对准红眼按 E / 点「砸向 MOSS」→ 红眼熄灭、画面转白 → 自动切换为空间站外景：拖动鼠标 / WASD / 方向键移动准星，把准星压在木星目标圈内按住空格或「锁定」3.2 秒，45 秒内完成 → 点火冲向木星 → 结局页（统计 + 素材来源致谢）。全程无镜头瞬移。

存档：localStorage 键 `wandering-earth-fire-save-v2`，记录已解锁到的幕数（1..4）。

## 移动端支持
页面加载时自动识别设备（`body.touch-device` = 触屏；`body.compact` = 短边 < 520px 或高度 < 480px 的短屏；`body.portrait` = 竖屏），并随窗口尺寸变化实时更新：
- 第一幕：目标面板默认折叠成「故障 0/3 ▾」小胶囊，点按展开/收起；单指旋转、双指缩放、轻点部件拾取；「拆解整机 / 执行重聚变点火」为大号触控按钮，提示文案自动换成触屏用语。
- 第二幕：屏幕左下 ◀ ▶ 转向，右下 加力 / 刹车 / 油门；仪表栏在竖屏收成一行，暂停键在窄屏另起一行。
- 第一人称（第三幕轿厢 / 第四幕走廊、舱外、主控站）：左半屏按住拖动为虚拟摇杆行走，右半屏拖动转视角；交互按钮固定在右下角（「坐下」「拿起酒瓶」「出舱」「扳动操纵杆」「确认读数」「砸向 MOSS」等）；桌面端为 WASD / 方向键行走、Shift 跑、E / Enter / F 交互、点击画面锁定鼠标转视角（失败时退化为按住拖拽）。
- 第三幕：三种上升方式面板按钮化，第一人称手动时右下「按住 · 加力」大圆钮（按住即上升）。
- 第四幕：对话面板点「继续」；木星目标与目标圈按屏幕空间定位（横屏 / 竖屏都在画面内）；轻点/拖动屏幕移动准星，按住右侧「按住 · 锁定」3.2 秒。
- 标题、剧情卡、弹窗、结局在短屏下整体收紧字号与留白，可滚动。

## 复用的现成代码与资产（非官方，仅个人学习娱乐）
- **planet-engine**（MIT，github.com/nova-fable/planet-engine）：行星发动机建模 / 33 个部件 / 9 大系统 / 拆解动画 ExplodeController / 点火粒子特效 EffectsSystem。入口 `src/planet/`（导入路径改为 `three` 与 `three/addons/...`）。
- **SpaceElevator**（github.com/Wexexortexort/SpaceElevator）：太空电梯轿厢 SEV-02 `car.glb`、导向环 `collar.glb`、方舟国际空间站 `station.glb`、地球与云层贴图 `earth.jpg` / `clouds.jpg`。
- **wandering-earth-3-blender-assets**（github.com/MiRaToo/wandering-earth-3-blender-assets，仓库声明未授予开源/商用许可，仅个人学习谨慎使用）：冰原履带运输车 `transporter.glb`。
- **earth-longtake**（github.com/Zbyy0311/earth-longtake）：点火长镜头 `engineScene()`、飘雪粒子、程序化远景发动机、运载车回退模型 `buildHaulTruck`。
- **第一人称控制器参考**：three.js 官方 `PointerLockControls`（three/addons/controls/PointerLockControls.js）的鼠标锁定视角方案，以及开源宇航员月面行走项目 **lunar-walk**（MIT，Copyright 2026 屈航，github.com/hh-hang/lunar-walk）的第一人称 + 移动端虚拟摇杆思路；本作按自身单文件、无构建依赖的情况原创实现 `src/fp.js`（未引入该项目的 vite/three-player-controller/three-mesh-bvh 依赖）。

## 本作原创部分
冰原地形/公路/检查点与驾驶物理（第二幕；V3 时曾用程序化叠加层模拟轮子，已在 V5 改为对原模型履带吊舱与履带板的真实绑定）、太空电梯轿厢内景与三种上升方式（第三幕）、空间站走廊/舱外甲板/主控站内景与 MOSS 剧情、队友宇航员、酒瓶与投掷、瞄准锁定与点火过场（第四幕）、第一人称控制器 `src/fp.js`、四幕剧情文案、HUD、WebAudio 合成音效、存档与结局结算。

## V3 改动要点
- 第二幕履带运输车：修正 `transporter.glb` 在 XZ 平面斜放约 54° 的问题（按主轴角度对正，不再用包围盒对齐）；4 个履带轮叠加程序化轮胎（圆柱 + 轮齿 + 轮辋 + 轮毂 + 橙色标记）并随行驶滚动；转向方向修正（右键右转、左键左转）；颜色改为标准材质 + 环境贴图 + 中性偏暖主光，去掉过曝自发光与偏蓝染色；尺寸校准为长约 19.5、宽约 10.0、高约 7.9（米）。
- 第三幕、第四幕按上文流程扩展为第一人称玩法。

## 目录
- `src/main.js` 总控与剧情；`src/ch1_engine.js`～`ch4_station.js` 四幕；`src/fp.js` 第一人称控制器；`src/planet/`、`src/recreation/` 复用模块；`src/audio.js`、`util.js`、`glb.js`；`src/style.css`、`src/index.html`
- `src/gen_assets.js` 由 `build.mjs` 自动生成（GLB 与压缩贴图的 base64），勿手改
- `assets_src/` 内嵌资产源文件；`test/t_*.mjs` playwright 测试脚本；`shots/v3/` V3 各幕截图（`c2-*` 第二幕、`c3-*` 第三幕、`c4-*` 第四幕、`m-*` 移动端）
- 调试入口：`window.__app`（`playNow(i)`、`gotoStory(i)`、`gainUnlock(n)`、`showEnding()`、`ending()` 等）

## 修改与构建
```
/opt/nodejs/22/bin/node build.mjs
```
先在 `src/` 改代码，构建会重新生成 `src/gen_assets.js` 并输出 `../流浪地球-火种.html`。

## 测试
用 playwright-core + 系统 chromium（SwiftShader 软件渲染，较慢）：
```
/opt/nodejs/22/bin/node test/t_load.mjs     # 启动冒烟
/opt/nodejs/22/bin/node test/t_truck.mjs    # 第二幕运输车：对正/转向/轮转/侧倾/尺寸
/opt/nodejs/22/bin/node test/t_ch2.mjs      # 第二幕（自动驾驶通关）
/opt/nodejs/22/bin/node test/t_ch3.mjs      # 第三幕：行走/碰撞/入座/三模式/对接
/opt/nodejs/22/bin/node test/t_ch4.mjs      # 第四幕：走廊/EVA/对话/砸 MOSS/锁定/点火/结局
/opt/nodejs/22/bin/node test/t_mobile2.mjs  # 移动端触屏：摇杆/转视角/交互按钮/模式面板/对话
```

### V4 追加（MOSS 550W 建模与剧情）
- 第四幕接入 MIT 许可的 **550W / MOSS 3D 机身**：`assets_src/moss.glb`（6.08 MB，约 8 万三角面，meshopt 压缩 + 256px 贴图）。来源：`RDK550P-MOSS`（MIT，github.com/RDK550W/RDK550P-MOSS）的 550W CAD → `langyan1022/moss-550w`（github.com/langyan1022/moss-550w）转出的 GLB → Blender WELD + DECIMATE 减面 → gltf-transform 压缩。运行时由 `MeshoptDecoder` 解码。
- 走廊吊装一台白色 MOSS（生活舱/走廊涂装），主控站为压暗涂装 + 红色发光镜头/光晕/点光源，镜头位置按模型实测换算（`MOSS_EYE_LOCAL`）；命中后镜头熄灭、机身变暗、火焰 sprite 起火，重启章节时复位。
- 主控站/走廊补充侧墙设备屏、检修口、顶部管线、舱门圆环与红色地面灯带。
- 对话按电影台词改写为 6 句（火种计划 / 没有人类的文明毫无意义 / MOSS 从未叛逃 / 加加林时代不允许带酒上太空），命中后再播「让人类永远保持理智，确实是一种奢求。」
- 全项目「方舟空间站」更名为「领航员空间站 / 领航员国际空间站」。
- 单文件体积 13.13 MB → 20.89 MB（内嵌 MOSS 模型）。

### V5 追加（运载车履带绑定与驾驶舱第一人称）
- 此前第二幕给运载车叠加的圆形“轮子”贴片已全部删除（原车是 4 条履带吊舱，不是轮式）。
- `assets_src/transporter.glb` 在 Blender（脚本 `tools/rig2.py` 思路）里重新拆分：`TruckBody` / `Chassis_Base` 外，4 条吊舱拆为 `Bogie_NL/NR/PL/PR`，吊舱内的外圈履带板拆为 `Link_<吊舱>_##`（共 345 个小节），吊舱保持原位与朝向。
- `src/ch2_drive.js`：`setupTrackRig` 对每条吊舱用履带板中心点的凸包筛出外圈板 → 按绕质心的极角排成闭环折线 → 弧长参数化；`trackTurn` 让履带板沿闭环按行驶里程滚动（局部单位与世界米按模型缩放换算），`updateBogieSteer` 让前履带同向、后履带反向随转向偏摆（±0.26 / ±0.15 rad）。内部负重轮/齿块保持静止。
- 驾驶舱第一人称：右上角「第一人称」按钮或 V 键切换。固定在驾驶位的仪表台、方向盘（随转向转动，带回正红色标记）、canvas 仪表屏（车速 / 车体 / 加力）、A 柱与顶梁；镜头随车身俯仰/侧倾，FOV 由 58 放大到 72 并随加力与车速微调。
- 已知限制：开源社区未找到比电影同人 GLB 更写实的免费运载车模型（Cozy Cars Kit、Kenney、Poly Haven、Sketchfab 均不合用），因此仍使用该 GLB 并自行绑定；该仓库未明示开源许可，仅个人学习使用。部分吊舱端部（主动轮一侧）原模型未建履带板网格，履带板经过该处时沿相邻两板的连线过渡。


## 许可

作者原创代码与内容采用 [MIT 许可](LICENSE)。仓库内复用的第三方模型、贴图及其许可状态见 [NOTICE.md](NOTICE.md)；其中运载车 `transporter.glb` 来源仓库声明未授予开源/商用许可，仅建议个人学习使用。本作是非官方同人作品，与电影版权方无关，请勿商用。

## 致谢

感谢 [planet-engine](https://github.com/nova-fable/planet-engine)、[SpaceElevator](https://github.com/Wexexortexort/SpaceElevator)、[wandering-earth-3-blender-assets](https://github.com/MiRaToo/wandering-earth-3-blender-assets)、[earth-longtake](https://github.com/Zbyy0311/earth-longtake)、[lunar-walk](https://github.com/hh-hang/lunar-walk)、[RDK550P-MOSS](https://github.com/RDK550W/RDK550P-MOSS)、[moss-550w](https://github.com/langyan1022/moss-550w) 以及 three.js 的作者与社区。


### V6 追加（NASA 公共领域模型）
- 队友张鹏换成 NASA 3D Resources 的 **Z2 Spacesuit**：`assets_src/z2_astronaut.glb`，4K 贴图降到 1K WebP 并做 Meshopt 压缩后 0.93 MB（原 16.9 MB）；游戏内按 1.88 m 归一并让身体前倾/轻晃表现“操作配电箱”，无模型时回退到原程序化宇航员。
- 第二幕加入 NASA 3D Resources 的 **Crawler**（阿波罗/航天飞机履带运输车，29 万三角面 → 简化至约 3 成、Meshopt 压缩后 3 MB）作为冰原路旁（进度约 41% 处、公路左侧约 58 m）的废弃重型履带平台，带圆形碰撞，压暗为旧工业灰。
- 两者均为 Draco 源文件，已用 gltf-transform 转成 Meshopt 以匹配游戏内已有的 `MeshoptDecoder`（不额外引入 DRACOLoader）。
- 单文件体积 22.47 MB → 27.47 MB。


### V7 更新（空间站流程与队友重做）
- **Z2 航天服绑定骨骼**：NASA 原始 Z2 Spacesuit 是双臂前伸的静态悬浮姿态。用 Blender 4.2 脚本 `tools/rig_z2_skin.py` 绕肩旋转 42° 把双臂放成自然下垂并烘焙为绑定姿态（前臂/手套独立壳体权重 1，袖子上段软权重过渡），加 4 根骨骼 ArmL / ArmR / LegL / LegR，导出后在游戏里以「静止四元数 × 增量四元数」驱动，避免直接写 `rotation.x` 覆盖静止姿态。行走时腿 ±0.5 rad、臂 ∓0.28 rad 反相摆动，身体前倾 + 起伏；操作配电箱时双臂前伸按箱；站立时面向玩家/目标点。蒙皮 GLB 经 1K WebP + Meshopt 压缩后 0.99 MB。
- **去掉 EVA → 主控站的瞬移**：EVA 完成后不再直接切到主控站对话机位。新增 B 区连接通道（L 形三段：东向 16 m → 南向 48 m → 西向 16 m，含导向灯带、肋框、顶灯、设备屏、管线），A 区走廊远端舱门改为双开滑门（EVA 期间红灯锁闭，完成后解锁滑开），主控站后壁开出门洞。`src/fp.js` 增加多矩形并集可走区 `setWorld(bounds, blockers, rooms)`。到达 MOSS 面前才在玩家当前位置开始第一人称对话，对话结束原地恢复行动。
- 第四幕提示文本同步改为步行路线指引（按住 Shift 快走）。
