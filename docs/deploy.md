# DeepSeek 聊天页面 —— 容器化部署说明

> 配套文档：[PRD-spec.md](./PRD-spec.md)、[plan.md](./plan.md)

## 1. 架构总览

```
浏览器 ──▶ frontend (Nginx :80)
              │  /            静态资源（React SPA，history 路由回退 index.html）
              │  /api/*       反向代理（关闭缓冲，支持 SSE 长连接）
              ▼
           backend (Uvicorn :8000, FastAPI)
              │  SQLAlchemy + PyMySQL
              ▼
           mysql (MySQL 8.0, utf8mb4, volume 持久化)
```

- 前端容器不直接访问数据库；API 同源经 Nginx 反代，生产环境无跨域问题。
- 后端容器以非 root 用户运行，`/api/health` 供容器健康检查。
- 启动顺序由 `depends_on + condition: service_healthy` 保证：MySQL → 后端 → 前端。

## 2. 一键部署

前置条件：已安装 Docker 与 Docker Compose v2。

```bash
# 可选：自定义端口与密钥（不创建 .env 时使用默认值）
cp .env.example .env

docker compose up -d --build
```

启动完成后访问：

| 地址 | 说明 |
| --- | --- |
| http://localhost | 前端聊天页面 |
| http://localhost:8000/docs | 后端 Swagger 文档（可选调试） |
| http://localhost:8000/api/health | 后端健康检查 |

查看状态与日志：

```bash
docker compose ps
docker compose logs -f backend
```

停止 / 清理：

```bash
docker compose down          # 停止并移除容器，保留数据卷
docker compose down -v       # 同时删除 MySQL 数据卷（清空所有数据）
```

## 3. 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `MYSQL_ROOT_PASSWORD` | `root` | MySQL root 密码 |
| `MYSQL_DATABASE` | `deepseek_chat` | 自动创建的数据库名 |
| `MYSQL_PORT` | `3307` | MySQL 映射到宿主机的端口（默认避开宿主机常见的 3306） |
| `BACKEND_PORT` | `8000` | 后端映射端口 |
| `FRONTEND_PORT` | `80` | 前端映射端口（若 80 被占用可改为 8080） |
| `JWT_SECRET` | `dev-secret-please-change-me` | JWT 签名密钥，生产必须覆盖 |
| `CORS_ORIGINS` | `http://localhost,http://127.0.0.1` | 允许跨域的来源（逗号分隔） |
| `DEEPSEEK_API_KEY` | 空 | 配置后走真实 DeepSeek API；留空使用内置模拟引擎 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | DeepSeek API 基址 |

## 4. 镜像说明

### backend/Dockerfile

- 基础镜像 `python:3.12-slim`；先复制 `requirements.txt` 安装依赖以复用构建缓存。
- 使用非 root 用户 `app` 运行 Uvicorn（`--proxy-headers` 以识别 Nginx 转发头）。
- `HEALTHCHECK` 通过 Python 标准库请求 `/api/health`，供 compose 判断就绪。

### frontend/Dockerfile

- 多阶段构建：`node:20-alpine` 中 `npm ci && npm run build` 产出 `dist/`；产物拷入 `nginx:1.27-alpine`。
- 构建参数 `VITE_API_BASE` 默认 `/api`（同源反代）。
- `nginx.conf`：SPA 回退、`/api` 反代、SSE 关闭 `proxy_buffering` 并延长读写超时、静态资源缓存。

## 5. 本地开发（非容器）

```bash
# 1) 只启动 MySQL
docker compose up -d mysql

# 2) 后端：compose 的 MySQL 映射在宿主机 3307（可用 MYSQL_PORT 覆盖），
#    在 backend/.env 中写入对应 DATABASE_URL（或本机已有 3306 的 MySQL 并建库 deepseek_chat）
cd backend
python -m venv .venv && .venv/Scripts/pip install -r requirements.txt   # Windows
source .venv/bin/activate && pip install -r requirements.txt            # macOS / Linux
# backend/.env:
# DATABASE_URL=mysql+pymysql://root:root@127.0.0.1:3307/deepseek_chat?charset=utf8mb4
uvicorn app.main:app --reload --port 8000

# 3) 前端（Vite 5173，已代理 /api 到 127.0.0.1:8000）
cd frontend
npm install
npm run dev
```

## 6. 常见问题

| 现象 | 排查 |
| --- | --- |
| 80 端口被占用 | 在 `.env` 设置 `FRONTEND_PORT=8080` 后重新 `docker compose up -d` |
| 前端能开但接口 502 | 等待后端健康检查通过：`docker compose ps`、`docker compose logs backend` |
| 回答不是逐字出现（被缓冲） | 确认 `nginx.conf` 的 `/api/` 已关闭 `proxy_buffering` 且后端返回 `X-Accel-Buffering: no` |
| 修改代码未生效 | 重新构建：`docker compose up -d --build` |
| 需要清空数据重新开始 | `docker compose down -v && docker compose up -d --build` |
