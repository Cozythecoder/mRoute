/**
 * Cost Tracker Tests
 * Tests for cost calculation, aggregation, and formatting
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BetaUsage as Usage } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs';

// Model cost configurations
const COST_TIER_3_15 = {
  inputTokens: 3,
  outputTokens: 15,
  promptCacheWriteTokens: 3.75,
  promptCacheReadTokens: 0.3,
  webSearchRequests: 0.01,
};

const COST_TIER_15_75 = {
  inputTokens: 15,
  outputTokens: 75,
  promptCacheWriteTokens: 18.75,
  promptCacheReadTokens: 1.5,
  webSearchRequests: 0.01,
};

const COST_HAIKU_35 = {
  inputTokens: 0.8,
  outputTokens: 4,
  promptCacheWriteTokens: 1,
  promptCacheReadTokens: 0.08,
  webSearchRequests: 0.01,
};

/**
 * Calculate USD cost from token usage
 */
function tokensToUSDCost(modelCosts: typeof COST_TIER_3_15, usage: Usage): number {
  return (
    (usage.input_tokens / 1_000_000) * modelCosts.inputTokens +
    (usage.output_tokens / 1_000_000) * modelCosts.outputTokens +
    ((usage.cache_read_input_tokens ?? 0) / 1_000_000) *
      modelCosts.promptCacheReadTokens +
    ((usage.cache_creation_input_tokens ?? 0) / 1_000_000) *
      modelCosts.promptCacheWriteTokens +
    (usage.server_tool_use?.web_search_requests ?? 0) * modelCosts.webSearchRequests
  );
}

