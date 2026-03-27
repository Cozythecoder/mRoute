import { describe, expect, it, vi } from "vitest";

import { createAdapterContext } from "../src/index";

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json"
    }
  });
}

describe("@mroute/adapter-contracts", () => {
  const fetchImpl = vi.fn(async () =>
    createJsonResponse({
      data: [
        {
          id: "mroute/text-free:free",
          name: "Text Free",
          pricing: { prompt: "0", completion: "0" },
          context_length: 32000,
          architecture: {
            input_modalities: ["text"],
            output_modalities: ["text"]
          },
          supported_parameters: ["tools"]
        },
        {
          id: "mroute/paid-model",
          name: "Paid",
          pricing: { prompt: "0.1", completion: "0.1" },
          context_length: 32000,
          architecture: {
            input_modalities: ["text"],
            output_modalities: ["text"]
          },
          supported_parameters: []
        }
      ]
    })
  );

  it("provides a transport-neutral adapter context backed by the core engine", async () => {
    const context = createAdapterContext({
      metadata: {
        name: "test-adapter",
        version: "0.1.0",
        capabilities: {
          cli: true
        }
      },
      defaults: {
        fetchImpl
      }
    });

    const freeModels = await context.getFreeModels({ forceRefresh: true });
    const picked = await context.pickModel(
      { modality: "text", tools: true },
      { forceRefresh: true }
    );

    expect(context.metadata.name).toBe("test-adapter");
    expect(freeModels).toHaveLength(1);
    expect(picked?.id).toBe("mroute/text-free:free");
  });

  it("rejects explicit models that are not free", async () => {
    const context = createAdapterContext({
      metadata: {
        name: "test-adapter",
        version: "0.1.0"
      },
      defaults: {
        fetchImpl
      }
    });

    await expect(
      context.assertFreeModel("mroute/paid-model", {
        forceRefresh: true
      })
    ).rejects.toThrow('Model "mroute/paid-model" is not classified as free by mRoute.');
  });
});
