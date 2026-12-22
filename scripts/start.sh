#!/usr/bin/env sh
set -eu

ROOT_DIR=$(CDPATH= cd "$(dirname "$0")/.." && pwd)
IMAGE_NAME=pm-app:local
CONTAINER_NAME=pm-app
PORT=${PORT:-8000}
DATA_DIR="$ROOT_DIR/data"

docker build -t "$IMAGE_NAME" "$ROOT_DIR"
mkdir -p "$DATA_DIR"
if docker container inspect "$CONTAINER_NAME" >/dev/null 2>&1; then
  docker rm -f "$CONTAINER_NAME" >/dev/null
fi
if [ -f "$ROOT_DIR/.env" ]; then
  docker run --detach --name "$CONTAINER_NAME" --publish "127.0.0.1:$PORT:8000" --volume "$DATA_DIR:/app/data" --env-file "$ROOT_DIR/.env" "$IMAGE_NAME"
else
  docker run --detach --name "$CONTAINER_NAME" --publish "127.0.0.1:$PORT:8000" --volume "$DATA_DIR:/app/data" "$IMAGE_NAME"
fi
attempt=0
until curl --fail --silent "http://127.0.0.1:$PORT/api/health" >/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    docker logs "$CONTAINER_NAME"
    printf 'Application did not become ready within 30 seconds.\n' >&2
    exit 1
  fi
  sleep 1
done
printf 'Project Management MVP is available at http://localhost:%s\n' "$PORT"
