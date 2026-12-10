"""Phase 0 go/no-go: single-stream decode tok/s of Qwen4-35B-A3B under vLLM on Modal.
  cd modal && GPU=L40S modal run bench.py            (GPU=H100 to compare)
Gate: decode >= 40 tok/s at ~32K context, cached TTFT < 3 s, one valid tool call."""
import modal, os, time, json, subprocess

GPU = os.environ.get('GPU', 'L40S')
MODEL = os.environ.get('MODEL', 'Qwen/Qwen4-35B-A3B-FP8')
app = modal.App('pixel-agent-bench')
image = (modal.Image.from_registry('vllm/vllm-openai:qwen4', add_python=None)
         .entrypoint([]).run_commands('ln -sf $(command -v python3) /usr/local/bin/python').pip_install('requests'))
hf = modal.Volume.from_name('pixel-agent-hf', create_if_missing=True)

SERVE = ['vllm', 'serve', MODEL, '--port', '8000', '--trust-remote-code', '--enable-prefix-caching',
         '--max-model-len', '131072', '--kv-cache-dtype', 'fp8',            # Ada: no NVFP4 KV
         '--attention-config.indexer_kv_dtype', 'fp8',
         '--engram-config', '{"cpu_offload":true,"dp_shared_memory":false}',  # 20B n-gram table off GPU
         '--enable-auto-tool-choice', '--tool-call-parser', 'qwen4', '--reasoning-parser', 'qwen4',
         '--speculative-config', '{"method":"mtp","num_speculative_tokens":3,"index_share_for_mtp_iteration":true}',
         '--gpu-memory-utilization', '0.95', '--max-num-seqs', '4', '--disable-flashinfer-autotune']

FILLER = open(__file__).read() if os.path.exists(__file__) else ''

def chat(msgs, max_tokens=400, **kw):
    import requests
    body = dict(model=MODEL, messages=msgs, max_tokens=max_tokens, temperature=0.6, stream=True,
                stream_options={'include_usage': True}, **kw)
    t0 = time.time(); first = None; usage = None; text = ''; tools = []
    with requests.post('http://localhost:8000/v1/chat/completions', json=body, stream=True, timeout=900) as r:
        r.raise_for_status()
        for line in r.iter_lines():
            if not line.startswith(b'data: ') or line == b'data: [DONE]': continue
            d = json.loads(line[6:])
            if d.get('usage'): usage = d['usage']
            for c in d.get('choices', []):
                dl = c.get('delta', {})
                if (dl.get('content') or dl.get('reasoning_content') or dl.get('reasoning') or dl.get('tool_calls')) and first is None:
                    first = time.time()
                text += dl.get('content') or ''
                tools += dl.get('tool_calls') or []
    t1 = time.time(); n = usage['completion_tokens']
    return dict(prompt=usage['prompt_tokens'], out=n, ttft=round(first - t0, 2),
                decode_tps=round((n - 1) / (t1 - first), 1), tool_calls=tools, text=text[:200])

def ctx_prompt(n_tokens, salt):
    # ~3.3 chars/token for code-ish filler; salt goes at the END so the prefix is reusable
    body = (FILLER * 200)[: int(n_tokens * 3.3)]
    return [{'role': 'system', 'content': 'You are a coding agent. Context follows.\n' + body},
            {'role': 'user', 'content': f'[{salt}] Write a 60-line WebGL2 fragment shader for a pixel-art Mars dune sky. Code only.'}]

@app.function(image=image, gpu=GPU, timeout=3600, memory=98304, cpu=8,
              volumes={'/root/.cache/huggingface': hf})
def bench(filler: str):
    global FILLER; FILLER = filler
    import requests
    t0 = time.time()
    p = subprocess.Popen(SERVE)
    while True:
        try:
            if requests.get('http://localhost:8000/health', timeout=2).ok: break
        except Exception: pass
        if p.poll() is not None: raise RuntimeError('vllm exited %s' % p.returncode)
        time.sleep(5)
    hf.commit(); res = {'gpu': GPU, 'model': MODEL, 'startup_s': round(time.time() - t0)}
    chat(ctx_prompt(500, 'warm'), 64)
    for n in (1000, 8000, 32000):
        cold = chat(ctx_prompt(n, f'a{n}'), 600)
        hot = chat(ctx_prompt(n, f'b{n}'), 600)       # same prefix → prefix cache hit
        res[f'ctx{n}'] = dict(prompt=cold['prompt'], decode_tps=[cold['decode_tps'], hot['decode_tps']],
                              ttft_cold=cold['ttft'], ttft_cached=hot['ttft'])
        print(n, res[f'ctx{n}'], flush=True)
    tool = {'type': 'function', 'function': {'name': 'write_file', 'description': 'Write a file',
            'parameters': {'type': 'object', 'properties': {'path': {'type': 'string'}, 'content': {'type': 'string'}},
                           'required': ['path', 'content']}}}
    t = chat([{'role': 'user', 'content': 'Create index.html containing a canvas 480x270. Use the tool.'}], 800,
             tools=[tool], tool_choice='auto')
    res['tool_call_ok'] = bool(t['tool_calls'])
    p.terminate(); return res

@app.local_entrypoint()
def main():
    r = bench.remote(open(__file__).read())
    c = r['ctx32000']
    r['GO'] = min(c['decode_tps']) >= 40 and c['ttft_cached'] < 3 and r['tool_call_ok']
    print(json.dumps(r, indent=2))
    open(f'bench_{GPU}.json', 'w').write(json.dumps(r, indent=2))
