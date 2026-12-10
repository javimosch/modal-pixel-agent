<p align="center"><img src="docs/icon.svg" width="112" alt="modal-pixel-agent icon: a pixel-art lander"></p>

# modal-pixel-agent

**Site:** https://javimosch.github.io/modal-pixel-agent/

A coding agent that writes pixel-art films, running its brain on **your own Modal GPU**.
[opencode](https://opencode.ai) drives the [pixelcore](https://github.com/xikhar/pixelcore) skill; the model is **Qwen4-35B-A3B (FP8) served by vLLM on one L40S at ~160 tok/s**.

![20 s Mars landing, written by the agent](docs/film.gif)

*"ARES I", 20 s, 960×540: entry capsule and parachute, retro-burn touchdown, ladder, flag. Written by the agent as three acts, one run each. [mp4](docs/film.mp4)*

## Numbers (L40S, 48 GB, ~$2/h)
| context | decode tok/s | cached TTFT |
|---|---|---|
| 1K | 163–168 | 0.14 s |
| 8K | 161–178 | 0.14 s |
| 32K | 159–164 | 0.19 s |

Cold start ~4–5 min, scale-to-zero after 10 min idle. The film took three agent runs (≈5 min + 55 min + 35 min of agent time after the first clip).

## What is in here
| path | what |
|---|---|
| `modal/bench.py` | go/no-go benchmark (decode tok/s, TTFT, tool call) |
| `modal/serve.py` | OpenAI-compatible endpoint, API key from a Modal secret |
| `scripts/` | `setup.sh` (fetch pixelcore), `run-act.sh`, `act-chain.sh`, `watchdog.sh`, `join-clips.sh`, `warm.sh` |
| `examples/mars/` | the briefs, clips and sources of the film above; `run.sh` rebuilds it |
| `.agents/skills/modal-pixel-agent/` | skill so an agent can drive all of this |

## Quick start
```bash
pip install modal && modal setup
modal secret create pixel-agent-key VLLM_API_KEY=$(openssl rand -hex 24)
(cd modal && GPU=L40S modal run bench.py)      # first run downloads ~37 GB of weights
(cd modal && modal deploy serve.py)            # prints your endpoint URL
cat > .env <<EOF
PIXEL_LLM_URL=https://<workspace>--pixel-agent-llm-serve.modal.run
PIXEL_LLM_KEY=<the VLLM_API_KEY value>
EOF
set -a; . ./.env; set +a
examples/mars/run.sh                           # ~1.5 h, a few dollars of GPU
```
Needs `opencode`, Node ≥ 22, ffmpeg and Chrome/Chromium on your machine. `modal app stop pixel-agent-llm` when finished.

## Lessons (why the scripts look like this)
- The model is fast but explores: a single 20 s brief failed twice (read loop, then context overflow). **One act per run**, seeded from the previous act, works.
- Briefs that **name exact engine functions with file:line** and forbid reading engine source remove most wandering.
- Layers without a paint stage are silently dropped by pixelcore's `bakeScene`.
- `scripts/watchdog.sh` kills stuck foreground servers, long tools, idle runs and read loops. `--max-num-seqs 4` is required (hybrid Mamba cache; 256 fails to start).
- Quality is "readable story, rough art": washed skies, small hero, style drift between acts.

pixelcore is not vendored (see its own license); `scripts/setup.sh` fetches it at a pinned commit. Code here: MIT.
