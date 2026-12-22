#!/usr/bin/env bash
# Packs chatgpt-plugin/ into the ZIP that OpenAI's plugin submission page takes.
#   scripts/build-chatgpt-plugin.sh               client id from the Terraform outputs
#   CLIENT_ID=... scripts/build-chatgpt-plugin.sh client id given by hand
# The client id is public (the sign-in uses PKCE, there is no secret).
set -euo pipefail
cd "$(dirname "$0")/.."
CLIENT_ID=${CLIENT_ID:-$(AWS_PROFILE=yevhenii terraform -chdir=infra/main output -raw chatgpt_client_id)}
[[ "$CLIENT_ID" =~ ^[a-z0-9]+$ ]] || { echo "Unexpected client id: $CLIENT_ID" >&2; exit 1; }

OUT="$PWD/chatgpt-plugin/dist"
rm -rf "$OUT" && mkdir -p "$OUT/carlog"
cp -R chatgpt-plugin/plugin.json chatgpt-plugin/assets "$OUT/carlog/"
sed "s/__CLIENT_ID__/$CLIENT_ID/" chatgpt-plugin/mcp.json > "$OUT/carlog/mcp.json"
(cd "$OUT/carlog" && zip -qr ../carlog-plugin.zip .)
echo "$OUT/carlog-plugin.zip"
