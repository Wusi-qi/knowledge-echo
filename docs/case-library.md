# 知识案例库

[Case Lab](../case-lab.html) 是内部验收入口。运行任意静态 HTTP 服务，从仓库根目录访问 `/case-lab.html`。可用 URL 片段直接打开案例，例如 `/case-lab.html#sleep`。

## 审计基线

| 代码 | 状态和数据来源 |
| --- | --- |
| `main` · `afd04f8` | 首页三个卡片的题名、封面、领域和来源提示在 [index.html](../index.html) 的 HTML 中。知识画布、初始节点、讲解和要点、作者简介、统计、评论与追问提示依赖 `cases`、`wInfo`、`wExtra`、`wArticle`、`wCommentData`、`wNodeModes` 和数组索引。收藏仍使用原来的本地索引。 |
| 摄影与睡眠（`main`） | `wMini()` 内置摄影档位、SVG 与效果公式，睡眠全页的 `sleepTopics`、`sleepPhases`、曲线、情境和评论定位也在 `index.html`。 |
| 颈椎 3D（`main`） | [cervical-discussion.json](../assets/scene-lab/cervical-discussion.json) 定义人物、话题、板面、来源和结构观察，镜头、灯光和插槽初值来自 [default-config.json](../assets/scene-lab/default-config.json)。Three.js 舞台、书本动画、点击与布局在 [Scene Lab 模块](../assets/scene-lab/) 内。 |
| 3D 资产目录（`main`） | [catalog.json](../assets/catalog.json) 包含 21 个 ID，[product-assets.json](../assets/scene-lab/product-assets.json) 覆盖 8 个优化版主模型。局部和拆解加载原有 GLB。旧程序化资产、待制作资产和独立展台维持原登记。 |
| Motion Lab · `3393268` | [PR #5](https://github.com/Wusi-qi/knowledge-echo/pull/5) 的独立受体动画。默认文案和分镜配置在该分支的 `assets/motion-lab.html`，绘制和 SVG 资产分别在 `assets/motion-lab/scene-animation.js`、`visual-assets.js`。支持固定四幕和 JSON 导入导出，暂未并入本分支或 v1 案例渲染路径。 |
| 契约 · `cdddce7` | [PR #4](https://github.com/Wusi-qi/knowledge-echo/pull/4) 提供 [前端数据契约](frontend-data-contract.md)、[v1 Schema](schemas/knowledge-case.schema.json) 及三个示例。案例库 PR 以契约分支为基准，同时包含已发布的 `main` 作为祖先。PR #4 合并后，可将案例库 PR 的目标改为 `main`。 |

## 文件结构

| 文件 | 用途 |
| --- | --- |
| [cases/registry.json](../cases/registry.json) | 8 条案例登记。稳定 ID、领域、开发状态、来源状态和模板引用。3 条已实现案例带 payload 和预览类型，5 条 `planned` 仅包含问题、拟用模板与节点草案。 |
| [cervical.json](../cases/cervical.json) · [photography.json](../cases/photography.json) · [sleep.json](../cases/sleep.json) | 现有 14 个知识节点的 v1 数据快照。保留教学示例标记，无真实答主、原文链接或引文声明。颈椎同步登记现有角色与拆解配置。 |
| [cases/templates.json](../cases/templates.json) | 10 个模板的稳定 ID、输入、动作、资源依赖、实现状态与能力边界。5 个已有正式实例，1 个实验室实现，4 个待开发。 |
| [case-lab.html](../case-lab.html) · [cases/lab.js](../cases/lab.js) | 读取登记表、模板及已实现案例的 v1 payload。已实现案例链接到现有知识画布，计划项只展示草案；模板卡可展开检查能力。 |
| [index.html](../index.html) | 仅新增三种 `casePreview` 白名单入口，用现有 `wOpen()` 打开画布。常规首页、画布、2D、3D 和收藏继续使用原实现。 |

登记表使用独立的 `registryVersion` 管理实施元数据。案例正文只使用 `schemaVersion: "1.0.0"` 和已有 v1 Schema。计划项留在登记表，待采集和核验阶段无需补写空作者或伪造知乎回答。开发状态 `available` 表示已有可用的交互，来源状态 `demo` 表示教学示例。两者独立。

## 后续数据接入

1. 后端先按 v1 Schema 校验案例正文，再做 ID、节点引用、讨论话题、来源和资产的语义校验。模板登记表只用于发现与规划，新增配置能力需要更新相应组件和契约。
2. 先将首页和画布的静态数组改为读取已发布案例。沿用当前白名单`casePreview`入口做回归，并为数值收藏和固定节点选中提供稳定 ID 的迁移映射。案例库中的快照在适配器上线前由 Case Lab 读取，正式页内联内容仍需同步维护。
3. 让 2D 和 3D 组件通过`presentation.component`接收数据。摄影和睡眠只接入已开放的模式；颈椎从同一 payload 派生当前讨论 JSON 形状。Motion Lab 合并并完成适配后，再将受体模板注册进 v1 的新契约版本。
4. 将已通过组件验收与来源核验的案例加入正式首页发布列表。待开发条目只保留内部预览。引用区只展示经核验的原文片段，其余内容按契约标注示例、编辑整理或 AI 补充。

Case Lab 的加载错误显示在页面内。未知或计划项的 `casePreview` 参数沿用常规首页，当前正式页无需请求案例注册表。
