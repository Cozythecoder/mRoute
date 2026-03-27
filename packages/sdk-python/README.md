# mRoute Python SDK

Python client for discovering, picking, and chatting with free OpenRouter models through mRoute.

## Usage

```py
from mroute import MRoute

client = MRoute(api_key="...")
models = client.list_free_models()
picked = client.pick_model(modality="text", tools=True, min_context=32000)
reply = client.chat(messages=[{"role": "user", "content": "Hello"}])
```
