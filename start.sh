#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

PYTHON_BIN="${PYTHON_BIN:-python3}"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  echo "[ERROR] 未找到 python3（需要 Python 3.12+）。" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] 未找到 node（需要 Node.js 20+）。" >&2
  exit 1
fi

if [ ! -x ".venv/bin/python" ]; then
  echo "[1/3] 创建 Python 虚拟环境 .venv ..."
  "$PYTHON_BIN" -m venv .venv
  .venv/bin/pip install --upgrade pip >/dev/null
  .venv/bin/pip install -r requirements-agent.txt fastmcp
fi

if [ ! -d "node_modules" ]; then
  echo "[2/3] 安装 Node 几何依赖 ..."
  npm ci --ignore-scripts --omit=dev
fi

if [ ! -f ".env" ]; then
  echo "[提示] 未检测到 .env，已按规则基线模式（WENZAO_MODE=rules）启动；配置模型密钥请复制 .env.example 为 .env。"
  export WENZAO_MODE="${WENZAO_MODE:-rules}"
fi

PORT="${WENZAO_PORT:-8767}"
echo "[3/3] 启动纹造智作服务：http://127.0.0.1:${PORT}/ （按 Ctrl+C 停止）"
exec .venv/bin/python -m wenzao
