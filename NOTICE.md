# 第三方来源与许可说明（NOTICE）

本仓库作者原创的代码与内容采用 MIT 许可（见 LICENSE）。以下第三方素材/思路按各自来源使用，**不适用本仓库的 MIT 许可**，版权归原作者所有：

| 来源 | 用途 | 许可 / 声明 |
|---|---|---|
| [nova-fable/planet-engine](https://github.com/nova-fable/planet-engine) | 第一幕：行星发动机建模、33 个部件拆解、点火特效（`src/planet/`） | MIT |
| [Wexexortexort/SpaceElevator](https://github.com/Wexexortexort/SpaceElevator) | 第三幕：太空电梯轿厢 `car.glb`、导向环 `collar.glb`、空间站 `station.glb`、地球与云层贴图 | 以原仓库声明为准，未在本仓库重新许可 |
| [MiRaToo/wandering-earth-3-blender-assets](https://github.com/MiRaToo/wandering-earth-3-blender-assets) | 第二幕：运载车 `transporter.glb`（本仓库在其上于 Blender 拆分了四条履带吊舱与履带板，见 `tools/rig2.py`） | 原仓库声明未授予开源/商用许可，仅个人学习谨慎使用 |
| [Zbyy0311/earth-longtake](https://github.com/Zbyy0311/earth-longtake) | 点火长镜头、飘雪粒子、程序化远景发动机、回退运载车模型 | 以原仓库声明为准 |
| [hh-hang/lunar-walk](https://github.com/hh-hang/lunar-walk) | 第一人称 + 移动端虚拟摇杆的**思路参考**（`src/fp.js` 为本作重新实现，未引入其依赖） | MIT；three.js `PointerLockControls` 为 three.js 自带（MIT） |
| [RDK550W/RDK550P-MOSS](https://github.com/RDK550W/RDK550P-MOSS) → [langyan1022/moss-550w](https://github.com/langyan1022/moss-550w) | 第四幕：MOSS / 550W 机身 `moss.glb`（经 Blender 减面与 gltf-transform 压缩） | MIT（Copyright (c) 2026 张晓烨 Leaf） |
| three.js（r180） | 渲染引擎（经 npm 引入） | MIT |
| [nasa/NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources) · **Z2 Spacesuit**（`assets_src/z2_astronaut.glb`） | 第四幕舱外队友张鹏的航天服（本项目用 Blender 4.2 经 `tools/rig_z2_skin.py` 改为双臂下垂绑定姿态并加 4 根骨骼做行走动画；经 gltf-transform：贴图降至 1K WebP、Meshopt 压缩） | NASA 3D Resources，站点声明资源可免费下载使用、不主张版权；须遵守 NASA 媒体使用指南（不得暗示 NASA 背书）。非 NASA 产品，未被 NASA 认可 |
| [nasa/NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources) · **Crawler**（`assets_src/crawler.glb`） | 第二幕冰原路旁的废弃重型履带运输平台（经 gltf-transform 简化至约 3 成面数、Meshopt 压缩、压暗色彩） | 同上（NASA 3D Resources / 媒体使用指南） |

剧情台词取自《流浪地球》《流浪地球2》及非官方网络整理，版权归电影版权方所有。本作是非官方同人作品，与电影版权方无关，仅供学习交流，请勿商用。
