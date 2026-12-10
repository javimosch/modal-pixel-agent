"""Phase 1: Qwen4-35B-A3B as an OpenAI-compatible endpoint on Modal; scales to zero after 10 min idle.
  modal secret create pixel-agent-key VLLM_API_KEY=$(openssl rand -hex 24)   # once
  modal deploy serve.py
Uses the same serve flags and HF volume as bench.py (weights already cached)."""
import modal, subprocess
from bench import SERVE, MODEL, GPU, image, hf

image = image.add_local_python_source('bench')
app = modal.App('pixel-agent-llm')

@app.function(image=image, gpu=GPU, timeout=24 * 3600, memory=98304, cpu=8,
              volumes={'/root/.cache/huggingface': hf},
              secrets=[modal.Secret.from_name('pixel-agent-key')],
              scaledown_window=600, max_containers=1)
@modal.concurrent(max_inputs=8)
@modal.web_server(port=8000, startup_timeout=1800)
def serve():
    import os
    subprocess.Popen(SERVE + ['--host', '0.0.0.0', '--served-model-name', 'qwen4-35b',
                              '--api-key', os.environ['VLLM_API_KEY']])
