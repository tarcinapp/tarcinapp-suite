#!/usr/bin/env bash
# =============================================================================
# generate-keyfile.sh — Generate the MongoDB replica set keyFile
#
# Usage:
#   bash deploy/compose/configs/infra/mongodb/generate-keyfile.sh
#
# Run this once before the first `docker compose up`.  Re-running it
# regenerates the keyFile; all replica set members must share the same key,
# so only regenerate when re-initialising the entire cluster from scratch.
#
# Output:
#   deploy/compose/configs/infra/mongodb/mongo.key  (chmod 400, owned by current user)
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEYFILE="${SCRIPT_DIR}/mongo.key"

openssl rand -base64 756 > "${KEYFILE}"
chmod 400 "${KEYFILE}"

echo "Keyfile generated: ${KEYFILE}"
echo "Permissions: $(ls -la "${KEYFILE}")"
