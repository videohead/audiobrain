#!/bin/sh
# Stop audiobrain. Build args are not needed to stop, but must be set or compose
# errors on the required-variable interpolation.
set -eu
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PROJECT=audiobrain
COMPOSE="$DIR/compose.traefik.yaml"
# Required by compose variable interpolation even to stop; value is unused.
export AUDIOBRAIN_COMMIT="${AUDIOBRAIN_COMMIT:-local}"
export AUDIOBRAIN_IMAGE_TAG="${AUDIOBRAIN_IMAGE_TAG:-local}"
. "$DIR/../_lib.sh"
dc_down "$@"
