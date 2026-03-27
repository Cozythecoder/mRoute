import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createCacheKey,
  createLlmCacheController,
  createLmcacheBridge
} from "../src/index";

describe("@mroute/llm-cache", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((entry) => rm(entry, { recursive: true, force: true })));
  });

  it("creates stable cache keys from the normalized request payload", () => {
    const first = createCacheKey({
      provider: "openrouter",
      model: "openrouter/free",
      messages: [{ role: "user", content: "hello" }]
    });
    const second = createCacheKey({
      provider: "openrouter",
      model: "openrouter/free",
      messages: [{ role: "user", content: "hello" }]
    });

    expect(first).toBe(second);
  });

  it("stores and resolves chat responses in memory", async () => {
    const controller = createLlmCacheController<{ text: string }>({
      backend: "memory",
      ttlMs: 60_000
    });
    const request = {
      provider: "google",
      model: "gemini-2.5-flash",
      messages: [{ role: "user", content: "hello" }]
    };

    await controller.set(request, { text: "cached" });
    const resolved = await controller.get(request);

    expect(resolved?.response).toEqual({ text: "cached" });
    expect(controller.status().backend).toBe("memory");
  });

  it("stores and resolves chat responses in a file backend", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mroute-cache-"));
    tempDirs.push(dir);

    const controller = createLlmCacheController<{ text: string }>({
      backend: "file",
      ttlMs: 60_000,
      filePath: join(dir, "chat-cache.json")
    });
    const request = {
      provider: "groq",
      model: "qwen/qwen3-32b",
      messages: [{ role: "user", content: "hello file" }]
    };

    await controller.set(request, { text: "disk-cached" });
    const resolved = await controller.get(request);

    expect(resolved?.response).toEqual({ text: "disk-cached" });
    expect(controller.status().backend).toBe("file");
  });

  it("describes the LMCache bridge profile", () => {
    const bridge = createLmcacheBridge({
      kind: "lmcache",
      engine: "vllm",
      mode: "kv-offload",
      endpoint: "http://127.0.0.1:8000"
    });

    expect(bridge.enabled).toBe(true);
    expect(bridge.summary).toContain("vllm");
  });
});
