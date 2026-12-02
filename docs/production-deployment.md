# 生产部署

## 部署形态

默认架构是单实例 Node.js + SQLite WAL + 持久化磁盘。它可以部署在 Render、Railway、Fly.io、单台云服务器或 Docker 主机上，适合早期生产流量。前置 Caddy、Nginx 或云负载均衡负责 HTTPS。

需要多实例时，不能共享同一个 SQLite 文件。应迁移到 PostgreSQL，并将限流与后台任务迁移到共享服务。

## 必需配置

| 变量 | 说明 |
| --- | --- |
| `APP_ORIGIN` | 正式 HTTPS 域名，例如 `https://knowledge.example.com` |
| `DATABASE_PATH` | 持久化数据库路径，Docker 推荐 `/app/data/knowledge-echo.db` |
| `COOKIE_SECURE` | 正式 HTTPS 必须为 `true` |
| `TRUST_PROXY` | 位于一层反向代理后设为 `1` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | 首次启动创建管理员；已有账户不会被重置密码 |
| `REQUIRE_EMAIL_VERIFICATION` | 开放注册的生产环境建议为 `true` |
| `SMTP_*` / `MAIL_FROM` | 邮箱验证和密码重置所需 SMTP |
| `AI_ENABLED` | 是否开放 AI 探索 |
| `AI_API_KEY` | AI 服务密钥，只保存在服务端 |
| `AI_BASE_URL` | OpenAI 为 `https://api.openai.com/v1` |
| `AI_MODEL` | 部署账户可用且适合问答的模型 ID |
| `AI_DAILY_LIMIT` | 每账户 24 小时成功调用上限 |

官方 API 文档在当前网络环境返回 403，因此真实模型 ID 必须在部署时以服务商控制台和官方文档为准。代码使用可配置的 Responses API 形状，不对模型或价格作硬编码承诺。

## Docker 启动

1. 复制 `.env.example` 为 `.env` 并填写生产值。
2. 确认域名 DNS 指向服务器。
3. 启动：

```bash
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:4173/healthz
```

4. 使用 `Caddyfile.example` 或现有反向代理签发 HTTPS。
5. 登录 `/admin.html`，导入并发布真实案例。
6. 打开 `/account.html` 验证注册、邮件验证、登录、密码重置和数据导出。

## 数据持久化与备份

Docker Compose 使用 `knowledge_echo_data` 命名卷。备份：

```bash
docker compose exec knowledge-echo node scripts/backup-db.mjs
```

默认写到容器内 `/app/data/backups`。生产环境应把备份复制到独立对象存储，并设置每日备份与保留策略。

恢复前先停止服务，保留当前数据库副本，再把备份文件恢复到 `DATABASE_PATH`。恢复后检查 `/healthz`、案例目录、账户登录和一次 AI 调用。

## 反向代理

`Caddyfile.example` 提供自动 HTTPS、压缩和 HSTS。使用 Nginx 时至少配置：

- TLS 终止与 HTTP 到 HTTPS 跳转
- 请求体上限 512 KB
- 对 `/api/auth/*` 和 `/api/ai/*` 的网关级速率限制
- 将真实客户端 IP 通过受信任代理头传递，并设置 `TRUST_PROXY`
- 只暴露 4173 端口给反向代理，数据库目录不对公网开放

## 运行与监控

- 健康检查：`GET /healthz`
- 结构化日志：stdout JSON，包含 `requestId`、状态码、耗时和用户 ID
- 管理员指标：`/api/admin/metrics`
- AI 运行列表：`/api/admin/ai-runs`
- 审计日志保存在 `audit_logs` 表

建议接入日志采集、进程存活告警、磁盘空间告警和 AI 错误率告警。不要记录密码、Cookie、SMTP 凭据或 AI 密钥。

## 安全检查

- 使用独立域名和 HTTPS。
- 使用密码管理器生成管理员密码。
- 启用邮箱验证和 SMTP。
- 限制 `AI_DAILY_LIMIT`，并在反向代理增加账户/IP 级限流。
- 定期执行 `npm audit --omit=dev`。
- 不把 `.env`、数据库、备份或 `data/` 提交到 Git。
- 只通过管理后台导入经过授权和语义校验的案例。
- 发布前由法律主体补充隐私政策中的公司、联系邮箱和数据处理者信息。

## 上线清单

- [ ] `npm test` 全部通过
- [ ] `docker compose build` 成功
- [ ] `/healthz` 返回 200
- [ ] HTTPS 与 Secure Cookie 生效
- [ ] 注册、登录、邮箱验证和密码重置可用
- [ ] 普通用户不能访问管理员接口
- [ ] 管理员可以导入、发布和撤回案例
- [ ] 收藏和探索记录可在两个浏览器同步
- [ ] AI 上游、JSON 校验和来源过滤可用
- [ ] 数据库每日备份并完成一次恢复演练
- [ ] 隐私说明、使用条款、联系渠道和专业内容审核已完成
