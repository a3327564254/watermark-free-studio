#!/usr/bin/env bash
# 一键部署：装 Docker → 拉代码 → 构建 → 起容器
# 用法（在云主机上以 root 运行）：bash deploy.sh
set -euo pipefail

REPO="https://github.com/a3327564254/watermark-free-studio.git"
DIR="/opt/watermark-free-studio"
PORT="${PORT:-80}"

echo "==> 1/5 检查 Docker"
if ! command -v docker >/dev/null 2>&1; then
  echo "    没装，开始安装"
  curl -fsSL https://get.docker.com | sh
else
  echo "    已装：$(docker --version)"
fi

echo "==> 2/5 拉代码"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  mkdir -p "$(dirname "$DIR")"
  git clone --depth 1 "$REPO" "$DIR"
fi

echo "==> 3/5 构建镜像（首次 3-8 分钟）"
docker build -t wf-studio "$DIR"

echo "==> 4/5 起容器（映射 $PORT -> 3000）"
docker rm -f wf-studio >/dev/null 2>&1 || true
docker run -d \
  --name wf-studio \
  --restart unless-stopped \
  -p "$PORT:3000" \
  wf-studio

echo "==> 5/5 自检"
sleep 3
if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/"; then
  IP=$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo "你的公网IP")
  echo
  echo "  部署完成 → http://$IP${PORT:+:$PORT}"
  echo "  注意：云厂商安全组要放行 TCP $PORT"
else
  echo "  容器起来了但访问不通，看日志：docker logs wf-studio"
fi
