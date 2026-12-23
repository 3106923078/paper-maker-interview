# DeepSeek 聊天页面 —— 计划文档

> 版本：v1.0　|　创建日期：2026-12-23　|　配套文档：[PRD-spec.md](./PRD-spec.md)

## 1. 总体策略

- 采用 **vibe coding**：AI Agent 按本文档的任务拆分逐分支实施，人工按验收标准验收。
- 严格执行 GitFlow（见第 3 节），Agent 通过仓库根目录 `AGENTS.md` 接受分支纪律约束。
- 前后端分离、容器化交付；对话引擎默认内置模拟实现，保证无密钥、无外网也能完整演示全部功能。

## 2. 里程碑与任务拆分

| 里程碑 | 任务 | feature 分支 | 产出 |
| --- | --- | --- | --- |
| M0 规格与计划 | T0.1 规格设计文件；T0.2 计划文档；T0.3 Agent GitFlow 规则 | `feature/docs` | `docs/PRD-spec.md`、`docs/plan.md`、`AGENTS.md` |
| M1 后端基座 | T1.1 FastAPI 工程骨架 / 配置 / MySQL 连接 / 建表；T1.2 用户模型与 bcrypt+JWT 鉴权；T1.3 注册/登录/me 接口 | `feature/backend-foundation` | `backend/app/*` |
| M2 后端对话 | T2.1 会话 CRUD + 历史消息接口（含归属校验）；T2.2 模拟对话引擎（搜索/思考/Markdown 三阶段）+ 真实 DeepSeek 适配；T2.3 SSE 流式路由（中断检测、消息落库、自动标题） | `feature/backend-chat` | `routers/sessions.py`、`routers/chat.py`、`engine.py` |
| M3 前端基座 | T3.1 Vite+React+TS 工程初始化（Antd/axios/代理）；T3.2 登录注册页与鉴权 Context；T3.3 路由守卫 | `feature/frontend-foundation` | `frontend/`（脚手架部分） |
| M4 前端对话 | T4.1 侧边栏（会话列表/新建/重命名/删除）；T4.2 消息列表 + Markdown/代码/公式流式渲染；T4.3 输入区（模型切换、深度思考、联网搜索、停止生成）；T4.4 SSE 客户端与状态串联 | `feature/frontend-chat` | `components/*`、`api/*` |
| M5 容器化 | T5.1 后端 Dockerfile；T5.2 前端多阶段 Dockerfile + nginx 反代；T5.3 docker-compose 编排 MySQL/后端/前端；T5.4 环境变量样例与部署说明 | `feature/devops` | `Dockerfile`×2、`docker-compose.yml`、`.env.example`、部署文档 |
| M6 集成验收 | T6.1 三容器构建联调；T6.2 按 PRD 第 8 节逐项验收 | 在 `dev` 上执行（仅合并/验收，不产生新提交） | 验收记录 |
| M7 交付 | T7.1 推送 `dev` 到远程；T7.2 发起 `dev → main` 的 PR；T7.3 远程 main 分支保护（禁直推/禁删除/PR 必需） | — | 远程 PR + 保护规则 |

## 3. GitFlow 纪律（Agent 必须严格遵守）

```
main      ──●─────────────────────────────●────────  受保护基线，只接受 PR
            \                           ╱
 dev         ●───●───────●───────●──────●─────────  集成分支，只接收 feature 合并
                  ╲     ╱ ╲     ╱ ╲      ╱
 feature/xxx       ●●●●     ●●●●      ●●●           每个任务一个分支
```

1. 分支角色：`main`（主分支/发布基线）、`dev`（开发集成分支）、`feature/*`（任务分支）。
2. **禁止** 在 `main` 上修改、提交、推送；**禁止** 删除远程 `main`。
3. 所有任务开发必须从最新 `dev` 切出 `feature/<任务名>`，在其上提交；开发完成后在本地以 `--no-ff` 合并回 `dev`。
4. `dev` 只接收合并提交，不直接写业务代码。
5. 每个 feature 分支只做该任务范围内的改动，提交信息使用 Conventional Commits（`feat:` / `docs:` / `chore:` …）。
6. 全部任务完成后，推送 `dev` 到远程，通过 PR 合并到 `main`；远程仓库开启 main 保护：禁止直接推送、禁止删除、PR + 评审后方可合并。

### 3.1 标准操作命令（Agent 操作手册）

```bash
# 任务开始
git checkout dev && git checkout -b feature/<name>
# ……开发并提交（只 add 本任务相关路径）……
git add frontend/ backend/ docs/   # 显式路径，禁止 git add -A
git commit -m "feat(scope): ..."
# 任务完成，合回 dev
git checkout dev
git merge --no-ff feature/<name> -m "merge: feature/<name> into dev"
```

## 4. 环境与配置

| 变量 | 用途 | 默认值（compose 内） |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` / `MYSQL_DATABASE` | MySQL 初始化 | `root` / `deepseek_chat` |
| `DATABASE_URL` | 后端 SQLAlchemy 连接串 | `mysql+pymysql://root:root@mysql:3306/deepseek_chat?charset=utf8mb4` |
| `JWT_SECRET` | JWT 签名密钥 | 演示默认值，生产必须覆盖 |
| `DEEPSEEK_API_KEY` | 可选；配置后走真实 DeepSeek API | 空（使用内置模拟引擎） |
| `VITE_API_BASE` | 前端 API 基址（生产由 nginx 反代，默认 `/api`） | `/api` |

## 5. 本地开发方式

- 后端：`cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000`（需可访问 MySQL，可用 compose 单独起 mysql）。
- 前端：`cd frontend && npm install && npm run dev`（Vite 5173，已配置 `/api` 代理到 8000）。
- 一体化：根目录 `docker compose up -d --build`，访问 http://localhost。

## 6. 风险与对策

| 风险 | 对策 |
| --- | --- |
| 无 DeepSeek 密钥无法演示流式/思考/联网 | 内置模拟引擎，事件协议与真实 API 完全一致，配置密钥即切换 |
| Windows 环境下 Docker 构建慢 | 前端用 node:20-alpine 多阶段构建，后端用 slim 镜像；requirements 分层缓存 |
| SSE 被缓冲 | nginx 关闭 `proxy_buffering`；响应设置 `X-Accel-Buffering: no` |
| Agent 误提交到主分支 | 写入 `AGENTS.md` 强制规则；按特性路径显式 `git add`；最终远程开启分支保护兜底 |
