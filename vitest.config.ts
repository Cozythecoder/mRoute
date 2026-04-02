import { resolve } from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@mroute/core": resolve(__dirname, "packages/core/src/index.ts"),
      "@mroute/core/search": resolve(__dirname, "packages/core/src/search/index.ts"),
      "@mroute/adapter-contracts": resolve(__dirname, "packages/adapter-contracts/src/index.ts"),
      "@mroute/llm-cache": resolve(__dirname, "packages/llm-cache/src/index.ts"),
      "@mroute/scenario-engine": resolve(__dirname, "packages/scenario-engine/src/index.ts"),
      "@mroute/api": resolve(__dirname, "apps/api/src/index.ts"),
      "@mroute/mcp": resolve(__dirname, "packages/mcp/src/index.ts"),
      mroute: resolve(__dirname, "packages/sdk-node/src/index.ts")
    }
  }
});
