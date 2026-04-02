/**
 * Analytics command for mRoute CLI
 * Provides event logging and stats display
 */

import type { Command, CommandContext, CommandResult } from "../types.js";
import { output } from "../output.js";
import type { AnalyticsConfig } from "@mroute/core";

// Helper to create full AnalyticsConfig
function createAnalyticsConfig(partial: Partial<AnalyticsConfig> & { enabled: boolean; storage: AnalyticsConfig["storage"] }): AnalyticsConfig {
  return {
    enabled: partial.enabled,
    storage: partial.storage,
    retentionDays: partial.retentionDays ?? 30,
    samplingRate: partial.samplingRate ?? 1,
    batchSize: partial.batchSize ?? 100,
    flushIntervalMs: partial.flushIntervalMs ?? 5000,
    storagePath: partial.storagePath,
    privacy: partial.privacy ?? { anonymizeIp: true, excludePII: true, gdprCompliance: true },
    integrations: partial.integrations ?? { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
  };
}

export const analyticsCommand: Command = {
  name: "analytics",
  description: "View analytics and track usage statistics",
  category: "core",
  aliases: ["stats", "metrics"],
  subcommands: [
    {
      name: "dashboard",
      description: "Display full analytics dashboard",
      aliases: ["view"],
      action: dashboardAction,
    },
    {
      name: "usage",
      description: "Show usage statistics",
      action: usageAction,
    },
    {
      name: "costs",
      description: "Show cost analytics",
      action: costsAction,
    },
    {
      name: "models",
      description: "Show model usage statistics",
      action: modelsAction,
    },
    {
      name: "tools",
      description: "Show tool usage analytics",
      action: toolsAction,
    },
    {
      name: "errors",
      description: "Show error analytics",
      action: errorsAction,
    },
    {
      name: "performance",
      description: "Show performance metrics",
      action: performanceAction,
    },
    {
      name: "log",
      description: "Log a custom analytics event",
      options: [
        { name: "type", short: "t", description: "Event type", type: "string", required: true },
        { name: "category", short: "c", description: "Event category", type: "string", default: "custom" },
        { name: "data", short: "d", description: "Event data as JSON", type: "string" },
      ],
      action: logAction,
    },
    {
      name: "session",
      description: "Show session analytics",
      options: [
        { name: "id", short: "i", description: "Session ID", type: "string" },
      ],
      action: sessionAction,
    },
    {
      name: "export",
      description: "Export analytics data",
      options: [
        { name: "format", short: "f", description: "Export format (json, csv)", type: "string", default: "json" },
        { name: "output", short: "o", description: "Output file path", type: "string" },
        { name: "start", description: "Start date (ISO)", type: "string" },
        { name: "end", description: "End date (ISO)", type: "string" },
      ],
      action: exportAction,
    },
  ],
  options: [
    { name: "start", description: "Start date for analytics range", type: "string" },
    { name: "end", description: "End date for analytics range", type: "string" },
    { name: "days", short: "d", description: "Number of days to look back", type: "number", default: 7 },
    { name: "json", description: "Output as JSON", type: "boolean", default: false },
    { name: "provider", description: "Filter by provider", type: "string" },
    { name: "model", description: "Filter by model", type: "string" },
  ],
  action: defaultAction,
};

async function defaultAction(ctx: CommandContext): Promise<CommandResult | void> {
  // Default to showing dashboard
  return dashboardAction(ctx);
}

async function dashboardAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    output.writeln(output.bold("mRoute Analytics Dashboard"));
    output.writeln(output.dim(`Period: ${start.toLocaleDateString()} - ${end.toLocaleDateString()}\n`));

    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    // Fetch usage analytics
    const usage = await am.getUsageAnalytics({
      startDate: start,
      endDate: end,
      provider: ctx.flags.provider as any,
      model: ctx.flags.model as string,
    });

    // Fetch cost analytics
    const costs = await am.getCostAnalytics({
      startDate: start,
      endDate: end,
    });

    // Fetch tool analytics
    const toolSummary = await am.getToolUsageSummary({ start, end });

    // Fetch error analytics
    const errors = await am.getErrorAnalytics({ start, end });

    // Fetch performance metrics
    const perf = await am.getPerformanceAnalytics({ start, end });

    if (ctx.flags.json) {
      output.writeJson({
        usage,
        costs,
        tools: toolSummary,
        errors,
        performance: perf,
      });
      return { success: true };
    }

    // Display summary stats
    output.writeln(output.bold("Summary Statistics"));
    output.writeln("━".repeat(60));
    output.printTable({
      columns: [
        { key: 'Metric', header: 'Metric', width: 25 },
        { key: 'Value', header: 'Value', width: 30 },
      ],
      data: [
        { Metric: 'Total Sessions', Value: usage.totalSessions.toString() },
        { Metric: 'Total Messages', Value: usage.totalMessages.toString() },
        { Metric: 'Total Tokens', Value: usage.totalTokens.total.toLocaleString() },
        { Metric: 'Total Cost', Value: `$${usage.totalCost.toFixed(4)}` },
        { Metric: 'Avg Messages/Session', Value: usage.averageMessagesPerSession.toFixed(1) },
        { Metric: 'Error Rate', Value: `${(errors.errorRate * 100).toFixed(2)}%` },
        { Metric: 'Avg Latency', Value: `${perf.latencyMetrics.average.toFixed(0)}ms` },
        { Metric: 'P95 Latency', Value: `${perf.latencyMetrics.p95.toFixed(0)}ms` },
      ],
    });

    output.writeln("\n" + output.bold("Provider Usage"));
    output.writeln("━".repeat(60));
    const providerRows = Object.entries(usage.providerUsage).map(([name, stats]) => ({
      Provider: name,
      Requests: (stats as { requests: number }).requests.toString(),
      Tokens: (stats as { tokens: number }).tokens.toLocaleString(),
      Cost: `$${(stats as { cost: number }).cost.toFixed(4)}`,
    }));
    if (providerRows.length > 0) {
      output.printTable({
        columns: [
          { key: 'Provider', header: 'Provider', width: 15 },
          { key: 'Requests', header: 'Requests', width: 12 },
          { key: 'Tokens', header: 'Tokens', width: 15 },
          { key: 'Cost', header: 'Cost', width: 12 },
        ],
        data: providerRows,
      });
    } else {
      output.writeln("  No provider data available");
    }

    output.writeln("\n" + output.bold("Model Usage"));
    output.writeln("━".repeat(60));
    const modelRows = Object.entries(usage.modelUsage).map(([model, stats]) => ({
      Model: model.length > 30 ? model.slice(0, 30) + "..." : model,
      Requests: (stats as { requests: number }).requests.toString(),
      Tokens: (stats as { tokens: number }).tokens.toLocaleString(),
      Cost: `$${(stats as { cost: number }).cost.toFixed(4)}`,
    }));
    if (modelRows.length > 0) {
      output.printTable({
        columns: [
          { key: 'Model', header: 'Model', width: 35 },
          { key: 'Requests', header: 'Requests', width: 12 },
          { key: 'Tokens', header: 'Tokens', width: 15 },
          { key: 'Cost', header: 'Cost', width: 12 },
        ],
        data: modelRows,
      });
    } else {
      output.writeln("  No model data available");
    }

    output.writeln("\n" + output.bold("Cost Breakdown"));
    output.writeln("━".repeat(60));
    const costRows = Object.entries(costs.byProvider).map(([provider, data]) => ({
      Provider: provider,
      Cost: `$${(data as { cost: number }).cost.toFixed(4)}`,
      Percentage: `${(data as { percentage: number }).percentage.toFixed(1)}%`,
      Trend: (data as { trend: string }).trend,
    }));
    if (costRows.length > 0) {
      output.printTable({
        columns: [
          { key: 'Provider', header: 'Provider', width: 15 },
          { key: 'Cost', header: 'Cost', width: 12 },
          { key: 'Percentage', header: 'Percentage', width: 12 },
          { key: 'Trend', header: 'Trend', width: 12 },
        ],
        data: costRows,
      });
    } else {
      output.writeln("  No cost data available");
    }
    output.writeln(`\n  Estimated Monthly Cost: ${output.highlight(`$${costs.estimatedMonthlyCost.toFixed(2)}`)}`);

    output.writeln("\n" + output.bold("Tool Usage"));
    output.writeln("━".repeat(60));
    output.writeln(`  Total Tool Calls: ${toolSummary.totalToolCalls}`);
    output.writeln(`  Unique Tools Used: ${toolSummary.uniqueToolsUsed}`);
    output.writeln(`  Avg Success Rate: ${(toolSummary.averageSuccessRate * 100).toFixed(1)}%`);
    if (toolSummary.mostUsedTools.length > 0) {
      output.writeln("\n  Most Used Tools:");
      toolSummary.mostUsedTools.slice(0, 5).forEach((tool, i) => {
        output.writeln(`    ${i + 1}. ${tool.toolName}: ${tool.callCount} calls (${tool.percentage.toFixed(1)}%)`);
      });
    }

    output.writeln("\n" + output.bold("Recent Errors"));
    output.writeln("━".repeat(60));
    if (errors.recentErrors.length > 0) {
      errors.recentErrors.slice(0, 5).forEach((error) => {
        const color = error.severity === "critical" ? output.error :
          error.severity === "high" ? output.error :
            error.severity === "medium" ? output.warning :
              output.dim;
        output.writeln(`  ${color(`[${error.severity.toUpperCase()}]`)} ${error.type}: ${error.message.slice(0, 60)}${error.message.length > 60 ? "..." : ""}`);
        output.writeln(`      ${output.dim(new Date(error.timestamp).toLocaleString())}`);
      });
    } else {
      output.writeln("  No errors recorded");
    }

    await am.destroy();

    return { success: true };
  } catch (error) {
    output.printError(`Analytics error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function usageAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const usage = await am.getUsageAnalytics({
      startDate: start,
      endDate: end,
      provider: ctx.flags.provider as string,
      model: ctx.flags.model as string,
    });

    if (ctx.flags.json) {
      output.writeJson(usage);
      return { success: true };
    }

    output.writeln(output.bold("Usage Statistics"));
    output.writeln("━".repeat(60));
    output.writeln(`Total Sessions: ${usage.totalSessions}`);
    output.writeln(`Total Messages: ${usage.totalMessages}`);
    output.writeln(`Total Tokens: ${usage.totalTokens.total.toLocaleString()}`);
    output.writeln(`Average Messages/Session: ${usage.averageMessagesPerSession.toFixed(1)}`);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Usage error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function costsAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const costs = await am.getCostAnalytics({ startDate: start, endDate: end });

    if (ctx.flags.json) {
      output.writeJson(costs);
      return { success: true };
    }

    output.writeln(output.bold("Cost Analytics"));
    output.writeln("━".repeat(60));
    output.writeln(`Total Cost: $${costs.totalCost.toFixed(4)}`);
    output.writeln(`Estimated Monthly: $${costs.estimatedMonthlyCost.toFixed(2)}`);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Costs error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function modelsAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const usage = await am.getUsageAnalytics({ startDate: start, endDate: end });

    if (ctx.flags.json) {
      output.writeJson(usage.modelUsage);
      return { success: true };
    }

    output.writeln(output.bold("Model Usage"));
    output.writeln("━".repeat(60));
    for (const [model, stats] of Object.entries(usage.modelUsage)) {
      const s = stats as { requests: number; tokens: number; cost: number };
      output.writeln(`${model}: ${s.requests} requests, ${s.tokens.toLocaleString()} tokens, $${s.cost.toFixed(4)}`);
    }

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Models error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function toolsAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const tools = await am.getToolUsageSummary({ start, end });

    if (ctx.flags.json) {
      output.writeJson(tools);
      return { success: true };
    }

    output.writeln(output.bold("Tool Usage"));
    output.writeln("━".repeat(60));
    output.writeln(`Total Tool Calls: ${tools.totalToolCalls}`);
    output.writeln(`Unique Tools: ${tools.uniqueToolsUsed}`);
    output.writeln(`Success Rate: ${(tools.averageSuccessRate * 100).toFixed(1)}%`);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Tools error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function errorsAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const errors = await am.getErrorAnalytics({ start, end });

    if (ctx.flags.json) {
      output.writeJson(errors);
      return { success: true };
    }

    output.writeln(output.bold("Error Analytics"));
    output.writeln("━".repeat(60));
    output.writeln(`Total Errors: ${errors.totalErrors}`);
    output.writeln(`Error Rate: ${(errors.errorRate * 100).toFixed(2)}%`);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Errors error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function performanceAction(ctx: CommandContext): Promise<CommandResult | void> {
  const days = (ctx.flags.days as number) || 7;
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const perf = await am.getPerformanceAnalytics({ start, end });

    if (ctx.flags.json) {
      output.writeJson(perf);
      return { success: true };
    }

    output.writeln(output.bold("Performance Metrics"));
    output.writeln("━".repeat(60));
    output.writeln(`Average Latency: ${perf.latencyMetrics.average.toFixed(0)}ms`);
    output.writeln(`P95 Latency: ${perf.latencyMetrics.p95.toFixed(0)}ms`);
    output.writeln(`P99 Latency: ${perf.latencyMetrics.p99.toFixed(0)}ms`);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Performance error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function logAction(ctx: CommandContext): Promise<CommandResult | void> {
  const eventType = ctx.flags.type as string;
  const category = (ctx.flags.category as string) || "custom";
  const dataStr = ctx.flags.data as string | undefined;

  if (!eventType) {
    output.printError("Event type required (--type)");
    return { success: false, exitCode: 1 };
  }

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const data = dataStr ? JSON.parse(dataStr) : undefined;
    await am.trackEvent({ type: eventType as any, category: category as any, source: "cli", metadata: data });

    output.printSuccess(`Logged event: ${eventType}`);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Log error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function sessionAction(ctx: CommandContext): Promise<CommandResult | void> {
  const sessionId = ctx.flags.id as string | undefined;

  if (!sessionId) {
    output.printError("Session ID required (--id)");
    return { success: false, exitCode: 1 };
  }

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const session = await am.getSessionAnalytics(sessionId);

    if (ctx.flags.json) {
      output.writeJson(session);
      return { success: true };
    }

    output.writeln(output.bold("Session Analytics"));
    output.writeln("━".repeat(60));
    output.writeJson(session);

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Session error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function exportAction(ctx: CommandContext): Promise<CommandResult | void> {
  const format = (ctx.flags.format as string) || "json";
  const outputPath = ctx.flags.output as string | undefined;
  const startStr = ctx.flags.start as string | undefined;
  const endStr = ctx.flags.end as string | undefined;

  const end = endStr ? new Date(endStr) : new Date();
  const start = startStr ? new Date(startStr) : new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);

  try {
    const { AnalyticsManager } = await import("@mroute/core");
    const am = new AnalyticsManager();
    await am.initialize(createAnalyticsConfig({
      enabled: true,
      retentionDays: 30,
      samplingRate: 1,
      batchSize: 100,
      flushIntervalMs: 5000,
      storage: "memory",
      privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
      integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } },
    }));

    const usage = await am.getUsageAnalytics({ startDate: start, endDate: end });
    const costs = await am.getCostAnalytics({ startDate: start, endDate: end });
    const tools = await am.getToolUsageSummary({ start, end });
    const errors = await am.getErrorAnalytics({ start, end });
    const perf = await am.getPerformanceAnalytics({ start, end });

    const data = {
      usage,
      costs,
      tools,
      errors,
      performance: perf,
      exportedAt: new Date().toISOString(),
    };

    const exportData = format === "csv"
      ? JSON.stringify(data, null, 2) // Simplified - proper CSV conversion would be more complex
      : JSON.stringify(data, null, 2);

    if (outputPath) {
      const { writeFile } = await import("node:fs/promises");
      await writeFile(outputPath, exportData, "utf8");
      output.printSuccess(`Exported to ${outputPath}`);
    } else {
      output.writeln(exportData);
    }

    await am.destroy();
    return { success: true };
  } catch (error) {
    output.printError(`Export error: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}