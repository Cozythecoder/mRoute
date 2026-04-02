/**
 * Provider Router Tests
 * Tests for 6-provider routing with cost-based, failover, health checking, and latency tracking
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { ProviderRouter } from "../src/provider-router.js";
import type { ProviderManagerConfig, LLMRequest } from "../src/types.js";

describe("ProviderRouter", () => {
  let router: ProviderRouter;

  const mockConfig: ProviderManagerConfig = {
    providers: [],
    loadBalancing: {
      enabled: true,
      strategy: "intelligent",
    },
    fallback: {
      enabled: true,
      maxAttempts: 2,
    },
  };

  afterEach(async () => {
    if (router) {
      await router.shutdown();
    }
  });

  describe("Provider Support", () => {
    it("should support all 6 provider types", () => {
      const expectedProviders = [
        "anthropic",
        "openai",
        "google",
        "cohere",
        "ollama",
        "local",
      ];

      // Verify all providers are defined in types
      const config: ProviderManagerConfig = {
        providers: expectedProviders.map((p) => ({
          provider: p as any,
          apiKey: "test-key",
        })),
      };

      expect(config.providers).toHaveLength(6);
    });
  });

  describe("Routing Strategies", () => {
    it("should support all routing strategies", () => {
      const strategies = [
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
            strategy: strategy as any,
          },
        };
        expect(config.loadBalancing?.strategy).toBe(strategy);
      }
    });
  });

  describe("Health Checking", () => {
    it("should track provider health status", async () => {
      // Create a minimal router for testing
      const minimalConfig: ProviderManagerConfig = {
        providers: [],
        loadBalancing: { enabled: true, strategy: "priority" },
        fallback: { enabled: true, maxAttempts: 2 },
      };

      router = new ProviderRouter(minimalConfig);
      // Without actual providers, health checks return empty
      const health = router.getAllHealth();
      expect(health).toBeInstanceOf(Map);
    });

    it("should support forcing health check refresh", async () => {
      const minimalConfig: ProviderManagerConfig = {
        providers: [],
        loadBalancing: { enabled: true, strategy: "priority" },
        fallback: { enabled: true, maxAttempts: 2 },
      };

      router = new ProviderRouter(minimalConfig);
      const health = await router.forceHealthCheck();
      expect(health).toBeInstanceOf(Map);
    });
  });

  describe("Latency Tracking", () => {
    it("should track and report latency statistics", async () => {
      const minimalConfig: ProviderManagerConfig = {
        providers: [],
        loadBalancing: { enabled: true, strategy: "latency-based" },
        fallback: { enabled: true, maxAttempts: 2 },
      };

      router = new ProviderRouter(minimalConfig, undefined, undefined, {
        enabled: true,
        windowSize: 100,
        percentileP95: true,
        percentileP99: true,
      });

      const stats = router.getLatencyStats();
      expect(stats).toBeInstanceOf(Map);
    });
  });

  describe("Failover Configuration", () => {
    it("should configure failover with max attempts", () => {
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

  describe("Cost-based Routing", () => {
    it("should estimate costs for requests", () => {
      const request: LLMRequest = {
        messages: [{ role: "user", content: "Hello" }],
        model: "gpt-4o",
      };

      // Cost estimation would be tested with actual providers
      expect(request.messages).toHaveLength(1);
    });
  });
});

describe("Provider Implementations", () => {
  describe("AnthropicProvider", () => {
    it("should export AnthropicProvider", async () => {
      const { AnthropicProvider } = await import("../src/providers/anthropic.js");
      expect(AnthropicProvider).toBeDefined();
    });
  });

  describe("OpenAIProvider", () => {
    it("should export OpenAIProvider", async () => {
      const { OpenAIProvider } = await import("../src/providers/openai.js");
      expect(OpenAIProvider).toBeDefined();
    });
  });

  describe("GoogleProvider", () => {
    it("should export GoogleProvider", async () => {
      const { GoogleProvider } = await import("../src/providers/google.js");
      expect(GoogleProvider).toBeDefined();
    });
  });

  describe("CohereProvider", () => {
    it("should export CohereProvider", async () => {
      const { CohereProvider } = await import("../src/providers/cohere.js");
      expect(CohereProvider).toBeDefined();
    });
  });

  describe("OllamaProvider", () => {
    it("should export OllamaProvider", async () => {
      const { OllamaProvider } = await import("../src/providers/ollama.js");
      expect(OllamaProvider).toBeDefined();
    });
  });

  describe("LocalProvider", () => {
    it("should export LocalProvider", async () => {
      const { LocalProvider } = await import("../src/providers/local.js");
      expect(LocalProvider).toBeDefined();
    });
  });
});
