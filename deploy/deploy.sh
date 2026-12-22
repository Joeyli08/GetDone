#!/usr/bin/env bash
# Deploys GetDone to a server of your own over ssh, built with build.sh unless just built for this
# commit (by a release): the image is loaded there and started with docker compose in GETDONE_DIR, next
# to `data/`, listening on 127.0.0.1:GETDONE_PORT for the reverse proxy in front. Nothing is compiled on
# the server. See docs/deploy.md#用部署脚本.
#
#   GETDONE_HOST=myserver GETDONE_DIR=/srv/getdone GETDONE_PORT=8080 deploy/deploy.sh
#
# The port is always given, so that a deploy never moves a running server off the one its reverse
# proxy expects.
set -euo pipefail

for key in GETDONE_HOST GETDONE_DIR GETDONE_PORT; do
  if [[ -z ${!key:-} ]]; then
    echo "缺少环境变量 $key" >&2
    exit 1
  fi
done
HOST=$GETDONE_HOST
DIR=$GETDONE_DIR
PORT=$GETDONE_PORT
# Both go into commands run by the server's shell.
if [[ ! $DIR =~ ^/[A-Za-z0-9/._-]+$ ]]; then
  echo "GETDONE_DIR 要是绝对路径，只含字母、数字和 /._-" >&2
  exit 1
fi
if [[ ! $PORT =~ ^[0-9]+$ ]]; then
  echo "GETDONE_PORT 要是端口号" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
# Right after a release of this commit, what it built; build.sh stops at uncommitted changes.
if [[ -n $(git status --porcelain) || $(cat target/deploy/commit 2> /dev/null) != $(git rev-parse HEAD) ]]; then
  deploy/build.sh
fi
TAG=$(git rev-parse --short HEAD)
case $(ssh "$HOST" uname -m) in
  x86_64) platform=linux/amd64 ;;
  aarch64 | arm64) platform=linux/arm64 ;;
  *) echo "不支持服务器的架构" >&2; exit 1 ;;
esac
docker build --platform "$platform" --provenance=false -t "getdone:$TAG" target/deploy

docker save "getdone:$TAG" | gzip | ssh "$HOST" 'gunzip | docker load'
ssh "$HOST" "mkdir -p $DIR"
scp deploy/compose.yaml "$HOST:$DIR/compose.yaml.new"
ssh "$HOST" bash -s -- "$DIR" "$TAG" "$PORT" < deploy/switch.sh
echo "已部署 getdone:$TAG 到 $HOST（127.0.0.1:$PORT）"
