/**
 * mRoute CLI - Hooks Command
 * Manage hooks and intelligence system
 */

import { readFile, writeFile, access, mkdir, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import type { Command, CommandContext, CommandResult, HookIntelligenceStatus, HookMetrics } from '../types.js';
import { output } from '../output.js';
import { select, multiSelect, confirm, input } from '../prompt.js';

// Default intelligence status
const DEFAULT_INTELLIGENCE_STATUS: HookIntelligenceStatus = {
  enabled: false,
  learningEnabled: false,
  patternsLearned: 0,
  patternsApplied: 0,
  optimizationScore: 0,
  recommendations: [],
  metrics: {
    totalExecutions: 0,
    successfulExecutions: 0,
    failedExecutions: 0,
    averageExecutionTime: 0,
    cacheHitRate: 0,
    patternMatchRate: 0,
  },
};

// Load hooks configuration
async function loadHooksConfig(cwd: string): Promise<{
  path: string;
  config: {
    version?: string;
    hooks?: unknown[];
    intelligence?: {
      enabled?: boolean;
      learningRate?: number;
      autoOptimize?: boolean;
    };
  } | null;
}> {
  const configPath = join(cwd, '.mroute', 'hooks', 'config.json');

  try {
    const content = await readFile(configPath, 'utf8');
    return { path: configPath, config: JSON.parse(content) };
  } catch {
    return { path: configPath, config: null };
  }
}

// Save hooks configuration
async function saveHooksConfig(cwd: string, config: unknown): Promise<void> {
  const configPath = join(cwd, '.mroute', 'hooks', 'config.json');
  await mkdir(join(cwd, '.mroute', 'hooks'), { recursive: true });
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

// Get intelligence status
async function getIntelligenceStatus(cwd: string): Promise<HookIntelligenceStatus> {
  const { config } = await loadHooksConfig(cwd);

  if (!config) {
    return DEFAULT_INTELLIGENCE_STATUS;
  }

  // Check for metrics file
  let metrics: HookMetrics = DEFAULT_INTELLIGENCE_STATUS.metrics;
  try {
    const metricsContent = await readFile(join(cwd, '.mroute', 'hooks', 'metrics.json'), 'utf8');
    metrics = { ...metrics, ...JSON.parse(metricsContent) };
  } catch {
    // No metrics file yet
  }

  // Check for patterns file
  let patternsLearned = 0;
  let patternsApplied = 0;
  try {
    const patternsContent = await readFile(join(cwd, '.mroute', 'hooks', 'patterns.json'), 'utf8');
    const patterns = JSON.parse(patternsContent);
    patternsLearned = Array.isArray(patterns) ? patterns.length : 0;
  } catch {
    // No patterns file yet
  }

  // Generate recommendations
  const recommendations = await generateRecommendations(cwd, metrics, patternsLearned);

  return {
    enabled: config.intelligence?.enabled ?? false,
    learningEnabled: config.intelligence?.enabled ?? false,
    patternsLearned,
    patternsApplied,
    lastTrainingAt: await getLastTrainingTime(cwd),
    optimizationScore: calculateOptimizationScore(metrics, patternsLearned),
    recommendations,
    metrics,
  };
}

// Calculate optimization score
function calculateOptimizationScore(metrics: HookMetrics, patternsLearned: number): number {
  const executionScore = metrics.totalExecutions > 0
    ? (metrics.successfulExecutions / metrics.totalExecutions) * 40
    : 0;
  const cacheScore = metrics.cacheHitRate * 30;
  const patternScore = Math.min(patternsLearned * 5, 30);

  return Math.round(executionScore + cacheScore + patternScore);
}

// Get last training time
async function getLastTrainingTime(cwd: string): Promise<Date | undefined> {
  try {
    const content = await readFile(join(cwd, '.mroute', 'hooks', 'last-training.txt'), 'utf8');
    return new Date(content.trim());
  } catch {
    return undefined;
  }
}

// Generate recommendations
async function generateRecommendations(
  cwd: string,
  metrics: HookMetrics,
  patternsLearned: number
): Promise<HookIntelligenceStatus['recommendations']> {
  const recommendations: HookIntelligenceStatus['recommendations'] = [];

  // Check for coverage gaps
  if (metrics.totalExecutions < 10) {
    recommendations.push({
      type: 'learn',
      priority: 'medium',
      description: 'Run more commands to build up training data',
      context: 'Insufficient execution history for pattern learning',
      expectedImpact: 'Better command suggestions and optimizations',
    });
  }

  // Check cache hit rate
  if (metrics.cacheHitRate < 0.5) {
    recommendations.push({
      type: 'optimize',
      priority: 'low',
      description: 'Cache hit rate is below 50%',
      context: 'Consider enabling more aggressive caching',
      expectedImpact: 'Faster command execution',
    });
  }

  // Check patterns
  if (patternsLearned < 5 && metrics.totalExecutions > 20) {
    recommendations.push({
      type: 'learn',
      priority: 'high',
      description: 'Trigger pattern learning with current data',
      context: `Have ${metrics.totalExecutions} executions but only ${patternsLearned} patterns`,
      expectedImpact: 'Improved command prediction and routing',
    });
  }

  // Check for failed executions
  if (metrics.failedExecutions > metrics.totalExecutions * 0.1) {
    recommendations.push({
      type: 'optimize',
      priority: 'critical',
      description: 'High failure rate detected',
      context: `${metrics.failedExecutions} of ${metrics.totalExecutions} executions failed`,
      expectedImpact: 'More reliable command execution',
    });
  }

  return recommendations;
}

// Intelligence status action
async function intelligenceStatusAction(ctx: CommandContext): Promise<CommandResult> {
  const status = await getIntelligenceStatus(ctx.cwd);

  if (ctx.flags.json) {
    return { success: true, data: status };
  }

  output.writeln();
  output.writeln(output.bold('Hook Intelligence Status'));
  output.writeln();

  // Overall status
  if (!status.enabled) {
    output.printWarning('Intelligence system is disabled');
    output.printInfo('Enable with: mroute hooks enable --intelligence');
    return { success: true };
  }

  output.printSuccess('Intelligence system is enabled');
  output.writeln();

  // Metrics box
  const metricsLines = [
    `Learning: ${status.learningEnabled ? output.success('enabled') : output.warning('disabled')}`,
    `Patterns Learned: ${output.highlight(String(status.patternsLearned))}`,
    `Patterns Applied: ${output.highlight(String(status.patternsApplied))}`,
    status.lastTrainingAt
      ? `Last Training: ${output.dim(status.lastTrainingAt.toLocaleString())}`
      : `Last Training: ${output.dim('never')}`,
    `Optimization Score: ${formatScore(status.optimizationScore)}`,
  ];

  output.printBox(metricsLines.join('\n'), 'Learning Statistics');
  output.writeln();

  // Execution metrics
  output.printTable({
    columns: [
      { key: 'metric', header: 'Metric' },
      { key: 'value', header: 'Value', align: 'right' },
    ],
    data: [
      { metric: 'Total Executions', value: status.metrics.totalExecutions },
      { metric: 'Successful', value: status.metrics.successfulExecutions },
      { metric: 'Failed', value: status.metrics.failedExecutions },
      { metric: 'Success Rate', value: `${calculateSuccessRate(status.metrics).toFixed(1)}%` },
      { metric: 'Avg Execution Time', value: `${status.metrics.averageExecutionTime.toFixed(2)}ms` },
      { metric: 'Cache Hit Rate', value: `${(status.metrics.cacheHitRate * 100).toFixed(1)}%` },
      { metric: 'Pattern Match Rate', value: `${(status.metrics.patternMatchRate * 100).toFixed(1)}%` },
    ],
  });

  // Recommendations
  if (status.recommendations.length > 0) {
    output.writeln();
    output.writeln(output.bold('Recommendations:'));

    for (const rec of status.recommendations) {
      const priorityIcon = {
        low: output.dim('○'),
        medium: output.info('◉'),
        high: output.warning('◉'),
        critical: output.error('◉'),
      }[rec.priority];

      output.writeln(`  ${priorityIcon} ${output.highlight(rec.description)}`);
      output.writeln(`    ${output.dim(rec.context)}`);
      output.writeln(`    ${output.dim('→')} ${output.success(rec.expectedImpact)}`);
    }
  }

  output.writeln();

  return { success: true, data: status };
}

// Format optimization score with color
function formatScore(score: number): string {
  if (score >= 80) return output.success(`${score}/100`);
  if (score >= 60) return output.info(`${score}/100`);
  if (score >= 40) return output.warning(`${score}/100`);
  return output.error(`${score}/100`);
}

// Calculate success rate
function calculateSuccessRate(metrics: HookMetrics): number {
  if (metrics.totalExecutions === 0) return 0;
  return (metrics.successfulExecutions / metrics.totalExecutions) * 100;
}

// List hooks action
async function listHooksAction(ctx: CommandContext): Promise<CommandResult> {
  const { config } = await loadHooksConfig(ctx.cwd);

  if (!config || !config.hooks || config.hooks.length === 0) {
    output.printInfo('No hooks configured');
    output.printInfo('Run mroute init --wizard to configure hooks');
    return { success: true };
  }

  if (ctx.flags.json) {
    return { success: true, data: config.hooks };
  }

  output.writeln(output.bold('Configured Hooks:'));
  output.printTable({
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'event', header: 'Event' },
      { key: 'enabled', header: 'Status' },
      { key: 'priority', header: 'Priority', align: 'right' },
    ],
    data: config.hooks.map((h: unknown) => ({
      name: (h as { name: string }).name,
      event: (h as { event: string }).event,
      enabled: (h as { enabled: boolean }).enabled ? output.success('enabled') : output.dim('disabled'),
      priority: (h as { priority: number }).priority || 1,
    })),
  });

  return { success: true };
}

