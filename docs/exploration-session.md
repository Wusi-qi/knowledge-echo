# 睡眠个人探索协议 v1

入口为睡眠知识画布底部的 Mock 追问。先从选定回答的 v1 节点构建初始图，中心展示问题。原回答与个人视图共用公共案例；个人视图克隆节点表并依次应用补丁。视图、布局和记录保存在当前浏览器同源 localStorage 的 knowledgeEcho.exploration.v1.sleep 键。不同浏览器、设备或账户之间尚无同步。同一浏览器的多个标签页采用最后保存的快照。

## 联调

在 cases/exploration.js 的 ask 边界替换本地 mock(question,current,graph)。真实请求应携带 caseId、选定回答 ID、当前节点 ID、问题及已知节点 ID。当前不传输用户输入。服务端返回单个 graph patch，经 apply 验证后再写入探索会话。现有公共案例 v1 Schema 继续独立使用。

| type | 必填内容 | 应用语义 |
| --- | --- | --- |
| answer | target、text、source、sourceRef | 在目标节点的个人记录显示答复 |
| add | id、target、title、text、source、sourceRef、presentation | 新 ID 加入节点表，建立 target → id 的 related 边 |
| locate | target、text | 选中已有节点并保存定位记录 |
| supplement | target、text、source、sourceRef | 在目标节点添加带来源的另一种讲解 |

source 允许 ai 或 other，与 mock-sleep-ai、mock-sleep-other 一一对应。这两个引用标识本地教学素材，没有作者身份或原文 URL。初始回答继续沿用公共案例中的 answer 与 sourceFragments。接入真实内容时应由后端提供经过核实的回答 ID 和来源片段，经来源解析层授权后开放原文链接。

例如提问“午睡有什么影响？”会产生以下补丁。

```json
{"type":"add","id":"personal-nap","target":"pressure","source":"ai","sourceRef":"mock-sleep-ai","title":"午睡与睡眠压力","text":"白天的小睡可以释放一部分睡眠压力。","presentation":{"type":"article"}}
```

节点 ID 必须符合小写 ASCII 标识符规则并带 personal- 前缀。重复 ID、悬空目标、非法来源、未知补丁类型、空正文或过长文本会被拒绝。动态节点支持图文讲解，其他呈现组件使用正文降级。历史恢复时逐条重验补丁，失效补丁及依赖它的记录被跳过。

## 会话

version 为 1，caseId 为 sleep，view 为 personal 或 original。turns 按顺序保存 {question,patch}，最多 200 条，每次提问最长 2000 字。canvas 为两种视图分别保存当前节点 node、页签 tab、平移 x/y、zoom、中心位置 root 和按稳定节点 ID 索引的 positions。坐标以画布百分比表示，平移使用 CSS 像素。刷新恢复记录，重置清空当前案例的个人内容并恢复初始布局。

## 验收输入

依次试“疲劳和困意有什么区别？”、“午睡有什么影响？”、“午睡呢？”、“其他答主怎么看？”和“晨光与作息有什么关系？”。预期依次是直接答复、暖黄新节点、定位已有节点、补充当前节点和青绿新节点。使用原回答视图检查隔离，再回到个人视图；刷新和确认重置分别验证恢复和清除。其他输入给出演示范围提示。
