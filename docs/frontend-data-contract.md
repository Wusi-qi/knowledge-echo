# 知识回响前端数据契约

审计基线为 [PR #3 的 `8282f5c`](https://github.com/Wusi-qi/knowledge-echo/commit/8282f5c)。本文保留从静态页面迁移到 v1 契约的审计记录；其中「现状」描述的是该历史基线，不是最新 `main`。当前正式页面的数据读取方式见 [正式案例的数据流](case-driven-rendering.md)。

| 联调文件 | 覆盖范围 |
| --- | --- |
| [knowledge-case.schema.json](schemas/knowledge-case.schema.json) | v1 发布格式和预制交互组件白名单 |
| [cervical-article.example.json](examples/cervical-article.example.json) | 图文块、图片引用、节点关系及追问 |
| [sleep-rhythm.example.json](examples/sleep-rhythm.example.json) | 节律和睡眠压力，两个节点复用同一个 2D 组件 |
| [cervical-3d.example.json](examples/cervical-3d.example.json) | 三个角色、评论映射、知识板、展品、局部与拆解视图 |

三个示例均为 `dataStatus: "demo"`，省略真实回答的标识和链接，以 `demo_note` 提供示例说明。

## 1. 当前数据从哪里来

| 区域 | 数据结构与读取路径 | 配置程度 |
| --- | --- | --- |
| 首页案例 | `.case[data-index]` 存放三个案例的标题、副标题、封面、标签和来源状态。颈椎、摄影用内嵌图片，睡眠用内嵌 SVG。`cases[]` 按同一索引提供画布标题、中心主题和节点。 | HTML 与内联 JS。[首页卡片](../index.html#L517) · [cases](../index.html#L587) |
| 画布和节点 | 节点是 `[标题, 简述]`，`wArticle[].labels[]` 补充节点副标题。`wGraph()` 用四点或五点固定坐标生成按钮，绘制中心主题到外围节点的连线，按案例选中入口。 | JS 写死结构与入口，无节点关系数据读取。[wGraph](../index.html#L1011) |
| 左栏回答信息 | `wArticle[]` 包含 `author,bio,words,date,stats,summary,canvas,labels`。标题和封面读取首页 DOM。原答入口可读可选的 `sourceUrl`，三个对象均未提供，点击时弹出原文提示。 | JS 模拟元数据与 URL 检查。[wArticle](../index.html#L690) · [wOpenSource](../index.html#L1012) |
| 画布右栏讲解 | `wInfo[案例][节点]` 是讲解与要点数组，`wExtra` 按标题与正文交替排列。`wNodeModes` 选择图文、侧栏 SVG 或 3D 入口。来源页签是固定提示，相关页签遍历同案例其他节点。 | 文案和模式写死，无逐段引文或关系引用。[wInfo](../index.html#L685) · [wNodeModes](../index.html#L743) · [wRenderDetail](../index.html#L999) |
| 相关评论 | `wCommentData[]` 每项为 `{question,likes,node,scene?}`，画布点击定位节点索引。睡眠全页用评论序号切换时刻和演示模式。3D 左栏加载后使用 `speakers[].text/commentLikes`，进入时用 `legacyComment` 匹配画布的 `scene`。 | 画布和睡眠写死。3D 列表读取本地 JSON 的角色台词，并非真实原评论。[评论数组](../index.html#L696) · [3D 评论](../index.html#L810) · [睡眠评论](../index.html#L990) |
| 2D 动态演示 | `wMini(kind)` 通过固定模式生成一个滑块和 SVG。睡眠全页包含 `sleepTopics`、`sleepPhases`、固定情境和公式。 | 预制 JS，没有通用时间轴、曲线或参数配置。[wMini](../index.html#L749) · [sleepTopics](../index.html#L947) |
| 3D 场景 | `xOpen()` 调用 Scene Lab 共享入口。默认 JSON 保存镜头 `view/position/target/fov`、灯光和八个资产的 `id/visible/position/rotation/scale`，经 `validateConfig()` 校验。`assetSpecs` 固定插槽和尺寸基准。 | 初始参数和变换来自 JSON；书本、房间、动画、灯光实现及插槽由代码预制。[xOpen](../index.html#L862) · [默认配置](../assets/scene-lab/default-config.json) · [校验](../assets/scene-lab/config.js) · [插槽](../assets/scene-lab/models.js) |
| 3D 对话与右栏 | 讨论 JSON 含 `version,caseId,statusLabel,defaultSpeaker,sources,speakers,topics,exhibit`。角色以 GLB ID 为键，关联台词和话题。`topics` 以键索引，包含标题、解释、示意图、知识标签和来源 ID。`xUpdateRight()` 同步评论选中及右栏，`topics[话题键].nodes` 为展示字符串。 | 内容读 JSON；锚点、点击检测、投影、避让和显示时机由 JS 实现。知识标签没有画布跳转绑定。[讨论配置](../assets/scene-lab/cervical-discussion.json) · [气泡](../assets/scene-lab/discussion.js) · [右栏](../index.html#L825) |
| 知识展示板 | 使用当前话题 `title/text/diagram` 绘制 CanvasTexture。`structure-stack` 支持高亮和最多三个标签；另一分支接受相对配置 URL 解析的同源图片 `diagram.src`。 | 文字与示意图可配，墙板、版式、颜色和绘制逻辑预制。[board.js](../assets/scene-lab/board.js) |
| 结构观察 | `exhibit` 包含主资源 `asset`、标签、提示、教学声明、`views[]` 和 `parts[]`。视图为 `id,label,asset,description`，部件为 `id,label,nodes,accent`。打开视图时加载 GLB，`exploded` 视图查找部件 mesh。 | 标签、资源引用和具名部件可配；旋转、缩放、复位、保存观察姿态及显隐高亮由代码实现。[structure.js](../assets/scene-lab/structure.js) |
| 来源与追问 | 画布和睡眠原答入口接受 HTTPS 知乎站点链接，缺失时弹窗。3D 右栏列配置中的来源说明，原答按钮走画布入口；共享气泡模块可显示 HTTP(S) 来源链接，示例链接为 `null`。 | 三处追问提交均显示本地提示。收藏使用本地 `knowledgeEchoSaved` 和案例索引。现有示例缺少已核验引文，暂无实时问答或新增节点。[原答与收藏](../index.html#L1012) · [气泡来源](../assets/scene-lab/discussion.js) |

运行时使用 [cervical-discussion.json](../assets/scene-lab/cervical-discussion.json)。[cervical_discussion.json](../assets/scenes/cervical_discussion.json) 是旧场景草稿，正式入口和共享渲染模块均未读取它。[catalog.json](../assets/catalog.json) 是运行时目录，[product-assets.json](../assets/scene-lab/product-assets.json) 是正式页的优化版覆盖，[import_manifest.json](../assets/import_manifest.json) 为资产入库记录。

## 2. 组件及资产白名单

| 呈现形式 | 当前能力 | v1 配置范围 |
| --- | --- | --- |
| 图文讲解 | 画布侧栏支持标题、段落、要点和固定封面预览。 | `article` 支持 `heading/paragraph/image` 块，按块插图和引文显示需要适配。 |
| 摄影 2D | 侧栏 SVG 有三种独立模式。光圈七档 f/1.8–f/16，快门六档 1/1000–1/2 秒，ISO 六档 100–3200。 | `photo_mini_v1` 选择 `aperture/shutter/iso`，档位与绘制由组件决定。目前没有三参数联动或独立摄影全页。 |
| 睡眠 2D | 侧栏支持压力、节律两个滑块。全页支持压力、节律和双曲线模式，24 小时拖动、播放／暂停、阶段跳转、无午睡／午睡对照。 | `sleep_timeline_v1` 选择 `pressure/rhythm/both`，可复用现有全页入口。`both` 专用于全页。阶段、公式和默认值由组件维护。 |
| 3D 立体讨论 | 固定颈椎立体书本，旋转、缩放、复位、开合动画、人物选择、气泡、评论与知识板联动。 | `cervical_discussion_v1` 配置三个角色、话题、知识板内容及展品文案。舞台与插槽由前端维护。 |
| 3D 结构观察 | 局部与拆解两种视图。拆解中可显隐和高亮椎骨、椎间盘和神经。 | 作为 3D 子配置，使用预制视图、资产、部件组和网格名。 |

资产目录基线共有 21 个 ID。各组件可复用的资产受对应插槽约束。

| 使用范围 | 资产 ID |
| --- | --- |
| 主场景三个角色，可绑定讨论 | `author_tripo`、`commenter_a_tripo`、`commenter_b_tripo` |
| 主场景固定道具 | `discussion_table_tripo`、`chair_tripo`、`commenter_stool_tripo`、`plant_tripo` |
| 主场景展品 | `cervical_spine_demo`，自带底座 |
| 结构观察按需加载 | `cervical_segment_demo`、`cervical_exploded_demo`。后者以 `bone_upper/bone_lower`、`disc`、`nerve` 绑定三个部件组 |
| 已入库，正式场景未使用 | `cervical_pedestal_demo` |
| 旧程序化资产，未绑定正式场景 | `book_pop_up`、`discussion_table`、`round_stool`、`author`、`commenter_a`、`commenter_b`、`teaching_wall` |
| `pending`，无文件路径 | `cervical_spine`、`camera_lens`、`sleep_clock` |

运行时加载目录下 `models/imported/` 的 GLB。正式场景优先加载八个主模型的 Web 优化版，失败时回到同 ID 原版，主场景单项仍失败则显示占位。结构观察失败时可切换模式或返回。颈椎素材始终标注「未经医学解剖核验的教学演示素材」。[加载器](../assets/scene-lab/assets.js) · [模型](../assets/scene-lab/models.js) · [结构观察](../assets/scene-lab/structure.js)

## 3. v1 字段与责任

一个 JSON 对象代表一个知识案例。每个节点至少包含一个可独立阅读的段落，作为图像、2D 或 3D 无法显示时的文字说明。原答 ID 用字符串传输，案例与节点 ID 供跨端引用。`nodes[]` 决定默认浏览顺序，`entryNodeId` 指定初始选中节点。镜头、时间轴、部件显隐、选中项与收藏是前端会话状态，独立维护。

| 字段 | 知乎原始数据 | 后端上游与内容编排 | 前端 |
| --- | --- | --- | --- |
| `schemaVersion,id,dataStatus,title,cover,tags` | 可提供已授权图片素材。 | 服务提供稳定案例 ID、版本、发布状态和媒体引用。AI 可建议展示标题及标签。 | 选适配器，解析封面并显示案例状态。 |
| `answer` | 问题 ID、回答 ID、原答链接、原始标题（通常取所属问题标题）、作者及已取得的时间和统计。 | 从可信采集数据归一化。AI 摘要标记为 `ai_supplement`。 | 格式化日期、计数，打开已验证的原答链接。 |
| `sourceFragments[]` | 授权获取且可定位的原答原句。 | 采集层保存快照并核验原句。AI 可以推荐候选位置，由服务核验后生成引用 ID。 | 按出处类型显示，解析引用并打开原答。 |
| `nodes[],entryNodeId,relations[]` | 原答内容可作为节点的依据。 | AI 或编辑生成主题、入口、关系与内容块，逐块记录 `origin`。 | 分配布局、决定呈现组件、显示来源。 |
| `comments[]` | 原评论 ID、正文、允许展示的作者、互动量及时间。 | 采集层验真，AI 可建议评论所属节点 `nodeId`；演示评论用 `demo`。 | 按节点显示评论，按 `speakers[].commentId` 联动角色。 |
| `presentation` | 可提供解释、台词的原始依据。 | 在白名单内选择组件和选项，组装话题、台词、节点及评论引用。 | 持有组件、媒体和资产映射，负责运行演示、气泡、知识板和结构观察。 |
| `recommendedQuestions[]` | 原回答可作为追问语境。 | AI 或编辑生成问题，提供 `nodeId` 和来源分类。 | 展示推荐问题或填入输入框，提交时沿用当前未接入 AI 的提示。 |

`relations[].type` 支持 `related`（无向）、`prerequisite`（`from` 是先修节点）与 `part_of`（`from` 属于 `to`）。`related` 存一条即可。首轮适配可用关系驱动右栏推荐，画布继续使用放射布局。关系连线、自动重排和追问插入节点需要单独实现。

## 4. 引文和补充内容

- `zhihu_quote` 代表逐字原句。正文、摘要、解释或台词如果使用该标记，必须与唯一引用片段的 `quote` 相同。后端通过 `snapshotId` 定位同一个原答快照。`paragraphIndex` 从 0 开始；`startOffset` 含、`endOffset` 不含，以快照中规范化纯文本段落的 Unicode 码点计数。核验通过后显示为「知乎原文」，可以在未实现原站段落定位时显示段落序号。
- `ai_supplement` 用于 AI 生成的摘要、解释或台词，显示「AI 补充」或「AI 摘要」。`editorial` 显示「编辑整理」。二者可用 `sourceRefs` 提供支撑片段，仍保留各自的来源标签。
- `demo_note` 显示为「示例说明」，`demo` 文本、评论和追问带示例标签。发布案例的正文、摘要、话题、结构说明、台词与追问不得使用 `demo` 来源。示例作者名只用于预览。
- `zhihu_comment` 仅来自可信原评论。评论与场景台词可以关联，台词按自身 `origin` 标注。角色头像或称呼不能作为原文依据。板面沿用案例状态标签，右栏按同一话题展示细粒度出处。

## 5. 校验与回退

[JSON Schema Draft 2020-12](https://json-schema.org/draft/2020-12/json-schema-validation) 负责结构、必填字段、长度、版本、组件选项和资产槽位。校验器显式启用 `format` 检查。发布端还需做以下语义核验。

1. 各自校验节点、片段、评论、追问的 ID 唯一性，内容块 ID 在所属节点内唯一，话题 ID 在所属场景内唯一。入口、关系两端、来源引用、评论目标、话题、话题节点及角色绑定评论必须存在。关系禁止自指和重复，先修关系禁止成环。默认角色必须存在。每条评论至多绑定一个角色，评论节点应属于该角色话题。
2. 核对发布案例的 URL 路径与问题、回答 ID 一致，快照属于同一回答。`endOffset > startOffset`，区间在目标段落内且切片逐字一致。核查案例状态和内容来源是否匹配。真实评论 ID 去重，并核验评论归属。单独保存正文来源与推荐追问来源。
3. 发布时从注册表核对媒体及 GLB ID、文件格式和绑定槽位。拆解部件必须解析到 GLB 中的 mesh。未知组件、未知必需资产与失效引用交回服务端修复，可用 JSON Pointer、错误码和案例 ID 指出位置。
4. 读取端先验证版本、案例信封与基础内容，再按节点验证呈现配置。已缓存或旧数据发生局部失效时，可将节点呈现降级为 `article`，保留有校验依据的文本和其他节点。丢弃无效可选引用并记录诊断。未知版本、缺少核心案例信息或没有有效节点时显示案例不可用。

| 输入异常 | 建议前端处理 |
| --- | --- |
| 缺少封面或图片解析失败 | 封面使用本地默认资源，节点图片保留描述或图注，知识板保留标题和文字。 |
| 缺少统计、标签、评论、片段或追问 | 省略未知统计，避免显示为零。规范化可选集合或缺失的集合字段为空数组并隐藏空模块。 |
| 节点入口、评论目标或关系无效 | 取第一个有效节点作为入口，过滤失效关系。无有效目标的评论可只读展示，禁用跳转和角色联动。 |
| 原答 URL 缺失、不安全或未核验 | 沿用原文提示弹窗。若自称 `zhihu_quote` 的块没有通过核验，隐藏该块，继续展示其他有效内容。 |
| 未知组件、模式或必需场景模型 ID | 保留文字、来源和追问，降级为 `article`。如果仅有结构子视图的模型失效，可保留讨论、禁用受影响的视图。 |
| 已知 GLB 下载或解码失败 | 复用优化版回原版及主场景单项占位。结构子视图可重试、切换到可用模式或返回。 |

正文按纯文本渲染。数据仅允许选取已注册资源，不能传入可执行 HTML、脚本、事件代码、GLB 远程 URL 或着色器。原答链接经过 URL 解析器验证 HTTPS、精确主机名和规范路径，v1 只接收 `zhihu.com` 与 `www.zhihu.com`。图片经审核资源 ID 解析，板面只使用受控的同源地址。`cervical_cover` 与 `sleep_cover` 是示例建议键，分别对应现有页面内嵌封面，适配时需注册。

## 6. 接入顺序与边界

1. **首页和画布**。将 DOM 索引替换为稳定案例与节点 ID，接入回答区、内容块、来源、评论和推荐追问。当前画布只有四点或五点布局。其他节点数量可先用节点列表展示，任意数量的图布局需要单独开发。
2. **预制演示**。从 `presentation` 分派到摄影侧栏 SVG、睡眠全页或颈椎场景。摄影或睡眠只需要模式映射即可复用；新曲线、图元、公式、参数组合或时间轴仍需编写组件。
3. **3D 内容适配**。把 `assetId` 和 `topicId` 映射为现有 `asset` 和 `topic`。将话题数组转为按 ID 索引的对象，将 `nodeIds` 解引用成右栏知识标签，将结构说明转成文字。通过 `commentId` 查找原评论和赞同数以替代旧序号映射。原文依据区域按 `origin/sourceRefs` 渲染，现有 `topics.sources` 只能展示配置说明。保留前端固定的模型、镜头、灯光、动画与教学声明。
4. **后续能力**。新增角色、任意模型插槽、相机轨道、网格绑定或交互动作需要新组件或升级场景预设。Scene Lab 调试 JSON 继续独立。建议联调响应体直接返回案例 JSON，按案例 ID 缓存。闭合字段或组件枚举发生变化时，随协议版本发布对应适配器。

## 7. 本地验收

在仓库根目录用支持 Draft 2020-12 的校验器检查三份示例。以下命令使用本地已有的 Python `jsonschema`，仓库无需安装运行时依赖。

```sh
python -X utf8 -c "from pathlib import Path; import json; from jsonschema import Draft202012Validator as V; load = lambda p: json.loads(Path(p).read_text(encoding='utf-8')); s = load('docs/schemas/knowledge-case.schema.json'); V.check_schema(s); v = V(s, format_checker=V.FORMAT_CHECKER); paths = sorted(Path('docs/examples').glob('*.example.json')); assert len(paths) == 3; [v.validate(load(p)) for p in paths]; print('3 examples passed')"
```

交付校验覆盖三份示例及其节点、评论、话题和来源的引用，也核对了 3D 示例中的资产 ID、原始 GLB 文件和拆解网格名。另验证了摄影三个预设模式与发布格式，并对未知组件、未知资源、重复角色、缺失引文依据等 12 项无效输入确认拒绝。这些检查用于数据契约验收，页面接入需在适配器实现后联调。
