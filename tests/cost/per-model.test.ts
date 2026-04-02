/**
 * Per-Model Cost Tracking Tests
 * Tests for tracking costs by individual model
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  costUSD: number;
  requestCount: number;
}

interface ModelCostTracker {
  models: Map<string, ModelUsage>;
  recordUsage(model: string, usage: Partial<ModelUsage>): void;
  getUsage(model: string): ModelUsage | undefined;
  getAllUsage(): Record<string, ModelUsage>;
  getTotalCost(): number;
  getMostExpensiveModel(): { model: string; cost: number } | null;
  getCheapestModel(): { model: string; cost: number } | null;
  reset(): void;
}

function createModelCostTracker(): ModelCostTracker {
  const models = new Map<string, ModelUsage>();

  return {
    models,

    recordUsage(model: string, usage: Partial<ModelUsage>): void {
      const existing = models.get(model) || {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadInputTokens: 0,
        cacheCreationInputTokens: 0,
        webSearchRequests: 0,
        costUSD: 0,
        requestCount: 0,
      };

      models.set(model, {
        inputTokens: existing.inputTokens + (usage.inputTokens || 0),
        outputTokens: existing.outputTokens + (usage.outputTokens || 0),
        cacheReadInputTokens: existing.cacheReadInputTokens + (usage.cacheReadInputTokens || 0),
        cacheCreationInputTokens: existing.cacheCreationInputTokens + (usage.cacheCreationInputTokens || 0),
        webSearchRequests: existing.webSearchRequests + (usage.webSearchRequests || 0),
        costUSD: existing.costUSD + (usage.costUSD || 0),
        requestCount: existing.requestCount + (usage.requestCount || 1),
      });
    },

    getUsage(model: string): ModelUsage | undefined {
      return models.get(model);
    },

    getAllUsage(): Record<string, ModelUsage> {
      return Object.fromEntries(models);
    },

    getTotalCost(): number {
      let total = 0;
      for (const usage of models.values()) {
        total += usage.costUSD;
      }
      return total;
    },

    getMostExpensiveModel(): { model: string; cost: number } | null {
      let maxCost = -Infinity;
      let maxModel = '';

      for (const [model, usage] of models) {
        if (usage.costUSD > maxCost) {
          maxCost = usage.costUSD;
          maxModel = model;
        }
      }

      return maxModel ? { model: maxModel, cost: maxCost } : null;
    },

    getCheapestModel(): { model: string; cost: number } | null {
      let minCost = Infinity;
      let minModel = '';

      for (const [model, usage] of models) {
        if (usage.costUSD < minCost) {
          minCost = usage.costUSD;
          minModel = model;
        }
      }

      return minModel ? { model: minModel, cost: minCost } : null;
    },

    reset(): void {
      models.clear();
    },
  };
}

describe('Per-Model Cost Tracking', () => {
  let tracker: ModelCostTracker;

  beforeEach(() => {
    tracker = createModelCostTracker();
  });

  describe('Single Model Tracking', () => {
    it('should record usage for a single model', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        outputTokens: 500,
        costUSD: 0.01,
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage).toBeDefined();
      expect(usage?.inputTokens).toBe(1000);
      expect(usage?.outputTokens).toBe(500);
      expect(usage?.costUSD).toBe(0.01);
    });

    it('should accumulate usage for same model', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        outputTokens: 500,
        costUSD: 0.01,
      });

      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 2000,
        outputTokens: 1000,
        costUSD: 0.02,
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.inputTokens).toBe(3000);
      expect(usage?.outputTokens).toBe(1500);
      expect(usage?.costUSD).toBe(0.03);
      expect(usage?.requestCount).toBe(2);
    });
  });

  describe('Multiple Model Tracking', () => {
    it('should track multiple models separately', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        costUSD: 0.01,
      });

      tracker.recordUsage('claude-3-opus', {
        inputTokens: 500,
        costUSD: 0.02,
      });

      tracker.recordUsage('gpt-4o', {
        inputTokens: 2000,
        costUSD: 0.015,
      });

      expect(tracker.getUsage('claude-3-5-sonnet')?.costUSD).toBe(0.01);
      expect(tracker.getUsage('claude-3-opus')?.costUSD).toBe(0.02);
      expect(tracker.getUsage('gpt-4o')?.costUSD).toBe(0.015);
    });

    it('should return all usage', () => {
      tracker.recordUsage('model-a', { costUSD: 0.01 });
      tracker.recordUsage('model-b', { costUSD: 0.02 });

      const allUsage = tracker.getAllUsage();
      expect(Object.keys(allUsage)).toHaveLength(2);
      expect(allUsage['model-a'].costUSD).toBe(0.01);
      expect(allUsage['model-b'].costUSD).toBe(0.02);
    });
  });

  describe('Cache Token Tracking', () => {
    it('should track cache read tokens per model', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        cacheReadInputTokens: 5000,
        costUSD: 0.02,
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.cacheReadInputTokens).toBe(5000);
    });

    it('should track cache creation tokens per model', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        cacheCreationInputTokens: 2000,
        costUSD: 0.015,
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.cacheCreationInputTokens).toBe(2000);
    });

    it('should accumulate all cache types', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        outputTokens: 500,
        cacheReadInputTokens: 2000,
        cacheCreationInputTokens: 1000,
        costUSD: 0.025,
      });

      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 500,
        outputTokens: 250,
        cacheReadInputTokens: 1000,
        cacheCreationInputTokens: 500,
        costUSD: 0.012,
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.inputTokens).toBe(1500);
      expect(usage?.outputTokens).toBe(750);
      expect(usage?.cacheReadInputTokens).toBe(3000);
      expect(usage?.cacheCreationInputTokens).toBe(1500);
    });
  });

  describe('Web Search Request Tracking', () => {
    it('should track web search requests per model', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        webSearchRequests: 5,
        costUSD: 0.055, // $0.01 per request
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.webSearchRequests).toBe(5);
    });

    it('should accumulate web search requests', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        webSearchRequests: 10,
        costUSD: 0.1,
      });

      tracker.recordUsage('claude-3-5-sonnet', {
        webSearchRequests: 5,
        costUSD: 0.05,
      });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.webSearchRequests).toBe(15);
    });
  });

  describe('Cost Aggregation', () => {
    it('should calculate total cost across all models', () => {
      tracker.recordUsage('claude-3-5-sonnet', { costUSD: 0.5 });
      tracker.recordUsage('claude-3-opus', { costUSD: 1.0 });
      tracker.recordUsage('gpt-4o', { costUSD: 0.75 });

      expect(tracker.getTotalCost()).toBe(2.25);
    });

    it('should return 0 for empty tracker', () => {
      expect(tracker.getTotalCost()).toBe(0);
    });
  });

  describe('Cost Analysis', () => {
    it('should identify most expensive model', () => {
      tracker.recordUsage('cheap-model', { costUSD: 0.1 });
      tracker.recordUsage('expensive-model', { costUSD: 1.5 });
      tracker.recordUsage('mid-model', { costUSD: 0.5 });

      const mostExpensive = tracker.getMostExpensiveModel();
      expect(mostExpensive?.model).toBe('expensive-model');
      expect(mostExpensive?.cost).toBe(1.5);
    });

    it('should identify cheapest model', () => {
      tracker.recordUsage('cheap-model', { costUSD: 0.1 });
      tracker.recordUsage('expensive-model', { costUSD: 1.5 });
      tracker.recordUsage('mid-model', { costUSD: 0.5 });

      const cheapest = tracker.getCheapestModel();
      expect(cheapest?.model).toBe('cheap-model');
      expect(cheapest?.cost).toBe(0.1);
    });

    it('should return null for empty tracker', () => {
      expect(tracker.getMostExpensiveModel()).toBeNull();
      expect(tracker.getCheapestModel()).toBeNull();
    });
  });

  describe('Request Counting', () => {
    it('should count requests per model', () => {
      tracker.recordUsage('claude-3-5-sonnet', { costUSD: 0.01, requestCount: 1 });
      tracker.recordUsage('claude-3-5-sonnet', { costUSD: 0.02, requestCount: 1 });
      tracker.recordUsage('claude-3-5-sonnet', { costUSD: 0.03, requestCount: 1 });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.requestCount).toBe(3);
    });

    it('should default request count to 1', () => {
      tracker.recordUsage('claude-3-5-sonnet', { costUSD: 0.01 });

      const usage = tracker.getUsage('claude-3-5-sonnet');
      expect(usage?.requestCount).toBe(1);
    });
  });

  describe('Reset Functionality', () => {
    it('should clear all tracked data', () => {
      tracker.recordUsage('model-a', { costUSD: 0.1 });
      tracker.recordUsage('model-b', { costUSD: 0.2 });

      tracker.reset();

      expect(tracker.getUsage('model-a')).toBeUndefined();
      expect(tracker.getUsage('model-b')).toBeUndefined();
      expect(tracker.getTotalCost()).toBe(0);
    });
  });

  describe('Model Comparison', () => {
    it('should compare costs between models', () => {
      // Simulate same request to different models
      const sonnetCost = 0.015; // $3/MTok input + $15/MTok output for 1000/500 tokens
      const opusCost = 0.075; // $15/MTok input + $75/MTok output for 1000/500 tokens

      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 1000,
        outputTokens: 500,
        costUSD: sonnetCost,
      });

      tracker.recordUsage('claude-3-opus', {
        inputTokens: 1000,
        outputTokens: 500,
        costUSD: opusCost,
      });

      expect(opusCost / sonnetCost).toBe(5); // Opus is 5x more expensive
    });

    it('should track cost efficiency per model', () => {
      tracker.recordUsage('claude-3-5-sonnet', {
        inputTokens: 10000,
        outputTokens: 5000,
        costUSD: 0.15,
      });

      tracker.recordUsage('gpt-4o', {
        inputTokens: 10000,
        outputTokens: 5000,
        costUSD: 0.175,
      });

      const sonnetUsage = tracker.getUsage('claude-3-5-sonnet')!;
      const gpt4Usage = tracker.getUsage('gpt-4o')!;

      // Cost per 1K tokens
      const sonnetEfficiency = sonnetUsage.costUSD / ((sonnetUsage.inputTokens + sonnetUsage.outputTokens) / 1000);
      const gpt4Efficiency = gpt4Usage.costUSD / ((gpt4Usage.inputTokens + gpt4Usage.outputTokens) / 1000);

      expect(sonnetEfficiency).toBeLessThan(gpt4Efficiency);
    });
  });

  describe('Edge Cases', () => {
    it('should handle models with no usage', () => {
      expect(tracker.getUsage('nonexistent-model')).toBeUndefined();
    });

    it('should handle zero cost usage', () => {
      tracker.recordUsage('free-model', {
        inputTokens: 1000,
        costUSD: 0,
      });

      const usage = tracker.getUsage('free-model');
      expect(usage?.costUSD).toBe(0);
    });

    it('should handle very small costs', () => {
      tracker.recordUsage('model', { costUSD: 0.000001 });

      const usage = tracker.getUsage('model');
      expect(usage?.costUSD).toBe(0.000001);
    });

    it('should handle many models', () => {
      for (let i = 0; i < 100; i++) {
        tracker.recordUsage(`model-${i}`, { costUSD: i * 0.01 });
      }

      expect(Object.keys(tracker.getAllUsage())).toHaveLength(100);
      expect(tracker.getTotalCost()).toBe(49.5); // Sum of 0.01 * (0 + 1 + ... + 99)
    });
  });
});