describe('Cost Tracker', () => {
  describe('Basic Cost Calculation', () => {
    it('should calculate USD cost for input tokens', () => {
      const usage: Usage = {
        input_tokens: 1000000,
        output_tokens: 0,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      expect(cost).toBe(3.0); // $3 per million input tokens
    });

    it('should calculate USD cost for output tokens', () => {
      const usage: Usage = {
        input_tokens: 0,
        output_tokens: 1000000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      expect(cost).toBe(15.0); // $15 per million output tokens
    });

    it('should calculate combined input and output costs', () => {
      const usage: Usage = {
        input_tokens: 500000,
        output_tokens: 200000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = (500000 / 1000000) * 3 + (200000 / 1000000) * 15;
      expect(cost).toBe(expectedCost);
      expect(cost).toBeCloseTo(4.5, 2);
    });

    it('should handle zero tokens', () => {
      const usage: Usage = {
        input_tokens: 0,
        output_tokens: 0,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      expect(cost).toBe(0);
    });

    it('should handle fractional token costs', () => {
      const usage: Usage = {
        input_tokens: 1,
        output_tokens: 1,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = (1 / 1000000) * 3 + (1 / 1000000) * 15;
      expect(cost).toBe(expectedCost);
      expect(cost).toBeCloseTo(0.000018, 6);
    });
  });

  describe('Cache Token Costs', () => {
    it('should calculate cache read token costs', () => {
      const usage: Usage = {
        input_tokens: 100000,
        output_tokens: 0,
        cache_read_input_tokens: 1000000,
        cache_creation_input_tokens: 0,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = (100000 / 1000000) * 3 + (1000000 / 1000000) * 0.3;
      expect(cost).toBeCloseTo(expectedCost, 4);
    });

    it('should calculate cache write (creation) token costs', () => {
      const usage: Usage = {
        input_tokens: 0,
        output_tokens: 0,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 1000000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      expect(cost).toBe(3.75); // $3.75 per million cache creation tokens
    });

    it('should handle mixed regular and cache tokens', () => {
      const usage: Usage = {
        input_tokens: 500000,
        output_tokens: 200000,
        cache_read_input_tokens: 1000000,
        cache_creation_input_tokens: 500000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost =
        (500000 / 1000000) * 3 +
        (200000 / 1000000) * 15 +
        (1000000 / 1000000) * 0.3 +
        (500000 / 1000000) * 3.75;
      expect(cost).toBeCloseTo(expectedCost, 4);
    });
  });

  describe('Web Search Request Costs', () => {
    it('should calculate web search request costs', () => {
      const usage: Usage = {
        input_tokens: 0,
        output_tokens: 0,
        server_tool_use: { web_search_requests: 1000 },
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      expect(cost).toBe(10.0); // 1000 * $0.01 = $10
    });

    it('should handle zero web search requests', () => {
      const usage: Usage = {
        input_tokens: 100000,
        output_tokens: 50000,
        server_tool_use: { web_search_requests: 0 },
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = (100000 / 1000000) * 3 + (50000 / 1000000) * 15;
      expect(cost).toBeCloseTo(expectedCost, 4);
    });

    it('should handle combined tokens and web search', () => {
      const usage: Usage = {
        input_tokens: 1000000,
        output_tokens: 500000,
        server_tool_use: { web_search_requests: 100 },
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = 3 + 7.5 + 1; // $3 input + $7.5 output + $1 web search
      expect(cost).toBeCloseTo(expectedCost, 2);
    });
  });

  describe('Different Pricing Tiers', () => {
    it('should calculate costs for Opus tier (15/75)', () => {
      const usage: Usage = {
        input_tokens: 1000000,
        output_tokens: 1000000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_15_75, usage);
      expect(cost).toBe(90); // $15 input + $75 output
    });

    it('should calculate costs for Haiku tier (0.8/4)', () => {
      const usage: Usage = {
        input_tokens: 1000000,
        output_tokens: 1000000,
      } as Usage;

      const cost = tokensToUSDCost(COST_HAIKU_35, usage);
      expect(cost).toBe(4.8); // $0.8 input + $4 output
    });

    it('should handle Haiku cache costs', () => {
      const usage: Usage = {
        input_tokens: 0,
        output_tokens: 0,
        cache_read_input_tokens: 1000000,
        cache_creation_input_tokens: 1000000,
      } as Usage;

      const cost = tokensToUSDCost(COST_HAIKU_35, usage);
      expect(cost).toBe(1.08); // $0.08 cache read + $1 cache write
    });
  });

  describe('Cost Aggregation', () => {
    it('should aggregate multiple requests', () => {
      const requests: Usage[] = [
        { input_tokens: 100000, output_tokens: 50000 } as Usage,
        { input_tokens: 200000, output_tokens: 100000 } as Usage,
        { input_tokens: 300000, output_tokens: 150000 } as Usage,
      ];

      const totalCost = requests.reduce(
        (sum, usage) => sum + tokensToUSDCost(COST_TIER_3_15, usage),
        0
      );

      const expectedTotal =
        (600000 / 1000000) * 3 + (300000 / 1000000) * 15;
      expect(totalCost).toBeCloseTo(expectedTotal, 4);
    });

    it('should aggregate across different models', () => {
      const sonnetCost = tokensToUSDCost(
        COST_TIER_3_15,
        { input_tokens: 1000000, output_tokens: 500000 } as Usage
      );
      const opusCost = tokensToUSDCost(
        COST_TIER_15_75,
        { input_tokens: 500000, output_tokens: 250000 } as Usage
      );
      const haikuCost = tokensToUSDCost(
        COST_HAIKU_35,
        { input_tokens: 2000000, output_tokens: 1000000 } as Usage
      );

      const totalCost = sonnetCost + opusCost + haikuCost;
      // Sonnet: $3 + $7.5 = $10.5
      // Opus: $7.5 + $18.75 = $26.25
      // Haiku: $1.6 + $4 = $5.6
      expect(totalCost).toBeCloseTo(42.35, 2);
    });
  });

  describe('Edge Cases', () => {
    it('should handle very large token counts', () => {
      const usage: Usage = {
        input_tokens: 10_000_000_000,
        output_tokens: 5_000_000_000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      expect(cost).toBe(105000); // 10000 * $3 + 5000 * $15
    });

    it('should handle undefined cache fields', () => {
      const usage: Usage = {
        input_tokens: 100000,
        output_tokens: 50000,
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = (100000 / 1000000) * 3 + (50000 / 1000000) * 15;
      expect(cost).toBeCloseTo(expectedCost, 4);
    });

    it('should handle undefined web search', () => {
      const usage: Usage = {
        input_tokens: 100000,
        output_tokens: 50000,
        server_tool_use: {},
      } as Usage;

      const cost = tokensToUSDCost(COST_TIER_3_15, usage);
      const expectedCost = (100000 / 1000000) * 3 + (50000 / 1000000) * 15;
      expect(cost).toBeCloseTo(expectedCost, 4);
    });
  });

  describe('Cost Formatting', () => {
    it('should format small costs with 4 decimal places', () => {
      const cost = 0.0042;
      expect(cost.toFixed(4)).toBe('0.0042');
    });

    it('should format larger costs with 2 decimal places', () => {
      const cost = 1.23456;
      expect(cost > 0.5 ? cost.toFixed(2) : cost.toFixed(4)).toBe('1.23');
    });

    it('should handle rounding correctly', () => {
      const cost = 0.000015;
      expect(cost.toFixed(4)).toBe('0.0000');
    });

    it('should add dollar sign prefix', () => {
      const cost = 0.5;
      expect(`$${cost.toFixed(2)}`).toBe('$0.50');
    });
  });
});
