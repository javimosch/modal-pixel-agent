---
name: modal-pixel-agent
description: Run a local coding agent (opencode) against Qwen4-35B-A3B served on Modal (one L40S, ~160 tok/s) to generate pixel-art video/games with the pixelcore skill. Use when asked to deploy the Modal LLM endpoint, benchmark it, run or babysit a pixel-art agent run, build a multi-act film act by act, or reproduce the Mars-landing example in this repo.
---

# modal-pixel-agent

Repo layout: `modal/` (bench.py go/no-go, serve.py OpenAI-compatible endpoint), `scripts/` (setup, run-act, act-chain, watchdog, join-clips, warm), `examples/mars/` (briefs, clips, sources of the 20 s film), `docs/` (bench, film).

## 0. Preconditions (check, do not guess)
- `modal token` configured (`modal profile current`), `opencode`, `node>=22`, `ffmpeg`, Chrome/Chromium for pixelcore.
- Never print or commit the key. Keep it in `.env` (gitignored): `PIXEL_LLM_URL=...`, `PIXEL_LLM_KEY=...`.
- **Ask the user before any paid step** (bench, deploy, runs). L40S is ~$2/h; one act run is up to ~1 h, cold start ~4-5 min, the endpoint scales to zero after 10 min idle.

## 1. Go/no-go (≈$0.5)
`cd modal && GPU=L40S modal run bench.py` → gate: ≥40 tok/s decode at 32K context, cached TTFT <3 s, one valid tool call. Reference result in `docs/bench_L40S.json` (~160 tok/s). First run downloads weights into the Modal volume `pixel-agent-hf`.

## 2. Deploy
```
modal secret create pixel-agent-key VLLM_API_KEY=$(openssl rand -hex 24)   # once; read the value back from the Modal dashboard if needed
cd modal && modal deploy serve.py     # prints https://<workspace>--pixel-agent-llm-serve.modal.run
```
Put the URL and the same key into `.env`, then `set -a; . ./.env; set +a; scripts/warm.sh`.
Serve flags that matter (already in bench.py): `--max-num-seqs 4` (hybrid Mamba cache blocks; 256 fails), FP8 weights + FP8 KV, MTP k=3, `--max-model-len 131072`, qwen4 tool/reasoning parsers, engram table CPU-offloaded.

## 3. Run agents: rules that made it work
The model is fast but explores too much. Failures seen: read loops, context overflow (opencode "Compaction summary reached the output token limit"), empty layers.
- **One act (≈6-8 s of film) per opencode run.** Never the whole 20 s in one context (failed twice).
- **Briefs must name exact engine functions with file:line** and say: do not read engine source, read once, write `main.js` within 15 tool calls, then iterate with `shot.mjs --strict`. See `examples/mars/briefs/acts_common.md`.
- Every layer that carries something visible needs a paint stage (pixelcore `bakeScene` drops layers without one).
- Seed each act from the previous act's project (`SEED`/`SEED_AS`), so style carries over.
- Always run through `scripts/run-act.sh` (starts `scripts/watchdog.sh`): kills foreground servers >180 s, tools >900 s, idle >900 s, and 45 tool calls without writing a project file. Known blind spot: pixelcore housekeeping files count as progress. Wrap long chains in `timeout` (act-chain.sh does, 3300 s/act).
- Don't `pkill -f "opencode run"` from your own shell (matches your own command line); use `pgrep -f "[o]pencode run"`.
- Last frames of the act decide quality; check them (`<act>/shots/*.png`) before the next act.

## 4. Chain and join
```
scripts/act-chain.sh <seed-project> <seed-name> briefs/act2.md:act2 briefs/act3.md:act3   # prints preview.mp4 paths
scripts/join-clips.sh runs/film.mp4 act1.mp4 act2.mp4 act3.mp4
```
Mars example end to end: `examples/mars/run.sh` (≈1.5 h agent time, ≈$3-5).

## 5. Make your own film
Write an act-1 brief (one shot: setting, subject, camera, ≤6 s), run it, then write act briefs that continue the story with a clock/HUD and the same function map. Keep the hero-kit pattern from the previous act's `DECISIONS.md`.

## Stop paying
`modal app stop pixel-agent-llm` when done; delete the volume `pixel-agent-hf` only if you do not want the 37 GB weights cached.
