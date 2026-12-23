# DeepSeek 聊天页面 —— 规格设计文件

> 版本：v1.0　|　状态：已评审　|　最后更新：2026-12-23

## 1. 项目概述

使用 vibe coding 方式开发一套 **DeepSeek 风格的智能对话 Web 应用**，复刻 DeepSeek 官网的核心对话体验：用户注册登录后，可与大模型进行流式对话，管理多个会话，开启"深度思考"与"联网搜索"，并在 **V4 Flash / V4 Pro** 两个模型之间手动切换。

### 1.1 技术栈

| 层 | 技术选型 |
| --- | --- |
| 前端 | React 18 + TypeScript + Vite + Ant Design 5 + Axios + react-markdown |
| 后端 | Python 3.12 + FastAPI + SQLAlchemy 2 + PyMySQL + Uvicorn |
| 数据库 | MySQL 8.0（utf8mb4） |
| 流式协议 | SSE（Server-Sent Events，`text/event-stream`） |
| 鉴权 | JWT Bearer Token（HS256），密码 bcrypt 加盐哈希 |
| 部署 | Docker + Docker Compose（前端 Nginx / 后端 Uvicorn / MySQL 三容器） |

### 1.2 代码结构

```
.
├── frontend/                # React 工程（Vite）
│   ├── src/
│   │   ├── api/             # axios 封装与 SSE 客户端
│   │   ├── components/      # 聊天 UI 组件
│   │   ├── context/         # 登录态 Context
│   │   ├── types/           # TS 类型
│   │   ├── App.tsx
│   │   └── styles.css
│   ├── Dockerfile           # 多阶段构建：node 构建 → nginx 托管
│   └── nginx.conf           # SPA 回退 + /api 反向代理
├── backend/                 # FastAPI 工程
│   ├── app/
│   │   ├── main.py          # 应用入口、CORS、建表
│   │   ├── config.py        # 环境变量配置
│   │   ├── database.py      # SQLAlchemy 引擎/会话
│   │   ├── models.py        # ORM 模型
│   │   ├── schemas.py       # Pydantic 模型
│   │   ├── security.py      # bcrypt + JWT
│   │   ├── deps.py          # 登录态依赖注入
│   │   ├── engine.py        # 对话引擎（模拟 / 真实 DeepSeek）
│   │   └── routers/         # auth / sessions / chat 路由
│   └── Dockerfile
├── docker-compose.yml       # 三容器编排
└── docs/                    # 规格与计划文档
```

## 2. 功能需求

| 编号 | 功能 | 说明 |
| --- | --- | --- |
| F1 | 用户注册 / 登录 / 退出 | 用户名 + 密码；注册成功自动登录；路由级访问控制 |
| F2 | SSE 流式对话输出 | 基于 `fetch + ReadableStream` 解析 SSE，逐字输出，可中途"停止生成" |
| F3 | 会话管理 | 会话列表（按更新时间倒序）、新建会话、删除会话（连带消息）、会话重命名（内联编辑）、历史消息加载 |
| F4 | 深度思考 | 开关开启后，模型先输出 `reasoning_content` 思考过程，前端折叠面板实时展示，完成后自动折叠 |
| F5 | 联网搜索 | 开关开启后，先返回搜索来源卡片，回答中以引用形式结合资料 |
| F6 | Markdown 流式渲染 | GFM（表格/任务列表/删除线）、代码块高亮 + 一键复制、数学公式（KaTeX）、流式光标 |
| F7 | 模型切换 | 手动切换 **DeepSeek V4 Flash**（快速）与 **DeepSeek V4 Pro**（深度推理）；Pro 强制开启深度思考 |
| F8 | 自动会话标题 | 首轮对话自动以问题前 24 字作为会话标题 |

### 2.1 非功能需求

- 密码不明文存储（bcrypt）；JWT 有效期 30 天；所有业务接口校验登录态与**资源归属**（不能操作他人会话）。
- 前端容器仅托管静态资源并反代 `/api`，不存在跨域问题；开发环境通过 Vite proxy 转发。
- 中断生成时已产出的部分回答仍会落库并标记"已停止生成"。

## 3. 对话引擎策略

- 未配置 `DEEPSEEK_API_KEY` 时（默认演示模式）：后端内置**模拟引擎**，完整模拟"联网搜索 → 深度思考 → Markdown 回答"三个阶段的 SSE 时序，并根据问题主题（编程 / 数学 / 写作 / 问候）产出包含代码块、表格、公式的差异化 Markdown，保证全部功能开箱可演示。
- 配置 `DEEPSEEK_API_KEY` 后：自动切换为 `https://api.deepseek.com/chat/completions` 真实 OpenAI 兼容接口：
  - Flash → `deepseek-flash`，通过 `thinking: {type: enabled|disabled}` 控制深度思考；
  - Pro → `deepseek-reasoner`（始终返回 `reasoning_content`）；
  - 后端透传上游 SSE chunk 并转换为统一事件协议。

## 4. 数据库设计（MySQL 8, utf8mb4）

