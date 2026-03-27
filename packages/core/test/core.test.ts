import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  constants,
  getCatalogModels,
  getCatalogProviders,
  createMRouteConfigTemplate,
  getFreeModels,
  getModels,
  isModelFree,
  normalizeModel,
  pickBestModel,
  readMRouteConfig,
  refreshCache,
  type RawOpenRouterModel
} from "../src/index";

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json"
    }
  });
}

const sampleModels: RawOpenRouterModel[] = [
  {
    id: "paid/model",
    name: "Paid Model",
    pricing: {
      prompt: "0.1",
      completion: "0.2"
    },
    context_length: 8192,
    architecture: {
      input_modalities: ["text"],
      output_modalities: ["text"]
    },
    supported_parameters: ["temperature"]
  },
  {
    id: "vision/free-model:free",
    name: "Vision Free",
    pricing: {
      prompt: "0",
      completion: "0"
    },
    context_length: 65536,
    architecture: {
      input_modalities: ["text", "image"],
      output_modalities: ["text"]
    },
    supported_parameters: ["tools", "temperature"]
  },
  {
    id: constants.ROUTER_FALLBACK_ID,
    name: "Fallback",
    pricing: {
      prompt: "0",
      completion: "0"
    },
    context_length: 200000,
    architecture: {
      input_modalities: ["text", "image"],
      output_modalities: ["text"]
    },
    supported_parameters: ["tools"]
  },
  {
    id: "text/free-zero-pricing",
    name: "Text Free",
    pricing: {
      prompt: "0.000000",
      completion: "0"
    },
    context_length: 262144,
    architecture: {
      input_modalities: ["text"],
      output_modalities: ["text"]
    },
    supported_parameters: ["tools", "temperature"]
  }
];
const paidModel = sampleModels[0]!;
const visionFreeModel = sampleModels[1]!;
const routerFallbackModel = sampleModels[2]!;
const textFreeModel = sampleModels[3]!;

describe("@mroute/core", () => {
  const fetchImpl = vi.fn(async () => createJsonResponse({ data: sampleModels }));
  const tempDirs: string[] = [];

  afterEach(async () => {
    fetchImpl.mockClear();

    await Promise.all(
      tempDirs.splice(0).map(async (dir) => {
        await rm(dir, { recursive: true, force: true });
      })
    );
  });

  it("normalizes OpenRouter models into a stable shape", () => {
    const normalized = normalizeModel(visionFreeModel);

    expect(normalized).toMatchObject({
      id: "vision/free-model:free",
      contextLength: 65536,
      inputModalities: ["text", "image"],
      outputModalities: ["text"],
      supportedParameters: ["tools", "temperature"],
      isFree: true
    });
  });

  it("detects free models using pricing, suffix, and router fallback rules", () => {
    expect(isModelFree(normalizeModel(visionFreeModel))).toBe(true);
    expect(isModelFree(normalizeModel(routerFallbackModel))).toBe(true);
    expect(isModelFree(normalizeModel(textFreeModel))).toBe(true);
    expect(isModelFree(normalizeModel(paidModel))).toBe(false);
  });

  it("filters free models from the fetched model list", async () => {
    const models = await getFreeModels({ fetchImpl, forceRefresh: true });

    expect(models.map((model) => model.id)).toEqual([
      "vision/free-model:free",
      constants.ROUTER_FALLBACK_ID,
      "text/free-zero-pricing"
    ]);
  });

  it("picks the best free text model before the router fallback", async () => {
    const best = await pickBestModel(
      {
        modality: "text",
        tools: true,
        minContext: 32000
      },
      {
        fetchImpl,
        forceRefresh: true
      }
    );

    expect(best?.id).toBe("text/free-zero-pricing");
  });

  it("uses the router fallback when no explicit free model satisfies the filters", async () => {
    const best = await pickBestModel(
      {
        modality: "vision",
        tools: true,
        minContext: 150000
      },
      {
        fetchImpl,
        forceRefresh: true
      }
    );

    expect(best?.id).toBe(constants.ROUTER_FALLBACK_ID);
  });

  it("restores models from the optional file cache when it is still fresh", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "mroute-core-"));
    const filePath = join(tempDir, "models-cache.json");
    tempDirs.push(tempDir);

    const firstFetch = await getModels({
      fetchImpl,
      forceRefresh: true,
      cache: {
        filePath
      }
    });

    fetchImpl.mockImplementation(async () => {
      throw new Error("network should not be called");
    });

    const secondFetch = await getModels({
      fetchImpl,
      cache: {
        filePath
      }
    });

    expect(secondFetch).toEqual(firstFetch);
  });

  it("refreshes the cache when explicitly requested", async () => {
    const firstFetchImpl = vi.fn(async () => createJsonResponse({ data: [sampleModels[0]] }));
    const secondFetchImpl = vi.fn(async () => createJsonResponse({ data: [textFreeModel] }));

    const initial = await getModels({
      fetchImpl: firstFetchImpl,
      forceRefresh: true
    });
    const refreshed = await refreshCache({
      fetchImpl: secondFetchImpl
    });

    expect(initial[0]?.id).toBe("paid/model");
    expect(refreshed[0]?.id).toBe("text/free-zero-pricing");
  });

  it("creates and reads an mRoute config file", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "mroute-config-"));
    const filePath = join(tempDir, "mroute.json");
    tempDirs.push(tempDir);

    const template = createMRouteConfigTemplate();
    await writeFile(filePath, `${JSON.stringify(template, null, 2)}\n`, "utf8");

    const loaded = await readMRouteConfig(filePath);

    expect(loaded?.model).toBe("google/gemini-2.5-flash");
  });

  it("imports the Models.dev catalog and preserves free-tier overrides for known providers", async () => {
    const catalogFetch = vi.fn(async () =>
      createJsonResponse({
        google: {
          id: "google",
          env: ["GEMINI_API_KEY"],
          name: "Google",
          doc: "https://ai.google.dev/gemini-api/docs/pricing",
          models: {
            "gemini-2.5-flash": {
              id: "gemini-2.5-flash",
              name: "Gemini 2.5 Flash",
              tool_call: true,
              modalities: {
                input: ["text", "image"],
                output: ["text"]
              },
              limit: {
                context: 1048576,
                output: 65536
              },
              cost: {
                input: 0.15,
                output: 0.6
              }
            }
          }
        },
        "github-models": {
          id: "github-models",
          env: ["GITHUB_TOKEN"],
          npm: "@ai-sdk/openai-compatible",
          api: "https://models.github.ai/inference",
          name: "GitHub Models",
          doc: "https://docs.github.com/en/github-models",
          models: {
            "mistral-ai/ministral-3b": {
              id: "mistral-ai/ministral-3b",
              name: "Ministral 3B",
              tool_call: true,
              modalities: {
                input: ["text"],
                output: ["text"]
              },
              limit: {
                context: 128000,
                output: 8192
              },
              cost: {
                input: 0,
                output: 0
              }
            }
          }
        }
      })
    );

    const providers = await getCatalogProviders({
      fetchImpl: catalogFetch,
      forceRefresh: true,
      executableOnly: true
    });
    const googleModels = await getCatalogModels({
      fetchImpl: catalogFetch,
      forceRefresh: true,
      provider: "google-ai-studio",
      freeOnly: true,
      executableOnly: true
    });

    expect(providers.some((provider) => provider.modelsDevProviderId === "github-models")).toBe(true);
    expect(googleModels[0]?.routeId).toBe("google/gemini-2.5-flash");
    expect(googleModels[0]?.isFree).toBe(true);
  });
});
