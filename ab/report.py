#!/usr/bin/env python3
"""usage: ab/report.py runs/ab-*   one row per run, from requests.jsonl + result.json"""
import json, os, sys

print('| run | wall s | rc | video | requests | tool calls | out tok | in tok | ttft s | gen s | between s | gen tok/s |')
print('|' + '---|' * 12)
dirs = [a for a in sys.argv[1:] if os.path.isdir(a)]
for run in dirs:
    run = run.rstrip('/')
    try:
        R = [json.loads(l) for l in open(f'{run}/requests.jsonl')]
    except FileNotFoundError:
        continue
    res = json.load(open(f'{run}/result.json')) if os.path.exists(f'{run}/result.json') else {}
    ok = sorted((r for r in R if r.get('usage')), key=lambda r: r['start'])
    out = sum(r['usage'].get('completion_tokens', 0) for r in ok)
    inp = sum(r['usage'].get('prompt_tokens', 0) for r in ok)
    ttft = sum(r.get('first_token', r['start']) - r['start'] for r in ok)
    gen = sum(r['end'] - r.get('first_token', r['start']) for r in ok)
    # time with no request in flight: tools (render, record) plus harness overhead
    between, busy = 0, None
    for r in sorted(R, key=lambda r: r['start']):
        if busy is not None:
            between += max(0, r['start'] - busy)
        busy = max(busy or 0, r['end'])
    print(f"| {os.path.basename(run)} | {res.get('wall_s', '?')} | {res.get('rc', '?')} | {res.get('preview', '?')} | {len(R)} "
          f"| {sum(len(r.get('tools', [])) for r in R)} | {out} | {inp} | {ttft:.0f} | {gen:.0f} | {between:.0f} | {out / gen if gen else 0:.0f} |")
