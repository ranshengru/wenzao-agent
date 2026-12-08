# 部署与运行指南（纹造智作 v1.0.0-demo）

## 1. 环境要求

- **Python**：3.12+（推荐 `uv` 或标准 `venv`）
- **Node.js**：20+ / 22+（用于确定性 2D 几何布尔内核 `geometry/worker.mjs`）
- **模型接口**：任意兼容 OpenAI Chat Completions 协议的模型端点（在 `.env` 中配置）

## 2. 本地一键启动

```bash
# 1. 创建 Python 虚拟环境并安装依赖
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-agent.txt fastmcp

# 2. 安装几何内核依赖（纯 JS，无需编译原生模块）
npm ci --ignore-scripts

# 3. 复制环境变量模板并填写模型凭证（切勿提交 .env）
cp .env.example .env
# 编辑 .env 设置 WENZAO_MODE=openjiuwen, WENZAO_BASE_URL, WENZAO_API_KEY, WENZAO_MODEL

# 4. 启动服务（默认监听 http://127.0.0.1:8765）
python -m wenzao
```

验证服务健康状态：
```bash
curl http://127.0.0.1:8765/api/health
```

## 3. Docker 容器化冷启动

```bash
# 确保当前目录已有 .env（或在 docker-compose.yml 环境中注入）
docker compose up --build -d

# 查看健康状态与日志
docker compose ps
curl http://127.0.0.1:8765/api/health
```

## 4. 公网反向代理配置要点（以 Nginx `/agent/` 为例）

1. 在 `.env` 中设置：
   ```env
   WENZAO_MODE=openjiuwen
   WENZAO_ALLOWED_HOSTS=project.zhangtim.cn
   WENZAO_AGENT_RPM_PER_IP=10
   WENZAO_AGENT_DAILY_CAP=200
   ```
2. 限流与日配额策略：
   - 单 IP 默认每分钟最多 10 次真实 Agent 调用，全局默认每日 200 次；
   - 超限时返回 `HTTP 429` 与明确提示，**不会静默降级为本地规则模式**；用户可手动切换至「本地规则基线」继续体验。
3. Nginx 反代需透传 `Host`、`X-Forwarded-For` 与 `X-Forwarded-Proto`，并设置 `proxy_read_timeout 180s;` 以适配多轮 ReAct 工具调用。

## 5. 独立启动 MCP 服务（`paper-craft-dfm-mcp`）

```bash
python -m mcp_server.paper_craft_dfm_mcp
```

重新打包 Agentic Hub 上传包（输出至 `evidence/ecosystem/paper-craft-dfm-mcp-1.0.0.zip`）：
```bash
python tools/package_mcp_asset.py
```

## 6. 运行自动化测试与 24 题留出评测

```bash
# 几何引擎测试（Node）+ 后端/护栏/MCP 测试（Python）
npm test
pytest -q

# 运行冻结的 24 题三路公平评测（自动校验 SHA-256 封存指纹）
python tools/run_eval_24.py --groups rules,oneshot,multiturn
```