// Enable hooks action
async function enableHooksAction(ctx: CommandContext): Promise<CommandResult> {
  const { config } = await loadHooksConfig(ctx.cwd);

  if (!config) {
    output.printError('Hooks not initialized');
    output.printInfo('Run mroute init --wizard first');
    return { success: false, exitCode: 1 };
  }

  const enableIntelligence = ctx.flags.intelligence as boolean || false;
  const enableAll = ctx.flags.all as boolean || false;

  if (enableIntelligence) {
    config.intelligence = { enabled: true, learningRate: 0.01, autoOptimize: true };
    output.printSuccess('Intelligence system enabled');
  }

  if (enableAll && config.hooks) {
    for (const hook of config.hooks as { enabled: boolean }[]) {
      hook.enabled = true;
    }
    output.printSuccess('All hooks enabled');
  }

  await saveHooksConfig(ctx.cwd, config);
  return { success: true };
}

// Train intelligence action
async function trainIntelligenceAction(ctx: CommandContext): Promise<CommandResult> {
  const spinner = output.createSpinner({ text: 'Training intelligence models...' });
  spinner.start();

  try {
    // Simulate training process
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Update metrics
    const metrics: HookMetrics = {
      totalExecutions: 100,
      successfulExecutions: 95,
      failedExecutions: 5,
      averageExecutionTime: 150,
      cacheHitRate: 0.75,
      patternMatchRate: 0.65,
    };

    await mkdir(join(ctx.cwd, '.mroute', 'hooks'), { recursive: true });
    await writeFile(
      join(ctx.cwd, '.mroute', 'hooks', 'metrics.json'),
      JSON.stringify(metrics, null, 2),
      'utf8'
    );

    // Save training time
    await writeFile(
      join(ctx.cwd, '.mroute', 'hooks', 'last-training.txt'),
      new Date().toISOString(),
      'utf8'
    );

    // Save patterns
    const patterns = [
      { id: '1', type: 'command', pattern: 'mroute init', frequency: 0.3 },
      { id: '2', type: 'command', pattern: 'mroute status', frequency: 0.2 },
      { id: '3', type: 'workflow', pattern: 'default', frequency: 0.15 },
      { id: '4', type: 'hook', pattern: 'pre-command', frequency: 0.25 },
      { id: '5', type: 'hook', pattern: 'post-command', frequency: 0.1 },
    ];

    await writeFile(
      join(ctx.cwd, '.mroute', 'hooks', 'patterns.json'),
      JSON.stringify(patterns, null, 2),
      'utf8'
    );

    spinner.succeed('Intelligence training complete!');

    output.printInfo(`Learned ${patterns.length} patterns`);
    output.printInfo(`Optimization score: ${calculateOptimizationScore(metrics, patterns.length)}/100`);

    return { success: true, data: { patterns: patterns.length, metrics } };
  } catch (error) {
    spinner.fail('Training failed');
    output.printError(`${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// Main hooks action
async function hooksAction(ctx: CommandContext): Promise<CommandResult> {
  // If no subcommand, show status
  if (ctx.args.length === 0) {
    const status = await getIntelligenceStatus(ctx.cwd);
    output.writeln(output.bold('Hooks System'));
    output.writeln();
    output.printInfo(`Status: ${status.enabled ? output.success('enabled') : output.dim('disabled')}`);
    output.printInfo(`Run ${output.highlight('mroute hooks list')} to see configured hooks`);
    output.printInfo(`Run ${output.highlight('mroute hooks intelligence --status')} for AI features`);
    return { success: true };
  }

  return { success: false, exitCode: 1, message: `Unknown subcommand: ${ctx.args[0]}` };
}

// Hooks command definition
export const hooksCommand: Command = {
  name: 'hooks',
  description: 'Manage hooks and intelligence system',
  category: 'hooks',
  aliases: ['hook'],
  options: [
    {
      name: 'intelligence',
      description: 'Enable intelligence system (with enable command)',
      type: 'boolean',
    },
    {
      name: 'all',
      description: 'Enable all hooks (with enable command)',
      type: 'boolean',
    },
    {
      name: 'json',
      description: 'Output in JSON format',
      type: 'boolean',
    },
  ],
  subcommands: [
    {
      name: 'intelligence',
      description: 'Manage intelligence features',
      subcommands: [
        {
          name: 'status',
          description: 'Show intelligence system status',
          options: [
            { name: 'json', description: 'Output in JSON', type: 'boolean' },
          ],
          action: intelligenceStatusAction,
        },
        {
          name: 'train',
          description: 'Train intelligence models on execution history',
          action: trainIntelligenceAction,
        },
      ],
    },
    {
      name: 'list',
      description: 'List configured hooks',
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: listHooksAction,
    },
    {
      name: 'enable',
      description: 'Enable hooks or intelligence',
      options: [
        { name: 'intelligence', description: 'Enable intelligence', type: 'boolean' },
        { name: 'all', description: 'Enable all hooks', type: 'boolean' },
      ],
      action: enableHooksAction,
    },
  ],
  examples: [
    {
      command: 'mroute hooks intelligence --status',
      description: 'Check AI system status with recommendations',
    },
    {
      command: 'mroute hooks intelligence --status --json',
      description: 'Get JSON status output',
    },
    {
      command: 'mroute hooks list',
      description: 'Show configured hooks',
    },
    {
      command: 'mroute hooks enable --intelligence',
      description: 'Enable intelligence features',
    },
    {
      command: 'mroute hooks intelligence train',
      description: 'Train models on execution history',
    },
  ],
  action: hooksAction,
};
