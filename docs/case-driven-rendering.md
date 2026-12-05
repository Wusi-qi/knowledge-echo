# 正式案例的数据流

基线为 `main` 合并 PR #4 和 PR #6 后的 `0eaba17`。Motion Lab 继续由独立的 PR #5 验收。

## 运行流程

1. [正式页面](../index.html) 保留原首页卡片 HTML 作为即时显示内容和已验收的视觉预设。加载完成后，`cases/runtime.js` 用登记表顺序、案例问题、封面 ID、简介、标签和出处状态更新卡片。教学案例的首页短文、徽标、图标预设和旧版统计排版资料仍由登记表的 `display` 字段保存。已核验回答在有作者信息时显示实际作者。
2. 读取 [案例登记表](../cases/registry.json)、[模板登记表](../cases/templates.json) 和对应的 v1 JSON。经检查和适配的数据按 `caseId`、`nodeId` 存取。画布既可以画中心连线，也可以画 v1 `relations` 中连接两个外围节点的虚线。点击关联页签可沿关系跳转。
3. 右栏从 `blocks` 显示讲解。来源页签读取关联的 `sourceFragments`。演示说明与已核验引文分开显示，纯文本渲染。已核验原文的跳转仅接受与问题、回答 ID 一致的 HTTPS 知乎链接。相关评论按 `nodeId` 定位，推荐追问优先匹配当前节点。
4. 注册且受支持的 `presentation.type` 和 `presentation.component` 选择现有组件。摄影和睡眠沿用模式白名单。颈椎入口继续调用现有立体书本，引导到已有结构观察，人物、板面和拆解互动仍由现有 Scene Lab 组件和讨论配置负责。选中评论与角色通过案例 JSON 的 `speakers[].commentId`、`assetId` 对应。未知组件或模式显示文字和降级提示。
5. 收藏按账户作用域存储：访客使用 `knowledgeEcho.guest.savedIds.v1`，登录用户使用 `knowledgeEcho.user-<userId>.savedIds.v1`。第一次读取访客数据时，将 `knowledgeEchoSaved` 的旧索引 `0/1/2` 映射为 `cervical/photography/sleep`。账户之间不合并或迁移收藏。拖动时使用的临时布局索引只负责定位，节点选中使用稳定 ID。

运行时适配只检查页面实际使用的字段。发布端仍需使用 [v1 Schema](schemas/knowledge-case.schema.json) 和语义检查做完整校验。坏文件、超时或版本不符时，已有首页卡片保留静态预设，图文面板显示可读的备用内容。合法 JSON 中缺少单个字段时，保留可用内容，丢弃无效引用和图块。封面当前可引用 `cervical_cover`、`photography_cover`、`sleep_cover` 三个本地预设，缺失时显示通用封面。数据正文渲染为纯文本。

## 新增内部案例

参考 [communication-mock 示例](../cases/communication-mock.json)。

1. 新建 `cases/<id>.json`。文件名、负载 `id` 和登记 ID 一致，建议用小写连字符。沿用 `schemaVersion: "1.0.0"` 和 `dataStatus: "demo"`。使用原创虚构题材时明确标注，无需提供知乎原答、真实作者或引文。文本节点用 `presentation: {"type":"article"}`，填好入口节点、节点 ID、正文、评论及来源说明。
2. 在 `cases/registry.json` 加一条记录，设置 `status: "internal"`、`sourceStatus: "demo"`、`templateIds: ["article"]`、`preview: "product_canvas"` 以及同名 `payload`。原样保留 `planned` 记录。
3. 通过 HTTP 打开 `/case-lab.html#<id>`，点击「预览正式案例」。也可以直接访问 `/index.html?casePreview=<id>`。新增案例共享正式画布及侧栏，无需改动 HTML 或渲染器。内部条目只在 Case Lab 或明确预览地址显示，正式首页和示例合集只列 `available` 条目。

内部链接是研发环境的展示入口。静态托管上的 JSON 可以由知道路径的人访问，内部素材应保持可公开的 Mock 内容。
