# 部署与运行说明（纹造智作 · Wenzao Agent）

> **在线体验地址（公网已部署，支持多人并发隔离体验）**：https://project.zhangtim.cn/workshop/  
> **个人开源仓库**：https://github.com/ranshengru/wenzao-agent

---

## 1. 环境依赖与版本要求

- **操作系统**：macOS / Linux / Windows（WSL2 或 Docker）
- **Python**：`3.12+`（核心依赖：`openjiuwen==0.1.21`、`fastapi`、`uvicorn`、`pydantic`、`fastmcp`）
- **Node.js**：`20+` 或 `22+`（纯 JS 几何布尔内核 `polygon-clipping`，无需编译原生二进制）
- **模型接口**：任意兼容 OpenAI Chat Completions 协议且支持工具调用的接口（默认适配 AMD Radeon 免费 `Qwen4-35B-A3B`，可选配 `mimo-v2.6-flash` 做视觉复核；**无 API Key 时自动支持本地规则基线与零模型示例体验**）

---

## 2. 快速启动方式（三选一）

### 方式 A：一键脚本启动（推荐，macOS / Linux）
```bash
git clone https://github.com/ranshengru/wenzao-agent.git
cd wenzao-agent
cp .env.example .env   # 按需填写 WENZAO_BASE_URL / WENZAO_API_KEY / WENZAO_MODEL
./start.sh
```
脚本会自动检查 Python/Node、创建 `.venv`、安装依赖并启动服务（默认监听 `http://127.0.0.1:8767`）。若未配置 `.env`，将自动以规则模式启动以便快速验证。

### 方式 B：手动本地启动
```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-agent.txt fastmcp
npm ci --ignore-scripts --omit=dev
cp .env.example .env
python -m wenzao
```

### 方式 C：Docker 容器一键冷启动
```bash
cp .env.example .env
docker compose up --build -d
docker compose ps
curl http://127.0.0.1:8765/api/health
```

---

## 3. 核心环境变量说明（`.env`）

| 变量名 | 说明 | 示例 / 默认值 |
| --- | --- | --- |
| `WENZAO_MODE` | 运行模式：`openjiuwen`（完整 Agent）/ `rules`（规则基线）/ `auto` | `openjiuwen` |
| `WENZAO_HOST` / `WENZAO_PORT` | 服务监听地址与端口 | `127.0.0.1` / `8767` |
| `WENZAO_BASE_URL` | OpenAI 兼容模型接口地址 | `https://developer.amd.com.cn/radeon/v1` |
| `WENZAO_MODEL` | 主推理/生成模型名称 | `Qwen4-35B-A3B` |
| `WENZAO_API_KEY` | 模型 API 密钥（**严禁提交到仓库**） | `your_api_key_here` |
| `WENZAO_TIMEOUT` | 单次模型调用超时（秒，适配长思考模型） | `180` |
| `WENZAO_VISION_*` | 可选视觉复核模型配置（`BASE_URL`/`MODEL`/`API_KEY`） | 留空自动跳过 |
| `WENZAO_AGENT_RPM_PER_IP` | 单 IP 每分钟最大 Agent 调用次数 | `10` |
| `WENZAO_AGENT_DAILY_CAP` | 全局每日最大 Agent 调用次数 | `200` |

---

## 4. 公网部署与 ≥30 分钟持续稳定运行说明

线上体验环境（`https://project.zhangtim.cn/workshop/`）采用 `systemd` 守护 `wenzao-agent.service` + Nginx HTTPS 反向代理 `/workshop/api/` → `127.0.0.1:8767/api/`：
1. **超时与断线保护**：Nginx `/workshop/api/` 节点配置 `proxy_read_timeout 240s; proxy_send_timeout 240s;`；前端内置 `/api/vector/progress/{progress_id}` 断线自动恢复，长思考过程不丢稿。
2. **多评委并发隔离**：每位访问者通过浏览器本地生成的 `X-Wenzao-Client` 隔离个人作品与版本历史，互不覆盖。
3. **限流与防误降级**：达到单 IP 或全局日配额时返回 HTTP 429 并提示，**绝不静默伪造本地规则冒充大模型 Agent**；同时提供零模型秒开的「试试：江南月夜」预设示例，方便评委快速体验完整 3D / 2D 微调与打印链路。

---

## 5. 生态资产独立运行与验证命令

### 5.1 独立启动 `paper-craft-dfm-mcp`（stdio-mcp）
```bash
python -m mcp_server.paper_craft_dfm_mcp
```

### 5.2 运行 `craft-dfm-guard` 导出门控脚本
```bash
echo '{"snapshot_sha256":"abc123","analysis":{"a4_fit":true,"island_count":0,"min_crease_clearance_mm":5.0,"full_ready":true}}' \
  | python3 ecosystem_assets/craft-dfm-guard/scripts/verify_dfm_gate.py --expected-sha abc123
```

### 5.3 运行全套自动化测试与 24 题留出评测
```bash
npm test
pytest -q
python tools/run_eval_24.py --groups rules,oneshot,multiturn
```
