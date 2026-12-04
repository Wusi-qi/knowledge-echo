# 动态咖啡因组件接入试点

## 当前范围与依赖

本分支保留组件能力审计 4c38a3e。PR #12 的 7ac7136 尚未合并，涉及正式画布、适配器、运行时和 Motion Lab。本分支只增加隔离模块及浏览器测试夹具，正式入口将在后端验收后接线。测试由按钮加载明确标记的 Mock 响应，未读取追问测试集，也未用输入关键词选择组件。

## 白名单

| 场景 | 组件 | 参数 | 能力 |
| --- | --- | --- | --- |
| sleep / caffeine-receptor | receptor_competition_v1 | type 为 interactive_2d，config 只能包含 mode: caffeine | 动态试点可用。使用仓库现有播放器和内置 SVG；播放、暂停、跳幕、拖动、倍速 |
| 其他案例、语义、组件或配置 | article | 纯文本与已核验来源 | 保持节点可读，无动画入口 |
| 无效来源、目标或节点标识 | 拒绝补丁 | 保持原图 | 未经核验的来源不能进入图文或组件 |

可选能力元数据继续沿用 cases/templates.json。静态节点与动态节点可共用 resolvePresentation；动态分支同时受本地组件、案例和题材约束。静态颈椎继续由已有契约及渲染器负责。没有增加公共 Schema 字段。

## 后端到前端

- 后端通过当前案例、目标节点、问题以及核验后的来源进行知识分析。仅当主题确实是咖啡因与腺苷受体竞争时，提议 topic 为 caffeine-receptor 和以下 v1 presentation。topic 是隔离适配器的受控语义字段，需要联调确认映射；不写入公共知识案例。
- 前端模块接受 `adaptPilotAdd({topic, patch}, {caseId, nodes, registry, sources})`。caseId、登记表和来源 Map 由宿主建立，不能由生成结果覆盖。输出是 add（含规范化节点及来源）、locate 或 reject。合法输入识别到已有正式 caffeine 节点或同主题个人节点时输出 locate。
- 对 PR #12 状态需要特别确认：该版本后端使用 sourceRefs 与 citations 并令新增节点 presentation 为 article，部分路径使用 ai-server。试点目前绑定 mock-sleep-ai 等宿主来源记录，正式集成必须由适配层把已校验的后端引用映射到宿主来源记录，再交给渲染器。不得直接信任模型生成的链接或引用。
- 展示配置非法、模式未知或超出语义范围时依旧保留已校验的标题、正文和来源，presentation 规范化为 article。播放器只加载写死的本地文件，不接收任意 URL、HTML、脚本或路径。

```json
{
  "topic": "caffeine-receptor",
  "patch": {
    "type": "add",
    "id": "personal-caffeine",
    "target": "pressure",
    "title": "咖啡因与受体",
    "text": "受控教学示意。咖啡因不能替代睡眠。",
    "source": "ai",
    "sourceRef": "mock-sleep-ai",
    "presentation": {
      "type": "interactive_2d",
      "component": "receptor_competition_v1",
      "config": { "mode": "caffeine" }
    }
  }
}
```

## 播放器与验收

宿主从相同源、同一 iframe 收到首次合法 `knowledge-echo:motion-step` 并发出 ready 状态，再显示章节状态。若加载完成但时钟未初始化，或 8 秒无合法消息，则拆除 iframe 并显示图文回退。播放器复用本仓库实现，无动画改动。测试夹具的三栏、底部输入、位置和缩放仅用于隔离验证，不代表正式页面已接线。

- `node --test tests/presentation-pilot.test.mjs`
- `python -X utf8 tests/presentation-pilot-browser.py`（Python Playwright、Chrome，录屏保存到仓库外）
- 浏览器覆盖合法新增和真实播放器、暂停与切章、返回和刷新、原回答隔离、正式睡眠案例 ID 去重、非法参数与来源、资源缺失及 ready 超时。

## 正式接线节点

PR #12 验收后，从更新后的 main 比对真实的探索返回协议、来源校验和节点结构，接入正式 runtime 与 graph patch 分支。将入口放在动态节点讲解侧栏，挂到现有三栏与底部输入；用现有个人会话保存并在刷新时重验证。随后在真正的正式画布重复上述浏览器回归，再决定是否合并试点。
