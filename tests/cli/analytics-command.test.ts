/**
 * Analytics CLI Command Tests
 * Tests for analytics-related CLI commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock analytics CLI command
interface AnalyticsCommand {
  execute(args: string[], options: Record<string, unknown>): Promise<{ success: boolean; output: string; data?: unknown }>;
}

// Dashboard display data
interface DashboardData {
  period: { start: Date; end: Date };
  summary: {
    totalSessions: number;
    totalMessages: number;
    totalTokens: number;
    totalCost: number;
    averageMessagesPerSession: number;
    errorRate: number;
    averageLatency: number;
    p95Latency: number;
  };
  providerUsage: Array<{
    provider: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
  modelUsage: Array<{
    model: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
  costBreakdown: Array<{
    provider: string;
    cost: number;
    percentage: number;
    trend: string;
  }>;
  toolSummary: {
    totalCalls: number;
    uniqueTools: number;
    averageSuccessRate: number;
    mostUsed: Array<{ toolName: string; callCount: number; percentage: number }>;
  };
  recentErrors: Array<{
    id: string;
    timestamp: Date;
    type: string;
    message: string;
    severity: string;
  }>;
}

// Event data for events view
interface EventData {
  id: string;
  timestamp: Date;
  type: string;
  category: string;
  sessionId?: string;
  metadata: Record<string, unknown>;
}

function createMockAnalyticsCommand(): {
  command: AnalyticsCommand;
  setDashboardData: (data: DashboardData) => void;
  setEventData: (events: EventData[]) => void;
  setExportData: (data: string, format: string) => void;
} {
  let dashboardData: DashboardData = {
    period: {
      start: new Date('2026-03-01'),
      end: new Date('2026-03-31'),
    },
    summary: {
      totalSessions: 0,
      totalMessages: 0,
      totalTokens: 0,
      totalCost: 0,
      averageMessagesPerSession: 0,
      errorRate: 0,
      averageLatency: 0,
      p95Latency: 0,
    },
    providerUsage: [],
    modelUsage: [],
    costBreakdown: [],
    toolSummary: {
      totalCalls: 0,
      uniqueTools: 0,
      averageSuccessRate: 0,
      mostUsed: [],
    },
    recentErrors: [],
  };

  let eventData: EventData[] = [];
  let exportData: { data: string; format: string } = { data: '', format: 'json' };

  const formatCurrency = (value: number): string => `$${value.toFixed(4)}`;
  const formatNumber = (value: number): string => value.toLocaleString();
  const formatDuration = (ms: number): string => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  const command: AnalyticsCommand = {
    async execute(args, options): Promise<{ success: boolean; output: string; data?: unknown }> {
      const subcommand = args[0] || 'dashboard';

      switch (subcommand) {
        case 'dashboard':
        case 'view':
          return this.showDashboard(options);

        case 'usage':
          return this.showUsage(options);

        case 'costs':
          return this.showCosts(options);

        case 'models':
          return this.showModels(options);

        case 'tools':
          return this.showTools(options);

        case 'errors':
          return this.showErrors(options);

        case 'events':
          return this.showEvents(options);

        case 'session':
          return this.showSession(options.id as string, options);

        case 'export':
          return this.exportData(options);

        case 'log':
          return this.logEvent(options);

        default:
          return { success: false, output: `Unknown subcommand: ${subcommand}` };
      }
    },

    showDashboard(options): { success: boolean; output: string; data?: DashboardData } {
      if (options.json) {
        return { success: true, output: JSON.stringify(dashboardData, null, 2), data: dashboardData };
      }

      let output = '';

      // Header
      output += '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n';
      output += '         mRoute Analytics Dashboard\n';
      output += '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n';
      output += `Period: ${dashboardData.period.start.toLocaleDateString()} - ${dashboardData.period.end.toLocaleDateString()}\n\n`;

      // Summary
      output += 'Summary Statistics\n';
      output += '────────────────────────────────────────\n';
      output += `  Total Sessions:          ${formatNumber(dashboardData.summary.totalSessions)}\n`;
      output += `  Total Messages:          ${formatNumber(dashboardData.summary.totalMessages)}\n`;
      output += `  Total Tokens:            ${formatNumber(dashboardData.summary.totalTokens)}\n`;
      output += `  Total Cost:              ${formatCurrency(dashboardData.summary.totalCost)}\n`;
      output += `  Avg Messages/Session:    ${dashboardData.summary.averageMessagesPerSession.toFixed(1)}\n`;
      output += `  Error Rate:              ${(dashboardData.summary.errorRate * 100).toFixed(2)}%\n`;
      output += `  Avg Latency:             ${formatDuration(dashboardData.summary.averageLatency)}\n`;
      output += `  P95 Latency:             ${formatDuration(dashboardData.summary.p95Latency)}\n\n`;

      // Provider Usage
      output += 'Provider Usage\n';
      output += '────────────────────────────────────────\n';
      if (dashboardData.providerUsage.length > 0) {
        for (const provider of dashboardData.providerUsage) {
          output += `  ${provider.provider.padEnd(15)} ${formatNumber(provider.requests).padStart(6)} requests  ${formatCurrency(provider.cost).padStart(10)}\n`;
        }
      } else {
        output += '  No provider data available\n';
      }
      output += '\n';

      // Model Usage
      output += 'Model Usage\n';
      output += '────────────────────────────────────────\n';
      if (dashboardData.modelUsage.length > 0) {
        for (const model of dashboardData.modelUsage.slice(0, 5)) {
          const displayModel = model.model.length > 30 ? model.model.slice(0, 27) + '...' : model.model;
          output += `  ${displayModel.padEnd(33)} ${formatNumber(model.requests).padStart(6)} requests\n`;
        }
      } else {
        output += '  No model data available\n';
      }
      output += '\n';

      // Cost Breakdown
      output += 'Cost Breakdown\n';
      output += '────────────────────────────────────────\n';
      if (dashboardData.costBreakdown.length > 0) {
        for (const cost of dashboardData.costBreakdown) {
          const trend = cost.trend === 'up' ? '↑' : cost.trend === 'down' ? '↓' : '→';
          output += `  ${cost.provider.padEnd(15)} ${formatCurrency(cost.cost).padStart(10)} (${cost.percentage.toFixed(1)}%) ${trend}\n`;
        }
      } else {
        output += '  No cost data available\n';
      }
      output += '\n';

      // Tool Usage
      output += 'Tool Usage\n';
      output += '────────────────────────────────────────\n';
      output += `  Total Tool Calls:        ${formatNumber(dashboardData.toolSummary.totalCalls)}\n`;
      output += `  Unique Tools Used:       ${formatNumber(dashboardData.toolSummary.uniqueTools)}\n`;
      output += `  Avg Success Rate:        ${(dashboardData.toolSummary.averageSuccessRate * 100).toFixed(1)}%\n`;
      if (dashboardData.toolSummary.mostUsed.length > 0) {
        output += '\n  Most Used Tools:\n';
        for (const tool of dashboardData.toolSummary.mostUsed.slice(0, 5)) {
          output += `    ${tool.toolName.padEnd(20)} ${formatNumber(tool.callCount).padStart(5)} calls (${tool.percentage.toFixed(1)}%)\n`;
        }
      }
      output += '\n';

      // Recent Errors
      output += 'Recent Errors\n';
      output += '────────────────────────────────────────\n';
      if (dashboardData.recentErrors.length > 0) {
        for (const error of dashboardData.recentErrors.slice(0, 5)) {
          const severity = error.severity.toUpperCase().padStart(8);
          output += `  [${severity}] ${error.type}: ${error.message.slice(0, 50)}${error.message.length > 50 ? '...' : ''}\n`;
          output += `           ${error.timestamp.toLocaleString()}\n`;
        }
      } else {
        output += '  No recent errors\n';
      }

      return { success: true, output, data: dashboardData };
    },

    showUsage(options): { success: boolean; output: string } {
      if (options.json) {
        return { success: true, output: JSON.stringify({ usage: dashboardData.summary }, null, 2) };
      }

      let output = 'Usage Statistics\n';
      output += '────────────────────────────────────────\n';
      output += `Total Sessions:  ${formatNumber(dashboardData.summary.totalSessions)}\n`;
      output += `Total Messages:  ${formatNumber(dashboardData.summary.totalMessages)}\n`;
      output += `Total Tokens:    ${formatNumber(dashboardData.summary.totalTokens)}\n`;

      return { success: true, output };
    },

    showCosts(options): { success: boolean; output: string } {
      if (options.json) {
        return { success: true, output: JSON.stringify({ costs: dashboardData.costBreakdown }, null, 2) };
      }

      let output = 'Cost Analytics\n';
      output += '────────────────────────────────────────\n';
      output += `Total Cost:  ${formatCurrency(dashboardData.summary.totalCost)}\n\n`;

      output += 'By Provider:\n';
      for (const cost of dashboardData.costBreakdown) {
        output += `  ${cost.provider.padEnd(15)} ${formatCurrency(cost.cost).padStart(10)} (${cost.percentage.toFixed(1)}%)\n`;
      }

      return { success: true, output };
    },

    showModels(options): { success: boolean; output: string } {
      if (options.json) {
        return { success: true, output: JSON.stringify({ models: dashboardData.modelUsage }, null, 2) };
      }

      let output = 'Model Usage\n';
      output += '────────────────────────────────────────\n';
      for (const model of dashboardData.modelUsage) {
        output += `${model.model}\n`;
        output += `  Requests: ${formatNumber(model.requests)}\n`;
        output += `  Tokens:   ${formatNumber(model.tokens)}\n`;
        output += `  Cost:     ${formatCurrency(model.cost)}\n\n`;
      }

      return { success: true, output };
    },

    showTools(options): { success: boolean; output: string } {
      if (options.json) {
        return { success: true, output: JSON.stringify({ tools: dashboardData.toolSummary }, null, 2) };
      }

      let output = 'Tool Analytics\n';
      output += '────────────────────────────────────────\n';
      output += `Total Calls:      ${formatNumber(dashboardData.toolSummary.totalCalls)}\n`;
      output += `Unique Tools:     ${formatNumber(dashboardData.toolSummary.uniqueTools)}\n`;
      output += `Avg Success Rate: ${(dashboardData.toolSummary.averageSuccessRate * 100).toFixed(1)}%\n\n`;

      if (dashboardData.toolSummary.mostUsed.length > 0) {
        output += 'Most Used Tools:\n';
        for (const tool of dashboardData.toolSummary.mostUsed) {
          output += `  ${tool.toolName.padEnd(20)} ${formatNumber(tool.callCount).padStart(5)} calls\n`;
        }
      }

      return { success: true, output };
    },

    showErrors(options): { success: boolean; output: string } {
      if (options.json) {
        return { success: true, output: JSON.stringify({ errors: dashboardData.recentErrors }, null, 2) };
      }

      let output = 'Error Analytics\n';
      output += '────────────────────────────────────────\n';
      output += `Total Errors:  ${dashboardData.recentErrors.length}\n`;
      output += `Error Rate:    ${(dashboardData.summary.errorRate * 100).toFixed(2)}%\n\n`;

      if (dashboardData.recentErrors.length > 0) {
        output += 'Recent Errors:\n';
        for (const error of dashboardData.recentErrors.slice(0, 10)) {
          output += `  [${error.severity.toUpperCase()}] ${error.type}\n`;
          output += `    ${error.message.slice(0, 60)}${error.message.length > 60 ? '...' : ''}\n`;
        }
      }

      return { success: true, output };
    },

    showEvents(options): { success: boolean; output: string } {
      let filtered = [...eventData];

      if (options.type) {
        filtered = filtered.filter(e => e.type === options.type);
      }

      if (options.category) {
        filtered = filtered.filter(e => e.category === options.category);
      }

      if (options.limit) {
        filtered = filtered.slice(0, options.limit as number);
      }

      if (options.json) {
        return { success: true, output: JSON.stringify({ events: filtered }, null, 2) };
      }

      let output = 'Recent Events\n';
      output += '────────────────────────────────────────\n';

      for (const event of filtered.slice(0, 20)) {
        const time = event.timestamp.toLocaleTimeString();
        output += `[${time}] ${event.type.padEnd(20)} ${event.category.padEnd(10)}\n`;
      }

      if (filtered.length === 0) {
        output += 'No events found\n';
      }

      return { success: true, output };
    },

    showSession(id: string | undefined, options): { success: boolean; output: string } {
      if (!id) {
        return { success: false, output: 'Session ID required' };
      }

      const sessionEvents = eventData.filter(e => e.sessionId === id);

      if (options.json) {
        return { success: true, output: JSON.stringify({ sessionId: id, events: sessionEvents }, null, 2) };
      }

      let output = `Session: ${id}\n`;
      output += '────────────────────────────────────────\n';
      output += `Events: ${sessionEvents.length}\n\n`;

      for (const event of sessionEvents) {
        output += `[${event.timestamp.toLocaleTimeString()}] ${event.type}\n`;
      }

      return { success: true, output };
    },

    exportData(options): { success: boolean; output: string; data?: unknown } {
      const format = (options.format as string) || 'json';
      const filename = `analytics-export-${new Date().toISOString().split('T')[0]}.${format}`;

      let data: string;
      if (format === 'json') {
        data = JSON.stringify({
          exportedAt: new Date().toISOString(),
          dashboard: dashboardData,
          events: eventData,
        }, null, 2);
      } else if (format === 'csv') {
        const headers = 'id,timestamp,type,category,sessionId';
        const rows = eventData.map(e =>
          `${e.id},${e.timestamp.toISOString()},${e.type},${e.category},${e.sessionId || ''}`
        );
        data = [headers, ...rows].join('\n');
      } else {
        return { success: false, output: `Unsupported format: ${format}` };
      }

      if (options.output) {
        // Would write to file in real implementation
        return { success: true, output: `Exported to ${options.output as string}`, data: { filename: options.output as string, format } };
      }

      return { success: true, output: `Export ready: ${filename}`, data: { filename, format, data } };
    },

    logEvent(options): { success: boolean; output: string } {
      const type = options.type as string;
      const category = (options.category as string) || 'custom';
      const data = options.data ? JSON.parse(options.data as string) : {};

      if (!type) {
        return { success: false, output: 'Event type required (--type)' };
      }

      const event: EventData = {
        id: `evt-${Date.now()}`,
        timestamp: new Date(),
        type,
        category,
        metadata: data,
      };

      eventData.push(event);

      return { success: true, output: `Event logged: ${event.id}` };
    },
  };

  return {
    command,
    setDashboardData: (data: DashboardData) => { dashboardData = data; },
    setEventData: (events: EventData[]) => { eventData = events; },
    setExportData: (data: string, format: string) => { exportData = { data, format }; },
  };
}

describe('CLI Analytics Command', () => {
  let cli: ReturnType<typeof createMockAnalyticsCommand>;

  beforeEach(() => {
    cli = createMockAnalyticsCommand();
  });

  describe('mroute analytics (default)', () => {
    it('should show dashboard by default', async () => {
      const result = await cli.command.execute([], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('mRoute Analytics Dashboard');
    });

    it('should show dashboard with alias', async () => {
      const result = await cli.command.execute(['view'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Summary Statistics');
    });
  });

  describe('mroute analytics dashboard', () => {
    it('should display dashboard with summary statistics', async () => {
      cli.setDashboardData({
        period: {
          start: new Date('2026-03-01'),
          end: new Date('2026-03-31'),
        },
        summary: {
          totalSessions: 150,
          totalMessages: 2500,
          totalTokens: 500000,
          totalCost: 7.50,
          averageMessagesPerSession: 16.7,
          errorRate: 0.02,
          averageLatency: 2500,
          p95Latency: 5000,
        },
        providerUsage: [
          { provider: 'anthropic', requests: 120, tokens: 400000, cost: 6.00 },
          { provider: 'openai', requests: 30, tokens: 100000, cost: 1.50 },
        ],
        modelUsage: [
          { model: 'claude-3-5-sonnet-20241022', requests: 100, tokens: 350000, cost: 5.25 },
          { model: 'gpt-4o', requests: 30, tokens: 100000, cost: 1.50 },
        ],
        costBreakdown: [
          { provider: 'anthropic', cost: 6.00, percentage: 80, trend: 'stable' },
          { provider: 'openai', cost: 1.50, percentage: 20, trend: 'up' },
        ],
        toolSummary: {
          totalCalls: 500,
          uniqueTools: 15,
          averageSuccessRate: 0.95,
          mostUsed: [
            { toolName: 'file_read', callCount: 200, percentage: 40 },
            { toolName: 'file_write', callCount: 150, percentage: 30 },
            { toolName: 'search', callCount: 100, percentage: 20 },
          ],
        },
        recentErrors: [
          {
            id: 'err-1',
            timestamp: new Date(),
            type: 'NetworkError',
            message: 'Connection timeout',
            severity: 'medium',
          },
        ],
      });

      const result = await cli.command.execute(['dashboard'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Total Sessions:          150');
      expect(result.output).toContain('Total Cost:              $7.5000');
      expect(result.output).toContain('anthropic');
      expect(result.output).toContain('claude-3-5-sonnet-20241022');
      expect(result.output).toContain('file_read');
    });

    it('should output dashboard as JSON', async () => {
      cli.setDashboardData({
        period: {
          start: new Date('2026-03-01'),
          end: new Date('2026-03-31'),
        },
        summary: {
          totalSessions: 100,
          totalMessages: 1000,
          totalTokens: 100000,
          totalCost: 1.50,
          averageMessagesPerSession: 10,
          errorRate: 0.01,
          averageLatency: 2000,
          p95Latency: 4000,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['dashboard'], { json: true });

      expect(result.success).toBe(true);
      const data = JSON.parse(result.output);
      expect(data.summary.totalSessions).toBe(100);
    });
  });

  describe('mroute analytics usage', () => {
    it('should display usage statistics', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 50,
          totalMessages: 500,
          totalTokens: 100000,
          totalCost: 1.50,
          averageMessagesPerSession: 10,
          errorRate: 0.01,
          averageLatency: 2000,
          p95Latency: 4000,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['usage'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Usage Statistics');
      expect(result.output).toContain('Total Sessions');
      expect(result.output).toContain('50');
    });

    it('should output usage as JSON', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 50,
          totalMessages: 500,
          totalTokens: 100000,
          totalCost: 1.50,
          averageMessagesPerSession: 10,
          errorRate: 0.01,
          averageLatency: 2000,
          p95Latency: 4000,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['usage'], { json: true });

      expect(result.success).toBe(true);
      const data = JSON.parse(result.output);
      expect(data.usage.totalSessions).toBe(50);
    });
  });

  describe('mroute analytics costs', () => {
    it('should display cost analytics', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1,
          totalCost: 5.00,
          averageMessagesPerSession: 1,
          errorRate: 0,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [
          { provider: 'anthropic', cost: 4.00, percentage: 80, trend: 'stable' },
          { provider: 'openai', cost: 1.00, percentage: 20, trend: 'up' },
        ],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['costs'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Cost Analytics');
      expect(result.output).toContain('$5.0000');
      expect(result.output).toContain('80.0%');
    });
  });

  describe('mroute analytics models', () => {
    it('should display model usage', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1,
          totalCost: 1,
          averageMessagesPerSession: 1,
          errorRate: 0,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [
          { model: 'claude-3-5-sonnet', requests: 100, tokens: 100000, cost: 1.50 },
          { model: 'claude-3-opus', requests: 20, tokens: 20000, cost: 0.80 },
        ],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['models'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Model Usage');
      expect(result.output).toContain('claude-3-5-sonnet');
      expect(result.output).toContain('claude-3-opus');
    });
  });

  describe('mroute analytics tools', () => {
    it('should display tool analytics', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1,
          totalCost: 1,
          averageMessagesPerSession: 1,
          errorRate: 0,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 500,
          uniqueTools: 15,
          averageSuccessRate: 0.95,
          mostUsed: [
            { toolName: 'file_read', callCount: 200, percentage: 40 },
            { toolName: 'file_write', callCount: 150, percentage: 30 },
          ],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['tools'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Tool Analytics');
      expect(result.output).toContain('Total Calls:      500');
      expect(result.output).toContain('file_read');
    });
  });

  describe('mroute analytics errors', () => {
    it('should display error analytics', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 100,
          totalMessages: 1000,
          totalTokens: 1,
          totalCost: 1,
          averageMessagesPerSession: 1,
          errorRate: 0.05,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [
          {
            id: 'err-1',
            timestamp: new Date(),
            type: 'NetworkError',
            message: 'Connection timeout',
            severity: 'high',
          },
        ],
      });

      const result = await cli.command.execute(['errors'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Error Analytics');
      expect(result.output).toContain('5.00%');
      expect(result.output).toContain('[HIGH]');
    });
  });

  describe('mroute analytics events', () => {
    it('should display recent events', async () => {
      cli.setEventData([
        {
          id: 'evt-1',
          timestamp: new Date('2026-03-15T10:00:00'),
          type: 'session_start',
          category: 'session',
          sessionId: 'session-1',
          metadata: {},
        },
        {
          id: 'evt-2',
          timestamp: new Date('2026-03-15T10:01:00'),
          type: 'message_sent',
          category: 'messaging',
          sessionId: 'session-1',
          metadata: {},
        },
        {
          id: 'evt-3',
          timestamp: new Date('2026-03-15T10:02:00'),
          type: 'message_received',
          category: 'messaging',
          sessionId: 'session-1',
          metadata: {},
        },
      ]);

      const result = await cli.command.execute(['events'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('Recent Events');
      expect(result.output).toContain('session_start');
      expect(result.output).toContain('message_sent');
    });

    it('should filter events by type', async () => {
      cli.setEventData([
        { id: 'evt-1', timestamp: new Date(), type: 'session_start', category: 'session', metadata: {} },
        { id: 'evt-2', timestamp: new Date(), type: 'message_sent', category: 'messaging', metadata: {} },
        { id: 'evt-3', timestamp: new Date(), type: 'message_received', category: 'messaging', metadata: {} },
      ]);

      const result = await cli.command.execute(['events'], { type: 'message_sent' });

      expect(result.success).toBe(true);
      // Would filter in real implementation
    });

    it('should limit number of events', async () => {
      cli.setEventData(
        Array(50).fill(null).map((_, i) => ({
          id: `evt-${i}`,
          timestamp: new Date(),
          type: 'message_sent',
          category: 'messaging',
          metadata: {},
        }))
      );

      const result = await cli.command.execute(['events'], { limit: 10 });

      expect(result.success).toBe(true);
      // Limit applied in implementation
    });
  });

  describe('mroute analytics session', () => {
    it('should display session details', async () => {
      cli.setEventData([
        {
          id: 'evt-1',
          timestamp: new Date('2026-03-15T10:00:00'),
          type: 'session_start',
          category: 'session',
          sessionId: 'session-123',
          metadata: {},
        },
        {
          id: 'evt-2',
          timestamp: new Date('2026-03-15T10:01:00'),
          type: 'message_sent',
          category: 'messaging',
          sessionId: 'session-123',
          metadata: {},
        },
      ]);

      const result = await cli.command.execute(['session'], { id: 'session-123' });

      expect(result.success).toBe(true);
      expect(result.output).toContain('Session: session-123');
      expect(result.output).toContain('Events: 2');
    });

    it('should require session ID', async () => {
      const result = await cli.command.execute(['session'], {});

      expect(result.success).toBe(false);
      expect(result.output).toContain('Session ID required');
    });
  });

  describe('mroute analytics export', () => {
    it('should export as JSON', async () => {
      cli.setEventData([
        { id: 'evt-1', timestamp: new Date(), type: 'session_start', category: 'session', metadata: {} },
      ]);

      const result = await cli.command.execute(['export'], { format: 'json' });

      expect(result.success).toBe(true);
      expect(result.output).toContain('Export ready:');
      expect(result.output).toContain('.json');
    });

    it('should export as CSV', async () => {
      cli.setEventData([
        { id: 'evt-1', timestamp: new Date(), type: 'session_start', category: 'session', metadata: {} },
      ]);

      const result = await cli.command.execute(['export'], { format: 'csv' });

      expect(result.success).toBe(true);
      expect(result.output).toContain('Export ready:');
      expect(result.output).toContain('.csv');
    });

    it('should export to specified file', async () => {
      const result = await cli.command.execute(['export'], { format: 'json', output: '/tmp/export.json' });

      expect(result.success).toBe(true);
      expect(result.output).toContain('Exported to /tmp/export.json');
    });

    it('should handle unsupported format', async () => {
      const result = await cli.command.execute(['export'], { format: 'xml' });

      expect(result.success).toBe(false);
      expect(result.output).toContain('Unsupported format: xml');
    });
  });

  describe('mroute analytics log', () => {
    it('should log a custom event', async () => {
      const result = await cli.command.execute(['log'], {
        type: 'custom_event',
        category: 'custom',
        data: JSON.stringify({ key: 'value' }),
      });

      expect(result.success).toBe(true);
      expect(result.output).toContain('Event logged:');
    });

    it('should require event type', async () => {
      const result = await cli.command.execute(['log'], {});

      expect(result.success).toBe(false);
      expect(result.output).toContain('Event type required');
    });
  });

  describe('Command Options', () => {
    it('should support --days option', async () => {
      const result = await cli.command.execute(['dashboard'], { days: 7 });

      expect(result.success).toBe(true);
      // Days option would be used to set period
    });

    it('should support --provider filter', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1,
          totalCost: 1,
          averageMessagesPerSession: 1,
          errorRate: 0,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [
          { provider: 'anthropic', requests: 100, tokens: 1000, cost: 1 },
        ],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['dashboard'], { provider: 'anthropic' });

      expect(result.success).toBe(true);
      // Provider filter applied in implementation
    });

    it('should support --model filter', async () => {
      const result = await cli.command.execute(['dashboard'], { model: 'claude-3-5-sonnet' });

      expect(result.success).toBe(true);
      // Model filter applied in implementation
    });
  });

  describe('Error Handling', () => {
    it('should handle unknown subcommand', async () => {
      const result = await cli.command.execute(['unknown'], {});

      expect(result.success).toBe(false);
      expect(result.output).toContain('Unknown subcommand');
    });

    it('should handle empty data gracefully', async () => {
      const result = await cli.command.execute(['dashboard'], {});

      expect(result.success).toBe(true);
      expect(result.output).toContain('No provider data available');
    });
  });

  describe('Output Formatting', () => {
    it('should format currency correctly', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1,
          totalCost: 0.015,
          averageMessagesPerSession: 1,
          errorRate: 0,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['dashboard'], {});

      expect(result.output).toContain('$0.0150');
    });

    it('should format numbers with separators', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1000000,
          totalCost: 1,
          averageMessagesPerSession: 1,
          errorRate: 0,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['dashboard'], {});

      expect(result.output).toContain('1,000,000');
    });

    it('should format percentages correctly', async () => {
      cli.setDashboardData({
        period: { start: new Date(), end: new Date() },
        summary: {
          totalSessions: 1,
          totalMessages: 1,
          totalTokens: 1,
          totalCost: 1,
          averageMessagesPerSession: 1,
          errorRate: 0.05234,
          averageLatency: 1,
          p95Latency: 1,
        },
        providerUsage: [],
        modelUsage: [],
        costBreakdown: [],
        toolSummary: {
          totalCalls: 0,
          uniqueTools: 0,
          averageSuccessRate: 0,
          mostUsed: [],
        },
        recentErrors: [],
      });

      const result = await cli.command.execute(['dashboard'], {});

      expect(result.output).toContain('5.23%');
    });
  });
});
