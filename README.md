# 知识回响

知识回响是一套可独立部署的知识探索产品。它把长回答组织为知识画布、2D 动态演示和 3D 立体场景，并提供账户同步、AI 追问、来源引用校验和内容发布后台。

## 产品能力

- 首页案例轮播、知识画布、摄影参数实验、睡眠时间轴、咖啡因四幕动画和颈椎 3D 场景。
- 邮箱密码注册、登录、邮箱验证、密码重置、密码修改、账户注销和数据导出。
- 收藏、睡眠探索记录和知识画布状态通过服务端 SQLite 跨设备同步。
- OpenAI Responses API 或兼容端点 AI 追问，输出经过 JSON Schema、节点和来源白名单校验。
- 管理员案例导入、草稿保存、Schema 与语义校验、发布和撤回，操作写入审计日志。
- 日间/夜间主题、响应式布局、键盘导航、焦点管理和 axe 可访问性验收。
- JSON 日志、请求 ID、速率限制、CSRF 来源检查、HttpOnly 会话和 Helmet/CSP 安全头。
- Docker 单实例部署、持久化卷、健康检查、数据库备份脚本和发布文档。

## 技术栈

- Node.js 24
- Express 5
- SQLite WAL（Node 内置 `node:sqlite`）
- 原生 HTML / CSS / JavaScript
- Three.js 0.160.1
- OpenAI Responses API 兼容接口

SQLite 与单实例设计适合直接上线和早期运营。需要多实例横向扩展或高并发写入时，应将数据访问层迁移到 PostgreSQL，并将会话与限流迁移到共享存储。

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

## 测试

```powershell
npm test
```

测试覆盖：

- 健康检查和正式案例目录
- 注册、登录、会话、状态同步、密码修改和数据导出
- CSRF 拒绝和鉴权边界
- AI JSON 输出、节点校验和未知来源过滤
- 管理员权限、案例发布和无效案例拒绝
- 全部案例、模板、资产、哈希和本地链接

## Docker

```powershell
Copy-Item .env.example .env
# 填写生产域名、管理员、SMTP、AI 密钥和模型
docker compose up -d --build
docker compose ps
```

生产部署、HTTPS、备份恢复和上线检查见 [生产部署](docs/production-deployment.md)，API 见 [服务端接口](docs/api.md)。

## 内容边界

仓库自带案例是明确标注的教学示例，不是已核验的知乎原文。正式上线前必须通过 `/admin.html` 导入已授权、已核验并有可定位来源片段的真实内容。没有 AI 密钥时产品仍可浏览和同步本地内容，但 AI 追问会显示“尚未配置”。
