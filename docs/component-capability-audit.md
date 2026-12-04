# 知识呈现组件与资产审计

正式基线 `0c6e096`，候选输入来自 PR #13 的 `4813093`。主要证据为 [模板登记](../cases/templates.json)、[资产目录](../assets/catalog.json)、[v1 Schema](schemas/knowledge-case.schema.json)、[正式适配](../cases/runtime.js)、[正式页面](../index.html)、[Motion Lab](../assets/motion-lab/README.md)、[Scene Lab](../assets/scene-lab/README.md) 和 [探索实现](../cases/exploration.js)。

已有登记项新增可选的 `capabilityAudit` 审计元数据，记录表达类型、适用边界、白名单输入、资源、动作、动态调用现状与降级。保留原 `registryVersion` 和 `status/schemaComponent`；消费者仍使用原字段。该元数据可作为后端白名单的评审输入，实际启用状态应由已部署的客户端能力决定。

| 登记 ID | v1 表达和合法配置 | 可复用边界、动作和降级 |
| --- | --- | --- |
| article | `{"type":"article"}`，无 component/config；正文 blocks | 跨案例解释，支持标题、段落、依据、关联及已有 preset 图。Schema 也容许 managed，正式适配只认 preset，画布实际只画三种已注册封面。缺图忽略、缺正文用描述；动态节点当前只能展示纯文本。 |
| parameter-experiment | `interactive_2d / photo_mini_v1`，`config.mode=aperture\|shutter\|iso` | 独立单参数滑块、内联 SVG。景深范围、同速拖影、噪点趋势；无真实孔径、实际成像或曝光联动。无外部资产 ID；非法模式退图文。代码可在其他节点呈现同一实验，语义限摄影。 |
| time-evolution | `interactive_2d / sleep_timeline_v1`，`config.mode=pressure\|rhythm\|both` | 固定睡眠曲线、时段、播放/暂停、拖动、跳段、午睡对照。pressure/rhythm 还提供侧栏迷你图；both 只进完整演示。内联 SVG，非法模式退图文。完整演示复用睡眠界面，语义限睡眠教学。 |
| object-interaction | `interactive_2d / receptor_competition_v1`，仅 `config.mode=caffeine` | 固定四幕腺苷/咖啡因机制。正式播放器播放、暂停、章节、进度、倍速与重播；Lab 的 JSON 导入导出与时长不属于公共 config。无外部目录 ID，依赖内置 SVG 与脚本。非法配置应退图文；当前正式嵌入缺少显式就绪超时回退。 |
| scenario-3d | `scene_3d / cervical_discussion_v1`，无 mode；必填 defaultSpeaker、speakers、topics、exhibit | 正式只开启颈椎。开书、人物/话题、展板、视角、进入结构观察。三个固定样式角色各出现一次，1–12 条话题，可带受限展板图；模型、舞台和开书固定。正式入口读取节点 speakers 的评论映射，实际讨论脚本/展品/布局来自固定 Scene Lab 配置，v1 可填字段只有部分在正式运行时消费。 |
| structure-3d | 同 `cervical_discussion_v1` 的展品子视图。固定 `segment`/ `exploded` 和 `bone`/ `disc`/ `nerve` 部件组 | 局部/拆解、显隐/高亮、旋转、缩放、复位。现为颈椎场景内入口；无独立 Schema ID，不能直接编排任意 GLB 或解剖路径。加载或匹配失败使用提示；外层解释继续可读。 |

除图文外，正式 graph patch **当前都无法直接调用**。端内复用和跨主题复用需区分：现有滑块/时间轴/讲解外壳、SVG 图元、Scene Lab 加载器可以作为代码或资源重用，但各交互的语义、数据与发布入口仍受表中约束。登记中仍为 planned 的四类是任意因果机制、分支对话、多观点对照、空间路径动画。咖啡因固定机制与 3D 话题切换分别已有特例，其实现无法实例化这四种模板。

## 资产盘点和缺口

- `assets/catalog.json` 共 21 条。7 个程序化 starter glTF 是基础演示素材；11 个入库 GLB 是 starter；`cervical_spine`、`camera_lens`、`sleep_clock` 为无文件的 pending。目录无 approved，素材存在和审查/发布状态分别跟踪。需要注意 `cervical_spine` 仍 pending，而 `cervical_spine_demo` 已可加载为教学模型。
- 场景的八个必需 GLB 为 `author_tripo`、`commenter_a_tripo`、`commenter_b_tripo`、`discussion_table_tripo`、`chair_tripo`、`commenter_stool_tripo`、`plant_tripo`、`cervical_spine_demo`。结构观察再按需使用 `cervical_segment_demo`、`cervical_exploded_demo`。`cervical_pedestal_demo` 入库但未被正式场景作为必需模型引用；书本、房间与展板来自运行时代码。
- 八个 Web 优化包在独立 manifest 中沿用源资产 ID；实际校验了 byte 和 SHA-256。正式优先优化版本，失败重试原 GLB；个别主模型失败可使用占位图。Three.js/CDN、WebGL 及资产路径都是运行依赖，场景渲染能否启动应由客户端判断，目录状态不足以判定。
- 2D 视觉资源属于内联及组件资产。摄影有三套 SVG 和固定档位，睡眠有内置曲线与状态插图。Motion Lab 的 `adenosine`、`caffeine`、`face-*`、`receptor`、`cell-membrane`、halo、信号和拖尾等符号可以在 SVG 中复用；图元不会赋予任意路径、机制或动作的可配置性。图文生产只可选 `cervical_cover`、`photography_cover`、`sleep_cover`；未来插图应登记许可、尺寸、alt 和内容审核。
- **首选小资产**：来源审查后制作固定焦距的孔径 SVG，以及经审核的颈肩肌群/神经路径静态标注图。孔径滑块需要新的绘制逻辑；肌群图可先使用图文。分割前后图和设备说明适合手机人像选题，但来源尚不合适。既有颈椎模型只适合观察结构，不承载突出、诊断或上肢神经路径。
- **组件缺口**：光圈孔径交互、曝光三参联动、手机虚化分割对比、通用机制编排和路径动画需要独立能力；补一张图或一个模型无法补齐交互。先确认实际需求与资料，现阶段无需新增大型模型。

另见 [候选覆盖矩阵](component-coverage-matrix.md) 和 [匹配协议及试点计划](component-matching-proposal.md)。
