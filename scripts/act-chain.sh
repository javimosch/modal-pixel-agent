#!/usr/bin/env bash
# Run acts in sequence, one opencode run each, each seeded from the previous act's folder, with a hard cap per act.
# usage: scripts/act-chain.sh <seed-project-dir> <seed-name> <brief-act2.md>:act2 <brief-act3.md>:act3 ...
# Prints the preview.mp4 of every act that produced one. ACT_CAP (s, default 3300) per act.
set -uo pipefail; cd "$(dirname "$0")/.."; ROOT=$PWD; cap=${ACT_CAP:-3300}
seed=$1; seed_as=$2; shift 2; outs=()
for spec in "$@"; do
  brief=${spec%%:*}; folder=${spec##*:}
  scripts/warm.sh || exit 1
  SEED=$seed SEED_AS=$seed_as timeout --kill-after=20 "$cap" scripts/run-act.sh "$brief" >/dev/null 2>&1; rc=$?
  pgrep -f "[w]atchdog.sh" | xargs -r kill; pgrep -f "[o]pencode run" | xargs -r kill
  run=$(cat runs/.last); out=$run/$folder/preview.mp4
  echo "$brief rc=$rc run=$run out=$([ -f "$out" ] && echo yes || echo NO)" >&2
  [ -f "$out" ] || { echo "no video for $folder; stopping" >&2; exit 2; }
  outs+=("$out"); seed=$run/$folder; seed_as=$folder
done
printf '%s\n' "${outs[@]}"
