"""Phase 1: Qwen4-35B-A3B as an OpenAI-compatible endpoint on Modal; scales to zero after 10 min idle.
  modal secret create pixel-agent-key VLLM_API_KEY=$(openssl rand -hex 24)   # once
  modal deploy serve.py
Uses the same serve flags and HF volume as bench.py (weights already cached)."""
import modal, os, subprocess
from bench import SERVE, MODEL, GPU, image, hf

# PIXEL_LORA=1 at deploy time also serves the Pi LoRA as model "qwen4-35b-pi" (base stays "qwen4-35b").
LORA_REPO, LORA_REV = 'AtomicChat/Qwen4-35B-A3B-Pi-LoRA', 'ae51b31112e4eb683e09bea57301e7ea4116f939'
image = image.env({'PIXEL_LORA': os.environ.get('PIXEL_LORA', '')}).add_local_python_source('bench')
app = modal.App('pixel-agent-llm')

@app.function(image=image, gpu=GPU, timeout=24 * 3600, memory=98304, cpu=8,
              volumes={'/root/.cache/huggingface': hf},
              secrets=[modal.Secret.from_name('pixel-agent-key')],
              scaledown_window=600, max_containers=1)
@modal.concurrent(max_inputs=8)
@modal.web_server(port=8000, startup_timeout=1800)
def serve():
    extra = []
    if os.environ.get('PIXEL_LORA'):
        from huggingface_hub import snapshot_download
        # adapter files only: the repo also holds ~200 GB of GGUF builds
        path = snapshot_download(LORA_REPO, revision=LORA_REV,
                                 allow_patterns=['adapter_config.json', 'adapter_model.safetensors'])
        extra = ['--gpu-memory-utilization', '0.97', '--max-num-seqs', '2',  # the adapter needs more KV room
                 '--enable-lora', '--max-lora-rank', '8', '--lora-modules', f'qwen4-35b-pi={path}']
    subprocess.Popen(SERVE + extra + ['--host', '0.0.0.0', '--served-model-name', 'qwen4-35b',
                                      '--api-key', os.environ['VLLM_API_KEY']])
