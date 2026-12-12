#!/bin/sh
# Start audiobrain (web service) and wait for it to serve.
# Derives the image tag from the current git commit so builds stay reproducible
# without a hand-maintained .env.
set -eu
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PROJECT=audiobrain
COMPOSE="$DIR/compose.traefik.yaml"
HEALTH="http://127.0.0.1:${AUDIOBRAIN_PORT:-8937}/"
export AUDIOBRAIN_PORT="${AUDIOBRAIN_PORT:-8937}"
# Commit stamp is informational only (legacy deploy metadata); default to a
# fixed local tag so no git history or .env is needed to build/run.
export AUDIOBRAIN_COMMIT="${AUDIOBRAIN_COMMIT:-local}"
export AUDIOBRAIN_IMAGE_TAG="${AUDIOBRAIN_IMAGE_TAG:-local}"
# When building from the default "local" stamp, verify the running image is
# actually up to date with the working tree. `docker compose build` reports
# "up-to-date" without rebuilding when cached layers still match the source,
# so compare the served asset hashes against a fresh local build and rebuild
# if they diverge (e.g. source changed after the last start).
if [ "$AUDIOBRAIN_COMMIT" = "local" ]; then
  FRESH_INDEX=$(mktemp)
  docker compose -f "$COMPOSE" build -q >"$FRESH_INDEX" 2>/dev/null || true
  FRESH_ASSET=$(sed -n 's#.*src="\(/audiobrain/assets/[^"]*\.js\)".*#\1#p' "$FRESH_INDEX" | head -n 1)
  rm -f "$FRESH_INDEX"
  if [ -n "$FRESH_ASSET" ]; then
    STALE=$(curl -fsS --max-time 2 "http://127.0.0.1:${AUDIOBRAIN_PORT:-8937}/audiobrain/" 2>/dev/null \
      | sed -n 's#.*src="\(/audiobrain/assets/[^"]*\.js\)".*#\1#p' | head -n 1)
    if [ "$STALE" != "$FRESH_ASSET" ]; then
      echo "[audiobrain] running image is stale; forcing rebuild"
      dc up -d --build --force-recreate "$@"
      exit $?
    fi
  fi
fi
. "$DIR/../_lib.sh"
dc_up "$@"
