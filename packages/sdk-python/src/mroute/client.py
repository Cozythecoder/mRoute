from __future__ import annotations

from dataclasses import dataclass
from json import dump, load
from pathlib import Path
from typing import Any, Callable
from urllib.request import Request, urlopen


DEFAULT_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_CACHE_TTL_SECONDS = 600
ROUTER_FALLBACK_ID = "openrouter/free"


def _is_zero(value: Any) -> bool:
    if value is None:
        return False

    try:
        return float(str(value).strip()) == 0.0
    except ValueError:
        return False


def _normalize_model(model: dict[str, Any]) -> dict[str, Any]:
    pricing = model.get("pricing") or {}
    architecture = model.get("architecture") or {}
    top_provider = model.get("top_provider") or {}
    prompt_price = pricing.get("prompt", "")
    completion_price = pricing.get("completion", "")
    model_id = model["id"]

    return {
        "id": model_id,
        "name": model["name"],
        "description": model.get("description"),
        "contextLength": (
            model.get("context_length")
            or top_provider.get("context_length")
            or top_provider.get("max_completion_tokens")
            or 0
        ),
        "inputModalities": architecture.get("input_modalities") or [],
        "outputModalities": architecture.get("output_modalities") or [],
        "supportedParameters": model.get("supported_parameters") or [],
        "pricing": {
            "prompt": prompt_price,
            "completion": completion_price,
        },
        "isFree": model_id.endswith(":free")
        or (_is_zero(prompt_price) and _is_zero(completion_price))
        or model_id == ROUTER_FALLBACK_ID,
        "isRouterFallback": model_id == ROUTER_FALLBACK_ID,
        "raw": model,
    }


def _score_model(model: dict[str, Any], modality: str | None, tools: bool, min_context: int | None) -> int:
    score = 0 if model["isRouterFallback"] else 1_000_000

    if modality == "vision" and "image" in model["inputModalities"]:
        score += 100_000
    if modality == "text":
        if "text" in model["inputModalities"]:
            score += 100_000
        if "image" not in model["inputModalities"]:
            score += 25_000
    if tools and "tools" in model["supportedParameters"]:
        score += 75_000
    if min_context:
        score += min(model["contextLength"], 1_000_000)
    else:
        score += min(model["contextLength"], 1_000_000)

    return score


def _matches(model: dict[str, Any], modality: str | None, tools: bool, min_context: int | None) -> bool:
    if modality == "vision" and "image" not in model["inputModalities"]:
        return False
    if modality == "text" and "text" not in model["inputModalities"]:
        return False
    if tools and "tools" not in model["supportedParameters"]:
        return False
    if min_context is not None and model["contextLength"] < min_context:
        return False
    return True


@dataclass
class _CacheEntry:
    fetched_at: float
    models: list[dict[str, Any]]


class MRoute:
    def __init__(
        self,
        api_key: str | None = None,
        base_url: str = DEFAULT_BASE_URL,
        headers: dict[str, str] | None = None,
        cache_ttl_seconds: int = DEFAULT_CACHE_TTL_SECONDS,
        cache_path: str | None = None,
        transport: Callable[..., Any] | None = None,
    ) -> None:
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.headers = headers or {}
        self.cache_ttl_seconds = cache_ttl_seconds
        self.cache_path = Path(cache_path) if cache_path else None
        self.transport = transport or self._default_transport
        self._cache: _CacheEntry | None = None

    def list_models(self, refresh: bool = False) -> list[dict[str, Any]]:
        if not refresh:
            cached = self._load_cache()
            if cached is not None:
                return cached

        payload = self.transport("GET", f"{self.base_url}/models", headers=self.headers)
        if "data" not in payload or not isinstance(payload["data"], list):
            raise ValueError("OpenRouter response did not include a data list.")

        models = [_normalize_model(model) for model in payload["data"]]
        self._save_cache(models)
        return models

    def list_free_models(self, refresh: bool = False) -> list[dict[str, Any]]:
        return [model for model in self.list_models(refresh=refresh) if model["isFree"]]

    def pick_model(
        self,
        modality: str | None = None,
        tools: bool = False,
        min_context: int | None = None,
        refresh: bool = False,
    ) -> dict[str, Any] | None:
        matches = [
            model
            for model in self.list_free_models(refresh=refresh)
            if _matches(model, modality, tools, min_context)
        ]
        if not matches:
            return None

        return sorted(matches, key=lambda model: (-_score_model(model, modality, tools, min_context), model["id"]))[0]

    def chat(
        self,
        messages: list[dict[str, Any]],
        model: str | None = None,
        modality: str | None = None,
        tools: bool = False,
        min_context: int | None = None,
        **kwargs: Any,
    ) -> dict[str, Any]:
        if not self.api_key:
            raise ValueError("api_key is required for chat requests.")

        selected = None
        if model is not None:
            selected = next((candidate for candidate in self.list_free_models() if candidate["id"] == model), None)
            if selected is None:
                raise ValueError(f'Model "{model}" is not classified as free by mRoute.')
        else:
            selected = self.pick_model(modality=modality, tools=tools, min_context=min_context)

        if selected is None:
            raise ValueError("No free model matched the supplied chat criteria.")

        headers = {
            **self.headers,
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        body = {
            **kwargs,
            "model": selected["id"],
            "messages": messages,
        }
        return self.transport("POST", f"{self.base_url}/chat/completions", headers=headers, body=body)

    def _load_cache(self) -> list[dict[str, Any]] | None:
        from time import time

        if self._cache and time() - self._cache.fetched_at < self.cache_ttl_seconds:
            return self._cache.models

        if not self.cache_path or not self.cache_path.exists():
            return None

        try:
            with self.cache_path.open("r", encoding="utf-8") as handle:
                payload = load(handle)
        except (OSError, ValueError):
            return None

        fetched_at = payload.get("fetchedAt")
        models = payload.get("models")
        if not isinstance(fetched_at, (float, int)) or not isinstance(models, list):
            return None

        if time() - float(fetched_at) >= self.cache_ttl_seconds:
            return None

        self._cache = _CacheEntry(fetched_at=float(fetched_at), models=models)
        return models

    def _save_cache(self, models: list[dict[str, Any]]) -> None:
        from time import time

        fetched_at = time()
        self._cache = _CacheEntry(fetched_at=fetched_at, models=models)

        if not self.cache_path:
            return

        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        with self.cache_path.open("w", encoding="utf-8") as handle:
            dump({"fetchedAt": fetched_at, "models": models}, handle, indent=2)

    @staticmethod
    def _default_transport(
        method: str, url: str, headers: dict[str, str] | None = None, body: dict[str, Any] | None = None
    ) -> Any:
        request = Request(
            url,
            method=method,
            headers=headers or {},
            data=None if body is None else dump_to_bytes(body),
        )

        with urlopen(request) as response:
            return load(response)


def dump_to_bytes(payload: dict[str, Any]) -> bytes:
    import json

    return json.dumps(payload).encode("utf-8")
