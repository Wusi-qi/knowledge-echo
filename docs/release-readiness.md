# 交付状态

## 已完成

- 静态前端已升级为 Node.js + Express + SQLite 的可部署产品。
- 注册、登录、邮箱验证、密码重置、密码修改、注销和数据导出。
- 收藏与睡眠探索状态按账户隔离并跨设备同步，切换账户不会串写。
- AI 追问服务端代理、每日额度、JSON 输出校验、节点校验和来源白名单。
- 公共节点与当前账户个人节点均可持续追问；跨账户个人节点返回 `404`。
- 咖啡因播放器使用同源专用 framing 策略，其他页面继续禁止被嵌入。
- 管理员案例草稿、发布、撤回、Schema 校验、AI 运营记录与审计日志。
- 生产安全头、CSP、CSRF 来源检查、HttpOnly 会话、密码 scrypt 哈希和速率限制。
- Docker、持久化卷、健康检查、备份脚本、HTTPS 示例和上线文档。
- 后端集成测试、案例与资产校验、Chromium 桌面/移动端回归。

## 上线配置项

以下不是代码缺口，而是运营主体必须提供的生产配置或内容：

| 项目 | 要求 |
| --- | --- |
| 域名与 HTTPS | 配置 `APP_ORIGIN=https://...`，`COOKIE_SECURE=true` |
| 管理员 | 配置高熵 `ADMIN_EMAIL` 与 `ADMIN_PASSWORD` |
| SMTP | 启用邮件验证与密码重置 |
| AI | 配置 `AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL` 和额度 |
| 授权内容 | 通过管理员后台导入已授权、已核验的知乎内容 |
| 专业审核 | 医学与专业内容完成真实审稿并替换教学示意 |
| 法律主体 | 在隐私与条款页补充运营公司、联系方式和投诉渠道 |

## 验证命令

```powershell
npm test
npm start
```

服务启动后检查：

- `/healthz`
- `/account.html`
- `/admin.html`
- `/api/catalog`

离线状态下不能保证 AI 上游和 Three.js CDN 可用；生产环境应监控这些依赖，或把 Three.js 资源改为自托管。
