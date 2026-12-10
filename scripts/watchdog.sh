#!/usr/bin/env bash
# Keeps an opencode run from hanging itself. Every 30 s:
#  - a server the agent started in the foreground (serve.mjs, http.server, http-server, npx serve, vite)
#    that is older than SERVER_MAX s is killed, so the agent's blocked tool call returns;
#  - any other child of opencode (shot/record/node/chrome) older than TOOL_MAX s is killed;
#  - no activity (agent.log or files in the run dir) for IDLE_MAX s ends the run.
# Usage: watchdog.sh <run-dir>     Log: <run-dir>/watchdog.log
run=$1; SERVER_MAX=${SERVER_MAX:-180}; TOOL_MAX=${TOOL_MAX:-900}; IDLE_MAX=${IDLE_MAX:-900}
LOOP_MAX=${LOOP_MAX:-45}   # tool calls in a row with no project file written = read loop
# tools.log (one line per tool call, written by ab/proxy.py) wins over scraping agent.log, which is harness-specific
calls() { [ -f "$run/tools.log" ] && { wc -l < "$run/tools.log"; return; }; sed 's/\x1b\[[0-9;]*m//g' "$run/agent.log" 2>/dev/null | grep -cE '^(→|✱|\$|←|⚙|%) '; }
work() { find "$run" \( -path "$run/.opencode" -o -path "$run/home" \) -prune -o -type f ! -name agent.log ! -name watchdog.log ! -name tools.log ! -name requests.jsonl -printf '%T@\n' | sort -n | tail -1 | cut -d. -f1; }
last_work=$(work); calls_at_work=0
log=$run/watchdog.log; say() { echo "$(date +%T) $*" | tee -a "$log"; }
desc() { local p; for p in $(pgrep -P "$1"); do echo "$p"; desc "$p"; done; }
sleep 20; say "watching $run (server ${SERVER_MAX}s, tool ${TOOL_MAX}s, idle ${IDLE_MAX}s)"
while :; do
  oc=${AGENT_PID:-$(pgrep -f "opencode run" | head -1)}
  { [ -z "$oc" ] || ! kill -0 "$oc" 2>/dev/null; } && { say "agent gone, exiting"; exit 0; }
  for p in $(desc "$oc"); do
    age=$(ps -o etimes= -p "$p" 2>/dev/null | tr -d ' '); [ -z "$age" ] && continue
    cmd=$(ps -o args= -p "$p" | cut -c1-160)
    if [[ $cmd =~ (serve\.mjs|http\.server|http-server|npx\ serve|vite|live-server) ]] && (( age > SERVER_MAX )); then
      say "kill server pid=$p age=${age}s: $cmd"; kill "$p"
    elif [[ $cmd =~ ^(node|google-chrome|chrome|ffmpeg|python|bash|sh) ]] && [[ ! $cmd =~ (headless.*--type=) ]] && (( age > TOOL_MAX )); then
      say "kill long tool pid=$p age=${age}s: $cmd"; kill "$p"
    fi
  done
  w=$(work); c=$(calls)
  if [ "$w" != "$last_work" ]; then last_work=$w; calls_at_work=$c; fi
  if (( c - calls_at_work > LOOP_MAX )); then say "read loop: $((c - calls_at_work)) tool calls without writing a file, ending run"; kill "$oc"; sleep 5; kill -9 "$oc" 2>/dev/null; exit 2; fi
  newest=$(find "$run" -type f -printf '%T@\n' 2>/dev/null | sort -n | tail -1 | cut -d. -f1)
  idle=$(( $(date +%s) - ${newest:-$(date +%s)} ))
  if (( idle > IDLE_MAX )); then say "no activity for ${idle}s, ending run"; kill "$oc"; sleep 5; kill -9 "$oc" 2>/dev/null; exit 1; fi
  sleep 30
done
