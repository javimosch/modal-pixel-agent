#!/usr/bin/env bash
# The three arms, one after another (parallel runs would skew the timing). Needs .env.
cd "$(dirname "$0")/.."; set -a; . ./.env; set +a
for a in ${*:-opencode pi pi-lora}; do scripts/warm.sh && ab/run-arm.sh $a; echo "arm $a done rc=$?"; done
ab/report.py runs/ab-*; echo ALL-DONE
