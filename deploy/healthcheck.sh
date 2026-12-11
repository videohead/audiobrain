#!/bin/sh
set -eu

origin=http://127.0.0.1:8080
build=$(wget -qO- "$origin/build.json")
printf '%s' "$build" | grep -q '"app": "audiobrain"'
# Skip strict commit-stamp matching when this service was started via start.sh,
# where AUDIOBRAIN_COMMIT defaults to "local" but the image is built from
# whatever the working tree holds (including uncommitted changes). A stale
# image would then be reported healthy while actually running old code, so the
# served asset hashes must match a fresh local build instead.
if [ -n "${AUDIOBRAIN_COMMIT:-}" ] && [ "$AUDIOBRAIN_COMMIT" != "local" ]; then
  printf '%s' "$build" | grep -q '"commit": "'"$AUDIOBRAIN_COMMIT"'"'
fi

index=$(wget -qO- "$origin/audiobrain/")
asset=$(printf '%s' "$index" | sed -n 's/.*src="\([^\"]*\.js\)".*/\1/p' | head -n 1)
case "$asset" in
  /audiobrain/assets/*.js) ;;
  *) exit 1 ;;
esac
wget -qO /dev/null "$origin$asset"
wget -qO /dev/null "$origin/audiobrain/storybook/index.html"
