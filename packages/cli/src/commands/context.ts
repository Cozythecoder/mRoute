/**
 * mRoute CLI - Context Command
 * Manage conversation context for terminal usage
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, Progress } from '../output.js';
import { ContextManager, type CompactStrategy } from '@mroute/core';

// In-memory context storage for CLI sessions
const contextManager = new ContextManager();

async function contextShowAction(ctx: CommandContext): Promise<CommandResult> {
  const verbose = ctx.flags.verbose || false;

  const context = contextManager.getContext();
  const stats = contextManager.getStats();

  // Header with usage bar
  output.writeln();
  output.writeln(output.bold('Context Window'));
  output.writeln();

  // Usage bar
  const usagePercent = context.usagePercent;
  const barWidth = 40;
  const filled = Math.round((usagePercent / 100) * barWidth);
  const bar = '█'.repeat(filled) + '░'.repeat(barWidth - filled);

  let usageColor = output.green;
  if (usagePercent > 75) usageColor = output.yellow;
  if (usagePercent > 90) usageColor = output.red;

  output.writeln(`  ${usageColor(bar)} ${usageColor(`${Math.round(usagePercent)}%`)}`);
  output.writeln();

  // Stats grid
  const statRows = [
    ['Total Messages', context.messages.length.toString()],
    ['Total Tokens', formatTokens(context.totalTokens)],
    ['Max Tokens', formatTokens(context.maxTokens)],
    ['Remaining', formatTokens(context.remainingTokens)],
    ['User Tokens', formatTokens(stats.userTokens)],
    ['Assistant Tokens', formatTokens(stats.assistantTokens)],
    ['System Tokens', formatTokens(stats.systemTokens)],
  ];

  for (const [label, value] of statRows) {
    output.writeln(`  ${output.dim((label as string).padEnd(20))} ${value}`);
  }

  output.writeln();

  // Show recent messages if verbose
  if (verbose && context.messages.length > 0) {
    output.writeln(output.bold('Recent Messages:'));
    output.writeln();

    const recent = context.messages.slice(-10);
    for (let i = 0; i < recent.length; i++) {
      const msg = recent[i]!;
      const roleColor = getRoleColor(msg.role);
      const content = typeof msg.content === 'string'
        ? msg.content.slice(0, 100) + (msg.content.length > 100 ? '...' : '')
        : '[Multi-part content]';

      output.writeln(`  ${roleColor(`[${msg.role}]`)} ${output.dim(`#${i + 1}`)} ${content}`);
      if (msg.tokenCount) {
        output.writeln(`           ${output.dim(`${msg.tokenCount} tokens`)}`);
      }
    }
    output.writeln();
  }

  // Warning if context is full
  if (usagePercent > 85) {
    output.printWarning('Context is approaching limit. Consider compacting.');
    output.printInfo('Run: mroute context compact --strategy reactive');
  }

  return { success: true };
}

async function contextStatsAction(ctx: CommandContext): Promise<CommandResult> {
  const stats = contextManager.getStats();

  if (ctx.flags.json) {
    return { success: true, data: stats };
  }

  output.writeln();
  output.writeln(output.bold('Token Usage Statistics'));
  output.writeln();

  output.printTable({
    columns: [
      { key: 'category', header: 'Category' },
      { key: 'tokens', header: 'Tokens', align: 'right' },
      { key: 'percent', header: 'Percent', align: 'right' },
    ],
    data: [
      { category: 'User Messages', tokens: formatTokens(stats.userTokens), percent: getPercent(stats.userTokens, stats.totalTokens) },
      { category: 'Assistant Messages', tokens: formatTokens(stats.assistantTokens), percent: getPercent(stats.assistantTokens, stats.totalTokens) },
      { category: 'System Messages', tokens: formatTokens(stats.systemTokens), percent: getPercent(stats.systemTokens, stats.totalTokens) },
      { category: output.dim('Total'), tokens: output.bold(formatTokens(stats.totalTokens)), percent: '100%' },
    ],
  });

  output.writeln();

  // By provider breakdown
  if (Object.keys(stats.byProvider).length > 0) {
    output.writeln(output.bold('By Provider:'));
    output.writeln();

    output.printTable({
      columns: [
        { key: 'provider', header: 'Provider' },
        { key: 'messages', header: 'Messages', align: 'right' },
        { key: 'tokens', header: 'Tokens', align: 'right' },
      ],
      data: Object.entries(stats.byProvider).map(([provider, data]) => ({
        provider: provider.charAt(0).toUpperCase() + provider.slice(1),
        messages: data.messages,
        tokens: formatTokens(data.tokens),
      })),
    });
    output.writeln();
  }

  // By model breakdown
  if (Object.keys(stats.byModel).length > 0) {
    output.writeln(output.bold('By Model:'));
    output.writeln();

    output.printTable({
      columns: [
        { key: 'model', header: 'Model' },
        { key: 'messages', header: 'Messages', align: 'right' },
        { key: 'tokens', header: 'Tokens', align: 'right' },
      ],
      data: Object.entries(stats.byModel).map(([model, data]) => ({
        model,
        messages: data.messages,
        tokens: formatTokens(data.tokens),
      })),
    });
    output.writeln();
  }

  return { success: true };
}

async function contextCompactAction(ctx: CommandContext): Promise<CommandResult> {
  const strategy = (ctx.args[0] as CompactStrategy) || 'reactive';
  const validStrategies: CompactStrategy[] = ['snip', 'microcompact', 'reactive', 'summary'];

  if (!validStrategies.includes(strategy)) {
    output.printError(`Invalid strategy: ${strategy}`);
    output.printInfo(`Valid strategies: ${validStrategies.join(', ')}`);
    return { success: false, exitCode: 1 };
  }

  const before = contextManager.getContext();

  output.writeln();
  output.writeln(`Compacting with strategy: ${output.highlight(strategy)}`);
  output.writeln();
  output.writeln(`  Before: ${before.messages.length} messages, ${formatTokens(before.totalTokens)} tokens`);
  output.writeln();

  const progress = output.createSpinner({ text: 'Compacting...' });
  progress.start();

  try {
    const options = {
      preserveRecent: ctx.flags.preserveRecent ? parseInt(ctx.flags.preserveRecent as string, 10) : 4,
      preserveSystem: ctx.flags.preserveSystem !== false,
      generateSummary: ctx.flags.summary === true,
    };

    const result = await contextManager.compact(strategy, options);
    progress.stop();

    if (!result.success) {
      output.printError(result.error || 'Compaction failed');
      return { success: false, exitCode: 1 };
    }

    output.printSuccess('Compaction complete!');
    output.writeln();
    output.writeln(`  Messages: ${result.messagesBefore} → ${result.messagesAfter} (${result.messagesBefore - result.messagesAfter} removed)`);
    output.writeln(`  Tokens: ${formatTokens(result.tokensBefore)} → ${formatTokens(result.tokensAfter)} (${formatTokens(result.tokensSaved)} saved)`);

    if (result.removedImages && result.removedImages > 0) {
      output.writeln(`  Images removed: ${result.removedImages}`);
    }

    if (result.summary) {
      output.writeln();
      output.writeln(output.bold('Generated Summary:'));
      output.writeln(`  ${output.dim(result.summary)}`);
    }

    if (result.replacedMessages && result.replacedMessages.length > 0) {
      output.writeln();
      output.writeln(output.bold('Replaced Messages:'));
      for (const replaced of result.replacedMessages) {
        output.writeln(`  #${replaced.originalIndex}: ${output.dim(replaced.replacement.slice(0, 60))}...`);
      }
    }

    output.writeln();
    return { success: true };
  } catch (error) {
    progress.stop();
    output.printError(error instanceof Error ? error.message : 'Compaction failed');
    return { success: false, exitCode: 1 };
  }
}

async function contextSnipAction(ctx: CommandContext): Promise<CommandResult> {
  const count = ctx.args[0] ? parseInt(ctx.args[0] as string, 10) : 2;

  if (isNaN(count) || count < 1) {
    output.printError('Invalid count. Must be a positive number.');
    return { success: false, exitCode: 1 };
  }

  const before = contextManager.getContext();

  if (count >= before.messages.length) {
    output.printError(`Cannot snip ${count} messages. Only ${before.messages.length} in context.`);
    return { success: false, exitCode: 1 };
  }

  output.writeln();
  output.writeln(`Snipping ${output.highlight(count.toString())} oldest messages...`);
  output.writeln();

  const result = contextManager.snip(count);

  if (!result.success) {
    output.printError('Snip operation failed');
    return { success: false, exitCode: 1 };
  }

  output.printSuccess(`Removed ${result.removedMessages} messages (${formatTokens(result.removedTokens)} tokens)`);

  if (result.removedImages > 0) {
    output.writeln(`  Images removed: ${result.removedImages}`);
  }

  output.writeln();
  return { success: true };
}

async function contextSummaryAction(ctx: CommandContext): Promise<CommandResult> {
  const full = ctx.flags.full || false;

  output.writeln();
  output.writeln('Generating session summary...');
  output.writeln();

  try {
    const summary = await contextManager.generateSummary();

    if (ctx.flags.json) {
      return { success: true, data: summary };
    }

    output.writeln(output.bold('Session Summary'));
    output.writeln('═'.repeat(50));
    output.writeln();

    output.writeln(`  Session ID: ${output.dim(summary.sessionId)}`);
    output.writeln(`  Duration: ${formatDuration(summary.duration)}`);
    output.writeln(`  Messages: ${summary.messageCount}`);
    output.writeln(`  Tokens: ${formatTokens(summary.totalTokens)}`);
    output.writeln();

    if (summary.topics && summary.topics.length > 0) {
      output.writeln(output.bold('Topics:'));
      for (const topic of summary.topics) {
        output.writeln(`  • ${topic}`);
      }
      output.writeln();
    }

    if (full && summary.keyExchanges && summary.keyExchanges.length > 0) {
      output.writeln(output.bold('Key Exchanges:'));
      output.writeln();

      for (let i = 0; i < summary.keyExchanges.length; i++) {
        const exchange = summary.keyExchanges[i]!;
        output.writeln(`  ${output.blue('User:')} ${exchange.userMessage}`);
        output.writeln(`  ${output.purple('Assistant:')} ${exchange.assistantResponse}`);
        output.writeln(`  ${output.dim(formatDateTime(exchange.timestamp))}`);
        output.writeln();
      }
    }

    if (summary.cost) {
      output.writeln(output.bold('Cost:'));
      output.writeln(`  $${summary.cost.total.toFixed(4)} ${summary.cost.currency}`);
      output.writeln();
    }

    return { success: true };
  } catch (error) {
    output.printError(error instanceof Error ? error.message : 'Summary generation failed');
    return { success: false, exitCode: 1 };
  }
}

async function contextClearAction(ctx: CommandContext): Promise<CommandResult> {
  const force = ctx.flags.force || false;

  if (!force) {
    output.writeln();
    output.printWarning('This will permanently delete all context.');
    output.writeln('Use --force to confirm.');
    output.writeln();
    return { success: false, exitCode: 1 };
  }

  const before = contextManager.getContext();
  contextManager.clear();

  output.writeln();
  output.printSuccess(`Cleared ${before.messages.length} messages (${formatTokens(before.totalTokens)} tokens)`);
  output.writeln();

  return { success: true };
}

async function contextAddAction(ctx: CommandContext): Promise<CommandResult> {
  const role = (ctx.args[0] as 'user' | 'assistant' | 'system') || 'user';
  const content = ctx.args.slice(1).join(' ');

  if (!content) {
    output.printError('Message content required');
    output.printInfo('Usage: mroute context add <role> <message>');
    return { success: false, exitCode: 1 };
  }

  const validRoles = ['user', 'assistant', 'system'];
  if (!validRoles.includes(role)) {
    output.printError(`Invalid role: ${role}`);
    output.printInfo(`Valid roles: ${validRoles.join(', ')}`);
    return { success: false, exitCode: 1 };
  }

  const message = contextManager.addMessage({
    role,
    content,
  });

  output.writeln();
  output.printSuccess(`Added ${role} message (${message.tokenCount || 0} tokens)`);
  output.writeln();

  // Show context status
  const context = contextManager.getContext();
  output.writeln(`  Total: ${context.messages.length} messages, ${formatTokens(context.totalTokens)} tokens`);

  if (context.usagePercent > 80) {
    output.writeln();
    output.printWarning(`Context at ${Math.round(context.usagePercent)}% capacity`);
  }

  output.writeln();
  return { success: true };
}

// Helper functions
function formatTokens(num: number): string {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'k';
  return num.toString();
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  }
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${mins}m`;
}

function formatDateTime(timestamp: Date | string): string {
  const date = new Date(timestamp);
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getPercent(part: number, total: number): string {
  if (total === 0) return '0%';
  return Math.round((part / total) * 100) + '%';
}

function getRoleColor(role: string): (text: string) => string {
  switch (role) {
    case 'user': return output.blue;
    case 'assistant': return output.purple;
    case 'system': return output.gray;
    case 'tool': return output.green;
    default: return output.dim;
  }
}

// Main context command
async function contextAction(ctx: CommandContext): Promise<CommandResult> {
  const context = contextManager.getContext();
  const stats = contextManager.getStats();

  output.writeln();
  output.writeln(output.bold('Context Management'));
  output.writeln();

  output.writeln(`  Messages: ${context.messages.length}`);
  output.writeln(`  Tokens: ${formatTokens(context.totalTokens)} / ${formatTokens(context.maxTokens)}`);
  output.writeln(`  Usage: ${Math.round(context.usagePercent)}%`);
  output.writeln();

  output.writeln(output.dim('Subcommands:'));
  output.writeln(`  ${output.highlight('show')}      Show full context window`);
  output.writeln(`  ${output.highlight('stats')}     Show token usage statistics`);
  output.writeln(`  ${output.highlight('compact')}   Compact the context window`);
  output.writeln(`  ${output.highlight('snip')}      Remove oldest N messages`);
  output.writeln(`  ${output.highlight('summary')}   Generate session summary`);
  output.writeln(`  ${output.highlight('add')}       Add a message to context`);
  output.writeln(`  ${output.highlight('clear')}     Clear all context`);
  output.writeln();

  return { success: true };
}

export const contextCommand: Command = {
  name: 'context',
  description: 'Manage conversation context and token usage',
  category: 'core',
  aliases: ['ctx'],
  options: [
    { name: 'verbose', short: 'v', description: 'Verbose output', type: 'boolean' },
    { name: 'json', description: 'Output in JSON', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'show',
      description: 'Show current context window',
      aliases: ['view', 'list'],
      options: [
        { name: 'verbose', short: 'v', description: 'Show all messages', type: 'boolean' },
      ],
      action: contextShowAction,
    },
    {
      name: 'stats',
      description: 'Show token usage statistics',
      aliases: ['statistics', 'usage'],
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: contextStatsAction,
    },
    {
      name: 'compact',
      description: 'Compact context window',
      options: [
        { name: 'strategy', short: 's', description: 'Strategy (snip/microcompact/reactive/summary)', type: 'string', default: 'reactive' },
        { name: 'preserve-recent', description: 'Messages to preserve', type: 'number', default: 4 },
        { name: 'preserve-system', description: 'Keep system messages', type: 'boolean', default: true },
        { name: 'summary', description: 'Generate summary', type: 'boolean' },
      ],
      action: contextCompactAction,
    },
    {
      name: 'snip',
      description: 'Remove oldest N messages',
      args: [{ name: 'count', description: 'Number of messages to remove', type: 'string' }],
      action: contextSnipAction,
    },
    {
      name: 'summary',
      description: 'Generate session summary',
      options: [
        { name: 'full', short: 'f', description: 'Show full exchanges', type: 'boolean' },
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: contextSummaryAction,
    },
    {
      name: 'add',
      description: 'Add a message to context',
      args: [
        { name: 'role', description: 'Message role (user/assistant/system)', type: 'string' },
        { name: 'content', description: 'Message content', type: 'string' },
      ],
      action: contextAddAction,
    },
    {
      name: 'clear',
      description: 'Clear all context',
      options: [
        { name: 'force', short: 'f', description: 'Confirm clear', type: 'boolean' },
      ],
      action: contextClearAction,
    },
  ],
  examples: [
    { command: 'mroute context show', description: 'Show context window' },
    { command: 'mroute context stats', description: 'Show usage statistics' },
    { command: 'mroute context compact reactive', description: 'Auto-compact context' },
    { command: 'mroute context snip 5', description: 'Remove 5 oldest messages' },
    { command: 'mroute context summary', description: 'Generate session summary' },
    { command: 'mroute context clear --force', description: 'Clear all context' },
  ],
  action: contextAction,
};
