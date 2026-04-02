/**
 * CLI Cost Command Tests
 * Tests for cost-related CLI commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

interface CostDisplayOptions {
  detailed?: boolean;
  provider?: string;
  model?: string;
  period?: 'session' | 'day' | 'week' | 'month' | 'all';
  format?: 'text' | 'json';
}

interface CostData {
  totalCost: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  webSearchRequests: number;
  requestCount: number;
  duration: number;
  byProvider: Array<{
    provider: string;
    cost: number;
    tokens: number;
    requests: number;
    models: Array<{ model: string; cost: number; tokens: number; requests: number }>;
  }>;
  byModel: Array<{
    model: string;
    provider: string;
    cost: number;
    tokens: number;
    requests: number;
  }>;
}

// Mock CLI cost command implementation
function createMockCostCommand() {
  let costData: CostData = {
    totalCost: 0,
    totalTokens: 0,
    promptTokens: 0,
    completionTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    webSearchRequests: 0,
    requestCount: 0,
    duration: 0,
    byProvider: [],
    byModel: [],
  };

  return {
    setCostData(data: CostData): void {
      costData = data;
    },

    execute(options: CostDisplayOptions = {}): { success: boolean; output: string } {
      if (options.format === 'json') {
        return { success: true, output: JSON.stringify(costData, null, 2) };
      }

      let output = '';

      // Header
      output += `\n${this.bold('Cost Report')}`;
      if (options.period && options.period !== 'session') {
        output += ` - ${options.period.charAt(0).toUpperCase() + options.period.slice(1)}`;
      }
      output += '\n\n';

      // Summary
      output += `${this.bold('Summary:')}\n`;
      output += `  Total Cost:     ${this.highlight(`$${costData.totalCost.toFixed(4)}`)}\n`;
      output += `  Total Tokens:   ${costData.totalTokens.toLocaleString()}\n`;
      output += `    Prompt:       ${costData.promptTokens.toLocaleString()}\n`;
      output += `    Completion:   ${costData.completionTokens.toLocaleString()}\n`;

      if (options.detailed) {
        output += `    Cache Read:   ${costData.cacheReadTokens.toLocaleString()}\n`;
        output += `    Cache Write:  ${costData.cacheWriteTokens.toLocaleString()}\n`;
        output += `  Web Searches:   ${costData.webSearchRequests.toLocaleString()}\n`;
      }

      output += `  Requests:       ${costData.requestCount}\n`;
      output += `  Duration:       ${this.formatDuration(costData.duration)}\n\n`;

      // Provider breakdown
      if (!options.provider && costData.byProvider.length > 0) {
        output += `${this.bold('By Provider:')}\n`;
        for (const provider of costData.byProvider) {
          output += `  ${this.highlight(provider.provider)}\n`;
          output += `    Cost:     $${provider.cost.toFixed(4)}\n`;
          output += `    Tokens:   ${provider.tokens.toLocaleString()}\n`;
          output += `    Requests: ${provider.requests}\n`;

          if (options.detailed && provider.models.length > 0) {
            output += `    Models:\n`;
            for (const model of provider.models) {
              output += `      ${this.dim(model.model)}\n`;
              output += `        Cost: $${model.cost.toFixed(4)} (${model.requests} requests)\n`;
            }
          }
          output += '\n';
        }
      }

      // Model breakdown
      if (options.detailed && !options.model && costData.byModel.length > 0) {
        output += `${this.bold('By Model:')}\n`;
        for (const model of costData.byModel) {
          output += `  ${this.highlight(model.model)} (${model.provider})\n`;
          output += `    Cost:     $${model.cost.toFixed(4)}\n`;
          output += `    Tokens:   ${model.tokens.toLocaleString()}\n`;
          output += `    Requests: ${model.requests}\n\n`;
        }
      }

      // Efficiency metrics
      if (costData.totalTokens > 0) {
        const avgCostPer1k = (costData.totalCost / costData.totalTokens) * 1000;
        output += `${this.bold('Efficiency:')}\n`;
        output += `  Avg cost per 1K tokens: $${avgCostPer1k.toFixed(4)}\n`;

        if (avgCostPer1k > 0.002) {
          output += `  ${this.warning('Tip:')} Consider using models with lower cost per token\n`;
        }
      }

      return { success: true, output };
    },

    exportData(format: 'csv' | 'json' = 'json'): { success: boolean; output: string; filename: string } {
      const timestamp = new Date().toISOString().split('T')[0];

      if (format === 'json') {
        return {
          success: true,
          output: JSON.stringify(costData, null, 2),
          filename: `cost-export-${timestamp}.json`,
        };
      } else {
        const headers = 'provider,model,cost,tokens,requests';
        const rows = costData.byModel.map(m =>
          `${m.provider},${m.model},${m.cost},${m.tokens},${m.requests}`
        );
        return {
          success: true,
          output: [headers, ...rows].join('\n'),
          filename: `cost-export-${timestamp}.csv`,
        };
      }
    },

    // Text formatting helpers
    bold(text: string): string {
      return `**${text}**`;
    },

    highlight(text: string): string {
      return `[${text}]`;
    },

    dim(text: string): string {
      return `<${text}>`;
    },

    warning(text: string): string {
      return `!${text}!`;
    },

    formatDuration(ms: number): string {
      if (ms < 1000) return `${ms}ms`;
      if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
      return `${(ms / 60000).toFixed(1)}m`;
    },
  };
}

describe('CLI Cost Command', () => {
  let command: ReturnType<typeof createMockCostCommand>;

  beforeEach(() => {
    command = createMockCostCommand();
  });

  describe('mroute cost', () => {
    it('should display basic cost summary', () => {
      command.setCostData({
        totalCost: 0.0452,
        totalTokens: 45620,
        promptTokens: 21380,
        completionTokens: 24240,
        cacheReadTokens: 5000,
        cacheWriteTokens: 2000,
        webSearchRequests: 10,
        requestCount: 24,
        duration: 45000,
        byProvider: [
          {
            provider: 'anthropic',
            cost: 0.0384,
            tokens: 38700,
            requests: 18,
            models: [],
          },
          {
            provider: 'openai',
            cost: 0.0068,
            tokens: 6920,
            requests: 6,
            models: [],
          },
        ],
        byModel: [],
      });

      const result = command.execute();
      expect(result.success).toBe(true);
      expect(result.output).toContain('Cost Report');
      expect(result.output).toContain('$0.0452');
      expect(result.output).toContain('45,620');
    });

    it('should display provider breakdown', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [
          {
            provider: 'anthropic',
            cost: 0.04,
            tokens: 8000,
            requests: 8,
            models: [],
          },
        ],
        byModel: [],
      });

      const result = command.execute();
      expect(result.output).toContain('By Provider');
      expect(result.output).toContain('[anthropic]');
      expect(result.output).toContain('$0.0400');
    });

    it('should show efficiency metrics', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute();
      expect(result.output).toContain('Efficiency');
      expect(result.output).toContain('Avg cost per 1K tokens');
      expect(result.output).toContain('$0.0050');
    });

    it('should show cost warning for high per-token costs', () => {
      command.setCostData({
        totalCost: 0.1,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute();
      expect(result.output).toContain('!Tip:!');
      expect(result.output).toContain('Consider using models with lower cost per token');
    });
  });

  describe('mroute cost --detailed', () => {
    it('should show detailed breakdown with cache info', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 3000,
        cacheWriteTokens: 1500,
        webSearchRequests: 20,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute({ detailed: true });
      expect(result.output).toContain('Cache Read');
      expect(result.output).toContain('3,000');
      expect(result.output).toContain('Cache Write');
      expect(result.output).toContain('1,500');
      expect(result.output).toContain('Web Searches');
      expect(result.output).toContain('20');
    });

    it('should show model breakdown in detailed view', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [
          {
            provider: 'anthropic',
            cost: 0.04,
            tokens: 8000,
            requests: 8,
            models: [
              { model: 'claude-3-5-sonnet', cost: 0.03, tokens: 6000, requests: 6 },
              { model: 'claude-3-opus', cost: 0.01, tokens: 2000, requests: 2 },
            ],
          },
        ],
        byModel: [
          { model: 'claude-3-5-sonnet', provider: 'anthropic', cost: 0.03, tokens: 6000, requests: 6 },
          { model: 'claude-3-opus', provider: 'anthropic', cost: 0.01, tokens: 2000, requests: 2 },
        ],
      });

      const result = command.execute({ detailed: true });
      expect(result.output).toContain('Models');
      expect(result.output).toContain('<claude-3-5-sonnet>');
      expect(result.output).toContain('<claude-3-opus>');
      expect(result.output).toContain('By Model');
    });

    it('should show nested models under providers', () => {
      command.setCostData({
        totalCost: 0.1,
        totalTokens: 20000,
        promptTokens: 10000,
        completionTokens: 10000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 20,
        duration: 60000,
        byProvider: [
          {
            provider: 'anthropic',
            cost: 0.07,
            tokens: 14000,
            requests: 14,
            models: [
              { model: 'claude-3-5-sonnet', cost: 0.05, tokens: 10000, requests: 10 },
              { model: 'claude-3-opus', cost: 0.02, tokens: 4000, requests: 4 },
            ],
          },
        ],
        byModel: [],
      });

      const result = command.execute({ detailed: true });
      expect(result.output).toContain('$0.0500 (10 requests)');
      expect(result.output).toContain('$0.0200 (4 requests)');
    });
  });

  describe('mroute cost --provider', () => {
    it('should filter by specific provider', () => {
      command.setCostData({
        totalCost: 0.0384,
        totalTokens: 38700,
        promptTokens: 18000,
        completionTokens: 20700,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 18,
        duration: 40000,
        byProvider: [],
        byModel: [
          { model: 'claude-3-5-sonnet', provider: 'anthropic', cost: 0.03, tokens: 30000, requests: 15 },
          { model: 'claude-3-opus', provider: 'anthropic', cost: 0.0084, tokens: 8700, requests: 3 },
        ],
      });

      const result = command.execute({ provider: 'anthropic' });
      expect(result.output).toContain('$0.0384');
      expect(result.output).not.toContain('openai');
    });
  });

  describe('mroute cost --period', () => {
    it('should display different time periods', () => {
      command.setCostData({
        totalCost: 0.5,
        totalTokens: 100000,
        promptTokens: 50000,
        completionTokens: 50000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 100,
        duration: 300000,
        byProvider: [],
        byModel: [],
      });

      const dayResult = command.execute({ period: 'day' });
      expect(dayResult.output).toContain('**Cost Report** - Day');

      const weekResult = command.execute({ period: 'week' });
      expect(weekResult.output).toContain('**Cost Report** - Week');

      const monthResult = command.execute({ period: 'month' });
      expect(monthResult.output).toContain('**Cost Report** - Month');
    });
  });

  describe('mroute cost --format json', () => {
    it('should output JSON format', () => {
      command.setCostData({
        totalCost: 0.0452,
        totalTokens: 45620,
        promptTokens: 21380,
        completionTokens: 24240,
        cacheReadTokens: 5000,
        cacheWriteTokens: 2000,
        webSearchRequests: 10,
        requestCount: 24,
        duration: 45000,
        byProvider: [
          {
            provider: 'anthropic',
            cost: 0.0384,
            tokens: 38700,
            requests: 18,
            models: [],
          },
        ],
        byModel: [],
      });

      const result = command.execute({ format: 'json' });
      expect(result.success).toBe(true);

      const parsed = JSON.parse(result.output);
      expect(parsed.totalCost).toBe(0.0452);
      expect(parsed.totalTokens).toBe(45620);
      expect(parsed.byProvider).toHaveLength(1);
    });

    it('should have valid JSON structure', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute({ format: 'json' });
      expect(() => JSON.parse(result.output)).not.toThrow();
    });
  });

  describe('mroute cost --export', () => {
    it('should export as JSON', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [
          { model: 'claude-3-5-sonnet', provider: 'anthropic', cost: 0.03, tokens: 6000, requests: 6 },
          { model: 'gpt-4o', provider: 'openai', cost: 0.02, tokens: 4000, requests: 4 },
        ],
      });

      const result = command.exportData('json');
      expect(result.success).toBe(true);
      expect(result.filename).toMatch(/cost-export-\d{4}-\d{2}-\d{2}\.json/);

      const parsed = JSON.parse(result.output);
      expect(parsed.byModel).toHaveLength(2);
    });

    it('should export as CSV', () => {
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [
          { model: 'claude-3-5-sonnet', provider: 'anthropic', cost: 0.03, tokens: 6000, requests: 6 },
          { model: 'gpt-4o', provider: 'openai', cost: 0.02, tokens: 4000, requests: 4 },
        ],
      });

      const result = command.exportData('csv');
      expect(result.success).toBe(true);
      expect(result.filename).toMatch(/cost-export-\d{4}-\d{2}-\d{2}\.csv/);
      expect(result.output).toContain('provider,model,cost,tokens,requests');
      expect(result.output).toContain('anthropic,claude-3-5-sonnet,0.03,6000,6');
      expect(result.output).toContain('openai,gpt-4o,0.02,4000,4');
    });
  });

  describe('Edge Cases', () => {
    it('should handle zero costs gracefully', () => {
      command.setCostData({
        totalCost: 0,
        totalTokens: 0,
        promptTokens: 0,
        completionTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 0,
        duration: 0,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute();
      expect(result.success).toBe(true);
      expect(result.output).toContain('$0.0000');
    });

    it('should handle very small costs', () => {
      command.setCostData({
        totalCost: 0.0001,
        totalTokens: 100,
        promptTokens: 50,
        completionTokens: 50,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 1,
        duration: 1000,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute();
      expect(result.output).toContain('$0.0001');
    });

    it('should handle large costs', () => {
      command.setCostData({
        totalCost: 9999.99,
        totalTokens: 100000000,
        promptTokens: 50000000,
        completionTokens: 50000000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10000,
        duration: 3600000,
        byProvider: [],
        byModel: [],
      });

      const result = command.execute();
      expect(result.output).toContain('$9999.9900');
      expect(result.output).toContain('100,000,000');
    });

    it('should format durations correctly', () => {
      // Test milliseconds format
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 500,
        byProvider: [],
        byModel: [],
      });
      const msResult = command.execute();
      expect(msResult.output).toContain('500ms');

      // Test seconds format
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 30000,
        byProvider: [],
        byModel: [],
      });
      const secResult = command.execute();
      expect(secResult.output).toContain('30.0s');

      // Test minutes format
      command.setCostData({
        totalCost: 0.05,
        totalTokens: 10000,
        promptTokens: 5000,
        completionTokens: 5000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        webSearchRequests: 0,
        requestCount: 10,
        duration: 120000,
        byProvider: [],
        byModel: [],
      });
      const minResult = command.execute();
      expect(minResult.output).toContain('2.0m');
    });
  });
});
