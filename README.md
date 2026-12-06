# 知识回响 · Knowledge Echo

把知乎长回答变成可探索、可追问的知识空间。知乎黑客松参赛作品。

**在线演示**：<https://knowledge-echo-361128-14-1542529566.sh.run.tcloudbase.com>

## 内置案例

| 案例 | 呈现方式 |
| --- | --- |
| 认识颈椎 | 知识画布 + Three.js 3D 结构探索 |
| 摄影曝光 | 光圈 / 快门 / ISO 2D 参数实验 |
| 为什么很累，却还是睡不着 | 睡眠压力 × 昼夜节律时间轴、腺苷受体四幕动画 |

睡眠案例中点击预设追问「咖啡因为什么能提神？」，展开新节点后即可打开咖啡因四幕动画。

## 产品能力

- 知识画布：长回答拆成节点与关系，按需展开，支持 AI 追问后动态扩展。
- 多形态呈现：图文讲解、2D 动态演示（光圈实验、睡眠时间轴、咖啡因动画）和 3D 场景。
- AI 追问：`/api/ai/explore` 与 `/api/ai/rehearsal` 接入 DeepSeek（OpenAI 兼容 chat 接口），支持多轮历史；输出经过 JSON Schema、节点白名单和来源白名单校验。
- 知乎搜索引用：追问时调用知乎开放平台搜索，命中结果作为补充来源并入引用列表，并标注为「相关知识」而非原文。
- 账户与同步：邮箱密码注册、登录、验证、密码重置与修改、账户注销和数据导出；收藏、知识画布状态和睡眠探索记录通过服务端 SQLite 跨设备同步。
- 发布后台：案例导入、草稿保存、Schema 与语义校验、发布和撤回，操作写入审计日志，并提供 AI 调用记录与运行指标。
- 体验与安全：日间 / 夜间主题、响应式布局、键盘导航、axe 可访问性验收；Helmet/CSP 安全头、CSRF 来源校验、HttpOnly 会话、速率限制、JSON 日志和请求 ID。

## 技术栈

- Node.js 24
- Express 5
- SQLite WAL（Node 内置 `node:sqlite`）
- 原生 HTML / CSS / JavaScript
- Three.js 0.160.1
- DeepSeek（OpenAI 兼容 chat 接口）
- 知乎开放平台搜索

SQLite 与单实例设计适合直接上线和早期运营。需要多实例横向扩展或高并发写入时，应将数据访问层迁移到 PostgreSQL，并将会话与限流迁移到共享存储。

## 项目结构

```text
index.html / app.js     主前端（知识画布、案例页、AI 追问）
cases/                  案例配置、演示内容与集成预演数据
assets/                 3D 模型、Motion Lab 动画与场景资源
server/                 Express 服务、AI 接口、知乎搜索与预演案例
scripts/                资源校验与数据库备份
docs/                   设计文档、API 文档与部署文档
tests/                  测试夹具
```

## 本地启动

复制 `.env.example` 为 `.env`，至少配置：

```dotenv
APP_ORIGIN=http://127.0.0.1:4173
DATABASE_PATH=data/dev.db
COOKIE_SECURE=false
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-long-random-password
REQUIRE_EMAIL_VERIFICATION=false
AI_ENABLED=false
```

然后运行：

```powershell
npm ci
npm start
```

打开 <http://127.0.0.1:4173/>。管理员入口为 `/admin.html`。

启用 AI 追问时补充：

```dotenv
AI_ENABLED=true
AI_API_KEY=your-deepseek-key
AI_BASE_URL=https://api.deepseek.com/v1
AI_MODEL=deepseek-chat
AI_API_STYLE=chat
```

配置 `ZHIHU_ACCESS_SECRET` 后，追问会合并知乎搜索结果作为补充引用；没有配置时自动跳过。

## 测试

```powershell
npm test
```

测试覆盖健康检查、案例目录、注册登录与状态同步、CSRF 与鉴权边界、AI 输出校验与来源过滤、管理员发布流程，以及全部案例、模板、资产和本地链接校验。

## 部署

线上使用腾讯云 CloudBase 云托管（容器）部署。也支持 Docker 单实例部署：

```powershell
Copy-Item .env.example .env
# 填写生产域名、管理员、SMTP、AI 密钥和模型
docker compose up -d --build
docker compose ps
```

生产部署、HTTPS、备份恢复和上线检查见 [生产部署](docs/production-deployment.md)，接口说明见 [服务端接口](docs/api.md)。

## 内容边界

仓库自带案例和演示追问是明确标注的教学示例，不是已核验的知乎原文。正式上线前必须通过 `/admin.html` 导入已授权、已核验并有可定位来源片段的真实内容。没有 AI 密钥时产品仍可浏览和同步本地内容，但 AI 追问会显示「尚未配置」。
