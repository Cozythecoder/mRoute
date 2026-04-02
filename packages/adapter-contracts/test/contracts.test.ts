import { describe, expect, it } from "vitest";

import { createAdapterContext, assertFreeModelId } from "../src/index";

describe("@mroute/adapter-contracts", () => {
  it("provides a simplified adapter context", async () => {
    const context = createAdapterContext({
      metadata: {
        name: "test-adapter",
        version: "0.1.0",
        capabilities: {
          cli: true
        }
      }
    });

    expect(context.metadata.name).toBe("test-adapter");
    // listModels now returns empty array (deprecated API)
    const models = await context.listModels();
    expect(models).toHaveLength(0);
  });

  it("assertFreeModelId throws deprecation error", async () => {
    await expect(
      assertFreeModelId("mroute/paid-model")
    ).rejects.toThrow("Free model checking is no longer supported");
  });
});
