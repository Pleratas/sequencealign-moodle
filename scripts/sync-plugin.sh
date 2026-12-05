#!/usr/bin/env bash
# Copies moodle/mod/biolab into the running Moodle container, runs the Moodle
# upgrade (installs the plugin or applies a new version) and purges caches.
# The Docker image also contains the plugin, but after the first start Bitnami
# keeps Moodle in a volume, so code changes have to be copied in like this.
set -euo pipefail
# Stop Git Bash on Windows from rewriting /opt/... paths in docker arguments.
export MSYS_NO_PATHCONV=1

CONTAINER="${BIOLAB_CONTAINER:-biolab-moodle}"
MOODLE="${BIOLAB_MOODLE_PATH:-/opt/bitnami/moodle}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$ROOT/moodle/mod/biolab"
if command -v cygpath >/dev/null 2>&1; then
    SOURCE="$(cygpath -w "$SOURCE")"
fi

# Bitnami links /opt/bitnami/moodle to the volume; docker cp needs the real path.
TARGET="$(docker exec "$CONTAINER" readlink -f "$MOODLE")/mod/biolab"

docker exec -u root "$CONTAINER" rm -rf "$TARGET"
docker cp "$SOURCE" "$CONTAINER:$TARGET"
docker exec -u root "$CONTAINER" chown -R 1001:root "$TARGET"
docker exec "$CONTAINER" php "$MOODLE/admin/cli/upgrade.php" --non-interactive
docker exec "$CONTAINER" php "$MOODLE/admin/cli/purge_caches.php"
echo "mod_biolab synced to $CONTAINER"
