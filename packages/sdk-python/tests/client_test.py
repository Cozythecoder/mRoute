import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from mroute import MRoute


class MRoutePythonTests(unittest.TestCase):
    def test_lists_free_models(self) -> None:
        client = MRoute(transport=self._transport)
        models = client.list_free_models(refresh=True)
        self.assertIn("mroute/free-model:free", [model["id"] for model in models])

    def test_picks_text_model_before_router_fallback(self) -> None:
        client = MRoute(transport=self._transport)
        model = client.pick_model(modality="text", tools=True, min_context=32000, refresh=True)
        self.assertIsNotNone(model)
        self.assertEqual(model["id"], "mroute/free-model:free")

    def test_rejects_paid_model(self) -> None:
        client = MRoute(api_key="test-key", transport=self._transport)
        with self.assertRaisesRegex(ValueError, 'Model "mroute/paid-model" is not classified as free by mRoute.'):
            client.chat(messages=[{"role": "user", "content": "hello"}], model="mroute/paid-model")

    def test_uses_file_cache(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            cache_path = Path(tmp_dir) / "models.json"
            client = MRoute(cache_path=str(cache_path), transport=self._transport)
            first = client.list_free_models(refresh=True)
            second = client.list_free_models()
            self.assertEqual(json.dumps(first, sort_keys=True), json.dumps(second, sort_keys=True))
            self.assertTrue(cache_path.exists())

    @staticmethod
    def _transport(method: str, url: str, headers=None, body=None):  # type: ignore[no-untyped-def]
        if url.endswith("/models"):
            return {
                "data": [
                    {
                        "id": "mroute/paid-model",
                        "name": "Paid",
                        "pricing": {"prompt": "1", "completion": "1"},
                        "context_length": 32000,
                        "architecture": {
                            "input_modalities": ["text"],
                            "output_modalities": ["text"],
                        },
                    },
                    {
                        "id": "openrouter/free",
                        "name": "Fallback",
                        "pricing": {"prompt": "0", "completion": "0"},
                        "context_length": 200000,
                        "architecture": {
                            "input_modalities": ["text", "image"],
                            "output_modalities": ["text"],
                        },
                        "supported_parameters": ["tools"],
                    },
                    {
                        "id": "mroute/free-model:free",
                        "name": "Free",
                        "pricing": {"prompt": "0", "completion": "0"},
                        "context_length": 65536,
                        "architecture": {
                            "input_modalities": ["text"],
                            "output_modalities": ["text"],
                        },
                        "supported_parameters": ["tools"],
                    },
                ]
            }

        return {
            "id": "chat_123",
            "model": body["model"],
            "choices": [{"index": 0, "message": {"role": "assistant", "content": "hello from python"}}],
        }


if __name__ == "__main__":
    unittest.main()
