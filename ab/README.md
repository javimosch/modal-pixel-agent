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
