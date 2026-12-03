#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
if [[ ! -x .venv/bin/python || ! -d node_modules ]]; then
  print '请先按 README.md 安装本地依赖。'
  read '?按回车关闭…'
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  for candidate in "$HOME"/.nvm/versions/node/*/bin/node(N) "$HOME"/.local/bin/node(N) /opt/homebrew/bin/node(N) /usr/local/bin/node(N); do
    if [[ -x "$candidate" ]]; then
      export WENZAO_NODE="$candidate"
      break
    fi
  done
fi
print '纹造智作 · 根据本地配置启动'
print '打开 http://127.0.0.1:8767/；按 Ctrl+C 停止。'
exec .venv/bin/python -m wenzao
