#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v python3 >/dev/null 2>&1; then
  echo "Install python3 on the host so this script can update .env." >&2
  exit 1
fi

if docker compose run --build --rm --entrypoint python generate-sample -c \
  'from pathlib import Path; import sys; path = Path("/data/store/telemetry-80k.jsonl"); sys.exit(0 if path.is_file() and path.stat().st_size else 1)'; then
  echo "Reusing the existing sample file."
else
  docker compose run --build --rm generate-sample
fi

python3 - <<'PY'
from pathlib import Path

env_path = Path(".env")
setting = "TELEMETRY_SAMPLE_PATH=/data/store/telemetry-80k.jsonl"
lines = env_path.read_text(encoding="utf-8").splitlines() if env_path.exists() else []
updated = []
setting_written = False

for line in lines:
    if line.startswith("TELEMETRY_SAMPLE_PATH="):
        if not setting_written:
            updated.append(setting)
            setting_written = True
    else:
        updated.append(line)

if not setting_written:
    updated.append(setting)

env_path.write_text("\n".join(updated).rstrip() + "\n", encoding="utf-8")
PY

echo "Updated .env with TELEMETRY_SAMPLE_PATH. Run docker compose up -d --build to apply the setting."
