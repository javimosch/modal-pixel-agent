# Fair test: harness and LoRA

Same brief (Act II), same seed project, same cap, same deployment, empty HOME. Only one thing changes per step:
`opencode` → `pi` (harness) → `pi-lora` (adapter). Timing comes from `proxy.py`, so it is measured identically.

**Paid:** each arm is up to 55 min of L40S (~$2/h).

```bash
set -a; . ./.env; set +a
(cd modal && PIXEL_LORA=1 modal deploy serve.py) && scripts/warm.sh
curl -s -H "Authorization: Bearer $PIXEL_LLM_KEY" $PIXEL_LLM_URL/v1/models   # both qwen4-35b and qwen4-35b-pi must be listed
for a in opencode pi pi-lora; do ab/run-arm.sh $a; done                      # one at a time: parallel runs would skew timing
ab/report.py runs/ab-*
```

Reading the result:
- One run per arm is an anecdote; run-to-run spread is large. Repeat before believing a gap under ~2x.
- Look at the three videos too: faster and worse is not faster.
- vLLM LoRA support for this hybrid architecture, with MTP speculation on, is untested. If the deploy fails, redeploy
  without `PIXEL_LORA` and run the first two arms.
- The adapter is small (rank 8, `q_proj`/`v_proj` of one layer). Its model card reports 33% less agent time on 4 tasks,
  mostly from a single task, with about the same output tokens.

## First result (2026-12-10, one run per arm, L40S, 2 sequences, LoRA loaded)
| arm | wall | requests | out tokens | HUD and clock in the video |
|---|---|---|---|---|
| opencode + base | 10.9 min | 49 | 76.7K | missing |
| pi + base | 8.2 min | 44 | 50.5K | clock wrong |
| pi + Pi LoRA | 7.8 min | 30 | 54.2K | correct |

All three produced a 6.5 s video. Differences are within what one run each can show. Pi must set
`compat.supportsReasoningEffort: false` (the server rejects `medium`).
