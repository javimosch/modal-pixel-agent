#!/usr/bin/env bash
# Wait until the Modal endpoint answers (cold start is ~4-5 min). Needs PIXEL_LLM_URL, PIXEL_LLM_KEY.
for i in $(seq 1 60); do curl -sf -m 20 -H "Authorization: Bearer $PIXEL_LLM_KEY" "$PIXEL_LLM_URL/v1/models" >/dev/null && { echo ready; exit 0; }; sleep 10; done; echo "endpoint not ready" >&2; exit 1
