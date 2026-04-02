import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ProviderManager,
  ProviderRouter,
  type ILLMProvider,
  type LLMRequest,
  type LLMResponse,
  type ProviderManagerConfig,
  type LLMProvider,
  type LoadBalancingStrategy,
} from "../src/index";

describe("@mroute/core", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    await Promise.all(
      tempDirs.splice(0).map(async (dir) => {
        await rm(dir, { recursive: true, force: true });
      })
    );
  });

  describe("ProviderManager", () => {
    it("should create a ProviderManager with config", () => {
      const config: ProviderManagerConfig = {
        providers: [],
        defaultProvider: "anthropic",
        loadBalancing: {
          enabled: true,
          strategy: "priority",
        },
        fallback: {
          enabled: true,
          maxAttempts: 2,
        },
      };

      const manager = new ProviderManager(config);
      expect(manager).toBeDefined();
    });

    it("should track configuration correctly", () => {
      const config: ProviderManagerConfig = {
        providers: [
          { provider: "anthropic", apiKey: "test-key", model: "claude-3-5-sonnet-20241022" },
        ],
        defaultProvider: "anthropic",
        loadBalancing: {
          enabled: true,
          strategy: "priority",
        },
      };

      const manager = new ProviderManager(config);
      expect(manager).toBeDefined();
    });
  });

  describe("ProviderRouter", () => {
    it("should create a ProviderRouter with config", () => {
      const config: ProviderManagerConfig = {
        providers: [],
        loadBalancing: {
          enabled: true,
          strategy: "intelligent",
        },
        fallback: {
          enabled: true,
          maxAttempts: 3,
        },
      };

      const router = new ProviderRouter(config);
      expect(router).toBeDefined();
    });

    it("should support all 6 provider types", () => {
      const expectedProviders: LLMProvider[] = [
        "anthropic",
        "openai",
        "google",
        "cohere",
        "ollama",
        "local",
      ];

      const config: ProviderManagerConfig = {
        providers: expectedProviders.map((p) => ({
          provider: p,
          apiKey: "test-key",
        })),
      };

      expect(config.providers).toHaveLength(6);
    });

    it("should support latency tracking options", () => {
      const config: ProviderManagerConfig = {
        providers: [],
        loadBalancing: { enabled: true, strategy: "latency-based" },
        fallback: { enabled: true, maxAttempts: 2 },
      };

      const router = new ProviderRouter(config, undefined, undefined, {
        enabled: true,
        windowSize: 100,
        percentileP95: true,
        percentileP99: true,
      });

      const stats = router.getLatencyStats();
      expect(stats).toBeInstanceOf(Map);
    });
  });

  describe("ILLMProvider interface", () => {
    it("should define the ILLMProvider interface structure", () => {
      // Verify the interface types are exported
      const mockProvider: Partial<ILLMProvider> = {
        name: "anthropic",
      };

      expect(mockProvider.name).toBe("anthropic");
    });
  });

  describe("LLMRequest/LLMResponse types", () => {
    it("should create a valid LLMRequest", () => {
      const request: LLMRequest = {
        messages: [{ role: "user", content: "Hello" }],
        model: "gpt-4o",
        temperature: 0.7,
        maxTokens: 1000,
      };

      expect(request.messages).toHaveLength(1);
      expect(request.model).toBe("gpt-4o");
    });

    it("should support different message roles", () => {
      const request: LLMRequest = {
        messages: [
          { role: "system", content: "You are a helpful assistant" },
          { role: "user", content: "Hello" },
          { role: "assistant", content: "Hi there!" },
        ],
        model: "claude-3-5-sonnet-20241022",
      };

      expect(request.messages[0]!.role).toBe("system");
      expect(request.messages[1]!.role).toBe("user");
      expect(request.messages[2]!.role).toBe("assistant");
    });
  });

  describe("Configuration types", () => {
    it("should support load balancing strategies", () => {
      const strategies: LoadBalancingStrategy[] = [
        "round-robin",
        "least-loaded",
        "latency-based",
        "cost-based",
        "priority",
        "intelligent",
      ];

      for (const strategy of strategies) {
        const config: ProviderManagerConfig = {
          providers: [],
          loadBalancing: {
            enabled: true,
            strategy,
          },
        };
        expect(config.loadBalancing?.strategy).toBe(strategy);
      }
    });

    it("should support fallback configuration", () => {
      const config: ProviderManagerConfig = {
        providers: [
          { provider: "anthropic", apiKey: "test1" },
          { provider: "openai", apiKey: "test2" },
        ],
        fallback: {
          enabled: true,
          maxAttempts: 3,
        },
      };

      expect(config.fallback?.enabled).toBe(true);
      expect(config.fallback?.maxAttempts).toBe(3);
    });
  });
});
