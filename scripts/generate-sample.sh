#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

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

echo "Updated .env with TELEMETRY_SAMPLE_PATH. Restart the stack to load the sample."
