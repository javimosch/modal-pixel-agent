#!/usr/bin/env bash
# One opencode run against the Modal endpoint, with the watchdog.
# usage: [SEED=<project dir to copy in> SEED_AS=<name>] scripts/run-act.sh <brief.md>
# env: PIXEL_LLM_URL (modal deploy output), PIXEL_LLM_KEY (the vLLM key; see README)
set -euo pipefail; cd "$(dirname "$0")/.."; ROOT=$PWD
: "${PIXEL_LLM_URL:?}" "${PIXEL_LLM_KEY:?}"; [ -d .opencode/skills/pixelcore ] || scripts/setup.sh
brief=$(realpath "$1"); run=$ROOT/runs/$(date +%Y%m%d-%H%M%S); mkdir -p "$run"; cp "$brief" "$run/brief.md"
start=$(date +%s)
"$ROOT/scripts/watchdog.sh" "$run" &
( cd "$run" && cp -r "$ROOT/.opencode" "$ROOT/opencode.json" . \
  && { [ -z "${SEED:-}" ] || cp -r "$(realpath "$SEED")" "./${SEED_AS:?set SEED_AS}"; } \
  && opencode run "$(cat brief.md)" ) 2>&1 | tee "$run/agent.log"
echo "wall_s=$(( $(date +%s) - start ))" | tee -a "$run/agent.log"; echo "$run" > "$ROOT/runs/.last"