```sql
-- 用户表
users(
  id            BIGINT PK AUTO_INCREMENT,
  username      VARCHAR(20)  NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,          -- bcrypt
  created_at    DATETIME     NOT NULL
);

-- 会话表
sessions(
  id         BIGINT PK AUTO_INCREMENT,
  user_id    BIGINT NOT NULL -> users.id,
  title      VARCHAR(50) NOT NULL DEFAULT '新会话',
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_user_updated (user_id, updated_at)
);

-- 消息表
messages(
  id             BIGINT PK AUTO_INCREMENT,
  session_id     BIGINT NOT NULL -> sessions.id (ON DELETE CASCADE),
  role           ENUM('user','assistant') NOT NULL,
  content        MEDIUMTEXT NULL,
  reasoning      MEDIUMTEXT NULL,              -- 深度思考内容
  search_results JSON NULL,                    -- 联网搜索来源
  model          VARCHAR(40) NULL,
  interrupted    TINYINT(1) NOT NULL DEFAULT 0,
  error          TINYINT(1) NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL,
  INDEX idx_session (session_id, id)
);
```

## 5. HTTP API 设计

统一响应信封：`{ "code": 200, "message": "ok", "data": ... }`，失败时 HTTP 状态码与 `code` 一致。鉴权头：`Authorization: Bearer <token>`。

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 否 | 入参 `{username, password}`，成功返回 `{token, user}` |
| POST | `/api/auth/login` | 否 | 同上 |
| GET | `/api/auth/me` | 是 | 当前用户信息 |
| GET | `/api/sessions` | 是 | 会话列表（updatedAt 倒序） |
| POST | `/api/sessions` | 是 | 新建会话 `{title?}` |
| PATCH | `/api/sessions/{id}` | 是 | 重命名 `{title}` |
| DELETE | `/api/sessions/{id}` | 是 | 删除会话及其全部消息 |
| GET | `/api/sessions/{id}/messages` | 是 | 会话历史消息 |
| POST | `/api/chat/stream` | 是 | SSE 流式对话 |

### 5.1 SSE 协议（`/api/chat/stream`）

请求体：

```json
{
  "sessionId": 12,            // 可空，空则新建会话
  "content": "你好",
  "model": "deepseek-v4-flash", // deepseek-v4-flash | deepseek-v4-pro
  "thinking": true,
  "search": false
}
```

响应：`Content-Type: text/event-stream`，每一帧 `data: {json}\n\n`：

| 事件 | 载荷 | 时机 |
| --- | --- | --- |
| `meta` | `{sessionId, title?}` | 首帧（新建会话 / 自动改标题时下发） |
| `search` | `{results: [{title,url,snippet,site}]}` | 联网搜索阶段 |
| `reasoning` | `{delta}` | 深度思考增量 |
| `message` | `{delta}` | 正式回答增量 |
| `done` | — | 正常结束 |
| `error` | `{message}` | 生成异常 |

客户端断开连接时后端检测 `request.is_disconnected()` 并中止生成，已输出内容照常落库（`interrupted=1`）。

## 6. 前端关键设计

- **SSE 客户端**：EventSource 不支持 POST/Header，采用 `fetch` 发起 POST（带 Bearer），以 `ReadableStream` 读取并按 `\n\n` 切分 SSE 帧；`AbortController` 实现停止生成。
- **流式 Markdown**：`react-markdown` + `remark-gfm`（表格/任务列表）+ `remark-math`/`rehype-katex`（公式）+ `rehype-highlight`（代码高亮），内容每帧增量重渲染，末尾闪烁光标；代码块带语言条与复制按钮。
- **模型切换**：输入框工具栏下拉选择；切到 Pro 时"深度思考"按钮置灰且常亮（Pro 内置深度推理）。
- **状态管理**：登录态用 React Context；聊天状态集中在 `App.tsx`（会话列表、当前消息、流式状态、开关状态）。

## 7. 部署设计

- `backend/Dockerfile`：`python:3.12-slim`，pip 安装依赖，uvicorn 监听 8000，依赖 MySQL 健康检查通过后启动。
- `frontend/Dockerfile`：多阶段构建 —— `node:20-alpine` 执行 `vite build`，产物拷入 `nginx:alpine`，由 nginx 提供 SPA 服务并把 `/api` 反代到 `backend:8000`。
- `docker-compose.yml`：服务 `mysql`（8.0，持久化 volume，healthcheck）、`backend`（8000）、`frontend`（80→宿主 80）；数据库地址、JWT 密钥、API Key 等通过环境变量注入。

## 8. 验收标准

1. 未登录访问自动跳登录页；可注册新账号，重复注册被拒；退出后需重新登录。
2. 登录后可新建会话、看到会话列表；发送问题后逐字流式出现回答；会话自动获得标题。
3. 可对会话重命名（回车保存 / Esc 取消）、删除（二次确认）；刷新页面后会话与历史消息仍在。
4. 开启深度思考：先实时展示思考过程再出正文，结束后面板自动折叠；Pro 模型下强制开启。
5. 开启联网搜索：先出现 4 张来源卡片再回答。
6. 回答中的表格、任务列表、代码块（高亮+复制）、数学公式正确渲染。
7. Flash / Pro 可随时切换；生成过程中可点停止，停止后保留部分输出并打标。
8. `docker compose up -d --build` 一条命令完成三容器部署，浏览器访问宿主 80 端口可用全部功能。
