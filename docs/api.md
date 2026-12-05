# 服务端接口

所有写请求必须同源，并携带 `X-Knowledge-Echo: 1`。浏览器客户端会自动添加。API 错误统一返回：

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "可读错误",
    "requestId": "uuid"
  }
}
```

## 公开接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/healthz` | 健康检查 |
| `GET` | `/api/config` | AI、鉴权与验证开关 |
| `GET` | `/api/catalog` | 已发布案例与模板 |
| `GET` | `/api/auth/session` | 当前会话 |
| `POST` | `/api/auth/register` | 创建账户 |
| `POST` | `/api/auth/login` | 登录 |
| `POST` | `/api/auth/logout` | 退出 |
| `POST` | `/api/auth/verify-email` | 验证邮箱 |
| `POST` | `/api/auth/resend-verification` | 重发验证邮件 |
| `POST` | `/api/auth/request-password-reset` | 请求密码重置 |
| `POST` | `/api/auth/reset-password` | 使用令牌重置密码 |

## 登录用户

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/me/state` | 收藏与探索状态 |
| `PUT` | `/api/me/state` | 覆盖同步状态 |
| `GET` | `/api/me/export` | 导出个人数据 |
| `PUT` | `/api/me/password` | 修改密码 |
| `DELETE` | `/api/account` | 删除账户 |
| `POST` | `/api/ai/explore` | 带来源的 AI 追问 |

同步状态写入必须携带当前会话的用户 ID：

```json
{
  "accountId": "当前会话用户 ID",
  "savedIds": ["sleep"],
  "exploration": {}
}
```

`accountId` 与会话不一致时返回 `409 ACCOUNT_MISMATCH`，防止延迟写入跨账户污染。

AI 请求：

```json
{
  "caseId": "sleep",
  "nodeId": "pressure",
  "question": "午睡如何影响睡眠压力？",
  "accountId": "当前会话用户 ID"
}
```

服务端从当前账户持久化的探索记录重建公共节点和 `personal-` 个人节点、关系及追问历史。返回的 `patch` 已通过类型、节点、长度和来源白名单校验；未知 `sourceRef` 会被过滤。相同概念的新增节点会转为定位既有节点。

## 管理员

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/admin/cases` | 全部案例与草稿 |
| `PUT` | `/api/admin/cases/:id` | 保存草稿或发布 |
| `PATCH` | `/api/admin/cases/:id/publish` | 发布或撤回 |
| `GET` | `/api/admin/ai-runs` | 最近 AI 运行 |
| `GET` | `/api/admin/metrics` | 基础运营指标 |

案例保存同时执行 Draft 2020-12 Schema、节点引用、来源引用、模板和 3D 展示组件校验。已发布回答还必须使用与问题 ID、回答 ID 一致的 HTTPS 知乎链接。
