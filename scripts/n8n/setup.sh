#!/bin/sh
# Loads KEEP into n8n: the backend key (as a saved, encrypted credential) and both workflows.
# Runs inside the n8n container, after you have created the n8n owner account in the browser:
#   docker compose exec n8n sh /keep/setup.sh
#   docker compose restart n8n
# WARNING: replaces the two KEEP workflows in n8n with the files in workflows/.
set -eu

if [ "${#KEEP_API_KEY}" -lt 32 ]; then
  echo "KEEP_API_KEY is missing or shorter than 32 characters. Set it in .env, then: docker compose up -d n8n" >&2
  exit 1
fi

umask 077
credential=$(mktemp)
trap 'rm -f "$credential"' EXIT

# node writes the JSON so any character in the key is escaped. The id matches the one in workflows/*.json.
node -e '
  const data = { name: "X-KEEP-Key", value: process.env.KEEP_API_KEY };
  const credential = { id: "KeepBackendKey01", name: "KEEP backend key", type: "httpHeaderAuth", data };
  require("fs").writeFileSync(process.argv[1], JSON.stringify([credential]));
' "$credential"

n8n import:credentials --input="$credential"
for file in /keep/workflows/*.json; do
  n8n import:workflow --input="$file"
  n8n publish:workflow --id="$(node -p 'require(process.argv[1]).id' "$file")"
done
echo "Done. Now run: docker compose restart n8n"
