#!/usr/bin/env bash
# One arm of the fair test: the same Act II brief, seed project and time cap.
#   ab/run-arm.sh opencode        opencode + base model
#   ab/run-arm.sh pi              pi       + base model
#   ab/run-arm.sh pi-lora         pi       + Pi LoRA (endpoint deployed with PIXEL_LORA=1)
# env: PIXEL_LLM_URL, PIXEL_LLM_KEY; ACT_CAP (s, default 3300); BRIEF. Each arm gets an empty HOME so that
# personal skills, CLAUDE.md/AGENTS.md and harness config cannot differ between arms or machines.
set -euo pipefail; cd "$(dirname "$0")/.."; ROOT=$PWD
arm=${1:?opencode|pi|pi-lora}; : "${PIXEL_LLM_URL:?}" "${PIXEL_LLM_KEY:?}"
case $arm in opencode|pi) model=qwen4-35b;; pi-lora) model=qwen4-35b-pi;; *) echo "unknown arm $arm" >&2; exit 64;; esac
bin=$(command -v "${arm%-lora}") || { echo "${arm%-lora} not found" >&2; exit 69; }
[ -d .opencode/skills/pixelcore ] || scripts/setup.sh
brief=$(realpath "${BRIEF:-examples/mars/briefs/brief_act2.md}")
# Work outside $HOME: opencode also picks up skills and AGENTS.md from parent folders. Moved to runs/ at the end.
name=ab-$arm-$(date +%Y%m%d-%H%M%S); run=$(mktemp -d "${TMPDIR:-/tmp}/$name.XXXX"); mkdir -p "$run/home" "$run/.opencode/skills"
cp "$brief" "$run/brief.md"; cp -r .opencode/skills/pixelcore "$run/.opencode/skills/"
mkdir "$run/mars-entry"; cp examples/mars/src/act1/* "$run/mars-entry/"; cp -r .opencode/skills/pixelcore/assets/engine "$run/mars-entry/engine"

/usr/bin/env python3 ab/proxy.py "$PIXEL_LLM_URL" "$run" "$run/home/port" & proxy=$!
trap 'kill $proxy ${agent:-} ${dog:-} 2>/dev/null || true' EXIT
for _ in $(seq 50); do [ -s "$run/home/port" ] && break; sleep 0.2; done
local_url=http://127.0.0.1:$(cat "$run/home/port"); : > "$run/tools.log"

if [ "$arm" = opencode ]; then
  cp opencode.json "$run/"
  cmd=("$bin" run "$(cat "$brief")")
else
  mkdir -p "$run/home/pi"
  cat > "$run/home/pi/models.json" <<J
{"providers":{"modal":{"baseUrl":"$local_url/v1","api":"openai-completions","apiKey":"\$PIXEL_LLM_KEY","compat":{"supportsReasoningEffort":false},
"models":[{"id":"$model","name":"$model","reasoning":true,"input":["text","image"],"contextWindow":131072,"maxTokens":16384}]}}}
J
  cmd=("$bin" --agent-dir "$run/home/pi" --provider modal --model "$model" --no-session --no-context-files
       --no-extensions --no-mcp --no-skills --skill "$run/.opencode/skills/pixelcore" --print "$(cat "$brief")")
fi
# pixelcore's render server defaults to a shared port; give each arm its own
export PX_PORT=$(python3 -c 'import socket;s=socket.socket();s.bind(("",0));print(s.getsockname()[1])')
start=$(date +%s)
cd "$run"
HOME=$run/home XDG_CONFIG_HOME=$run/home/.config XDG_DATA_HOME=$run/home/.share PIXEL_LLM_URL=$local_url \
  timeout --kill-after=20 "${ACT_CAP:-3300}" "${cmd[@]}" < /dev/null > agent.log 2>&1 & agent=$!
AGENT_PID=$agent "$ROOT/scripts/watchdog.sh" "$run" & dog=$!
rc=0; wait $agent || rc=$?
echo "{\"arm\":\"$arm\",\"rc\":$rc,\"wall_s\":$(( $(date +%s) - start )),\"preview\":$([ -f act2/preview.mp4 ] && echo true || echo false)}" > result.json
cat result.json
kill $dog 2>/dev/null || true; pkill -f "[s]erve.mjs.*$run" || true; cd "$ROOT"; mkdir -p runs; mv "$run" "runs/$name"; echo "$ROOT/runs/$name"
