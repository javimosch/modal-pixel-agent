#!/usr/bin/env bash
# Rebuild the Mars-landing film: act I clip (shipped) + act II + act III (agent runs, ~1.5 h, ~$3-4 of L40S).
set -euo pipefail; cd "$(dirname "$0")/../.."; ROOT=$PWD
scripts/setup.sh
# Seed project = Act I sources + the pixelcore engine
S=runs/seed-act1; rm -rf $S; mkdir -p $S; cp examples/mars/src/act1/* $S/; cp -r .opencode/skills/pixelcore/assets/engine $S/engine
mapfile -t acts < <(scripts/act-chain.sh $S mars-entry examples/mars/briefs/brief_act2.md:act2 examples/mars/briefs/brief_act3.md:act3)
scripts/join-clips.sh runs/film.mp4 examples/mars/clips/act1.mp4 "${acts[@]}"
