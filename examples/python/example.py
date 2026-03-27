from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
SDK_SRC = ROOT / "packages" / "sdk-python" / "src"

if str(SDK_SRC) not in sys.path:
    sys.path.insert(0, str(SDK_SRC))

from mroute import MRoute


def main() -> int:
    parser = argparse.ArgumentParser(description="mRoute Python example")
    parser.add_argument("--api-key", default=None, help="OpenRouter API key")
    parser.add_argument("--prompt", default="Say hello from mRoute.", help="Chat prompt")
    args = parser.parse_args()

    api_key = args.api_key or os.getenv("OPENROUTER_API_KEY")

    client = MRoute(
        api_key=api_key,
        cache_path=str(Path.home() / ".cache" / "mroute" / "python-example-models.json"),
    )

    free_models = client.list_free_models(refresh=True)
    picked = client.pick_model(modality="text", tools=True, min_context=32000, refresh=True)
    chat = None

    if api_key:
        chat = client.chat(messages=[{"role": "user", "content": args.prompt}], modality="text", tools=True)

    chat_content = None
    if chat:
        chat_content = chat["choices"][0]["message"]["content"]

    print(json.dumps({
        "free_model_count": len(free_models),
        "picked_model": picked["id"] if picked else None,
        "chat_model": chat["model"] if chat else None,
        "chat_content": chat_content,
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
