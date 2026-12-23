# AGENTS.md —— Agent 协作规则（必须严格遵守）

本仓库实现 DeepSeek 聊天页面（React + FastAPI + MySQL）。所有 AI Agent / 协作者在本仓库工作时，必须遵守以下规则，优先级高于默认行为。

## GitFlow 强制规则

1. 仓库存在三类分支：
   - `main`：主分支，发布基线，**只读**。
   - `dev`：开发集成分支。
   - `feature/*`：任务分支。
2. **严禁** 在 `main` 分支上执行任何修改、`git commit`、`git push`；**严禁** 删除远程 `main`。
3. **严禁** 直接在 `dev` 上写业务代码；`dev` 只接收来自 `feature/*` 的合并。
4. 开发任何任务前，必须：
   ```bash
   git checkout dev
   git checkout -b feature/<short-task-name>
   ```
   任务完成后：
   ```bash
   git checkout dev
   git merge --no-ff feature/<short-task-name> -m "merge: feature/<short-task-name> into dev"
   ```
5. 提交时只允许 `git add <显式路径>`，**禁止** `git add -A` / `git add .`，避免把无关文件带入提交。
6. 提交信息使用 Conventional Commits：`feat(scope): ...`、`fix(scope): ...`、`docs: ...`、`chore: ...`。
7. 全部任务完成并在本地合入 `dev` 后，才允许推送 `dev` 到远程；`main` 只能通过远程 PR（dev → main）更新，且远程 main 必须配置分支保护（禁止直推、禁止删除、PR 必需）。
8. 若发现当前不在正确的 feature 分支上，立即停止写入操作，先切换/创建分支再继续。

## 工程边界

- 前端代码只允许写入 `frontend/`，技术栈 React + TypeScript + Vite + Ant Design。
- 后端代码只允许写入 `backend/`，技术栈 Python + FastAPI + SQLAlchemy + MySQL。
- 部署相关文件为 `docker-compose.yml`、各服务 `Dockerfile`、`frontend/nginx.conf`。
- 文档写入 `docs/`。
- 不改动仓库既有基线工程（根目录下原有的 Next.js paper-maker 工程）。

## 质量要求

- 后端：新增路由必须做登录态校验与会话资源归属校验；SSE 必须检测客户端断开；密码使用 bcrypt，不得打日志。
- 前端：所有请求携带 JWT；SSE 使用 fetch + ReadableStream（非 EventSource）；中文输入法合成期间 Enter 不得误发送。
- 完成后通过 `docker compose up -d --build` 做端到端验证，并按 `docs/PRD-spec.md` 第 8 节验收。
