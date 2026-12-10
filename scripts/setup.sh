#!/usr/bin/env bash
# Fetch the pixelcore skill (not vendored here) at a pinned commit and wire it into .agents/skills + .opencode/skills.
set -euo pipefail; cd "$(dirname "$0")/.."
REV=${PIXELCORE_REV:-d6ed15e}
[ -d vendor/pixelcore ] || git clone -q https://github.com/xikhar/pixelcore vendor/pixelcore
git -C vendor/pixelcore fetch -q origin && git -C vendor/pixelcore checkout -q "$REV"
SK=$(dirname "$(find vendor/pixelcore -name SKILL.md -not -path '*/node_modules/*' | head -1)")
mkdir -p .opencode/skills && rm -rf .opencode/skills/pixelcore && cp -r "$SK" .opencode/skills/pixelcore
echo "pixelcore @ $REV installed to .opencode/skills/pixelcore"
