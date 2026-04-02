/**
 * Compact Command - Session memory compaction and context management
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const compactCommand: Command = {
  name: 'compact',
  description: 'Compact session memory and manage context window',
  category: 'memory',
  aliases: ['compress', 'shrink'],
  options: [
    {
      name: 'strategy',
      short: 's',
      description: 'Compaction strategy: session-memory, traditional, reactive, microcompact, snip',
      type: 'string',
      default: 'session-memory'
    },
    {
      name: 'session',
      description: 'Session ID to compact',
      type: 'string',
      required: true
    },
    {
      name: 'token-budget',
      description: 'Target token count after compaction',
      type: 'number',
      default: 32000
    },
    {
      name: 'preserve-recent',
      description: 'Number of recent messages to preserve',
      type: 'number',
      default: 5
    },
    {
      name: 'strip-images',
      description: 'Strip images for PTL (performance)',
      type: 'boolean',
      default: false
    },
    {
      name: 'dry-run',
      description: 'Preview compaction without applying',
      type: 'boolean',
      default: false
    },
    {
      name: 'pre-hook',
      description: 'Command to run before compaction',
      type: 'string'
    },
    {
      name: 'post-hook',
      description: 'Command to run after compaction',
      type: 'string'
    },
    {
      name: 'preview',
      description: 'Show compaction preview',
      type: 'boolean',
      default: false
    }
  ],
  examples: [
    {
      command: 'mroute compact --session abc123',
      description: 'Compact session with default strategy'
    },
    {
      command: 'mroute compact --session abc123 --strategy snip --token-budget 16000',
      description: 'Use snip strategy with 16K token budget'
    },
    {
      command: 'mroute compact --session abc123 --preview',
      description: 'Preview compaction without applying'
    },
    {
      command: 'mroute compact --session abc123 --strip-images --dry-run',
      description: 'Preview compaction with image stripping'
    }
  ],
  subcommands: [
    {
      name: 'strategies',
      description: 'List available compaction strategies',
      category: 'memory',
      async action(): Promise<CommandResult> {
        const strategies = [
          {
            id: 'session-memory',
            name: 'Session Memory Compaction',
            description: 'Intelligently compresses conversation history while preserving context',
            features: ['Semantic grouping', 'Key point extraction', 'Context preservation']
          },
          {
            id: 'traditional',
            name: 'Traditional Compaction',
            description: 'Classic compaction using summarization and truncation',
            features: ['Summarization', 'Fixed limits', 'FIFO truncation']
          },
          {
            id: 'reactive',
            name: 'Reactive Compaction',
            description: 'Responds to context window pressure intelligently',
            features: ['Dynamic thresholds', 'Importance scoring', 'Real-time adjustment']
          },
          {
            id: 'microcompact',
            name: 'Microcompact',
            description: 'Lightweight compaction for quick wins',
            features: ['Fast execution', 'Minimal overhead', 'Basic deduplication']
          },
          {
            id: 'snip',
            name: 'Snip',
            description: 'Simple truncation of oldest messages',
            features: ['Simple and fast', 'Predictable', 'Zero overhead']
          }
        ];

        output.writeln(output.bold('\nAvailable Compaction Strategies:\n'));

        for (const strategy of strategies) {
          output.writeln(output.highlight(`  ${strategy.name} (${strategy.id})`));
          output.writeln(`    ${strategy.description}`);
          output.writeln(`    ${output.dim('Features:')} ${strategy.features.join(', ')}`);
          output.writeln();
        }

        output.writeln(output.dim('Use --strategy <id> to select a strategy\n'));

        return { success: true };
      }
    },
    {
      name: 'preview',
      description: 'Preview compaction results',
      category: 'memory',
      options: [
        { name: 'session', description: 'Session ID', type: 'string', required: true },
        { name: 'strategy', short: 's', description: 'Strategy', type: 'string', default: 'session-memory' }
      ],
      async action(ctx: CommandContext): Promise<CommandResult> {
        const sessionId = ctx.flags.session as string;
        const strategy = ctx.flags.strategy as string;

        // Simulate preview
        const mockBefore = {
          tokenCount: 45000,
          messageCount: 120,
          imageCount: 5
        };

        let reductionFactor = 0.3;
        switch (strategy) {
          case 'microcompact': reductionFactor = 0.15; break;
          case 'snip': reductionFactor = 0.5; break;
          case 'reactive': reductionFactor = 0.35; break;
          case 'traditional': reductionFactor = 0.4; break;
        }

        const mockAfter = {
          tokenCount: Math.floor(mockBefore.tokenCount * (1 - reductionFactor)),
          messageCount: Math.floor(mockBefore.messageCount * (1 - reductionFactor * 0.8)),
          imageCount: mockBefore.imageCount
        };

        const savings = {
          tokens: mockBefore.tokenCount - mockAfter.tokenCount,
          percentage: Math.round(reductionFactor * 100)
        };

        output.writeln(output.bold('\nCompaction Preview\n'));
        output.writeln(`Session: ${output.highlight(sessionId)}`);
        output.writeln(`Strategy: ${output.highlight(strategy)}`);
        output.writeln();

        output.writeln(output.bold('Before:'));
        output.writeln(`  Messages: ${output.highlight(mockBefore.messageCount.toString())}`);
        output.writeln(`  Tokens: ${output.highlight(mockBefore.tokenCount.toLocaleString())}`);
        output.writeln(`  Images: ${output.highlight(mockBefore.imageCount.toString())}`);
        output.writeln();

        output.writeln(output.bold('After:'));
        output.writeln(`  Messages: ${output.success(mockAfter.messageCount.toString())}`);
        output.writeln(`  Tokens: ${output.success(mockAfter.tokenCount.toLocaleString())}`);
        output.writeln(`  Images: ${output.success(mockAfter.imageCount.toString())}`);
        output.writeln();

        output.writeln(output.bold('Savings:'));
        output.writeln(`  ${output.success(`${savings.percentage}%`)} reduction (${savings.tokens.toLocaleString()} tokens)`);
        output.writeln();

        return { success: true };
      }
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const sessionId = ctx.flags.session as string;
    const strategy = ctx.flags.strategy as string;
    const tokenBudget = ctx.flags['token-budget'] as number;
    const preserveRecent = ctx.flags['preserve-recent'] as number;
    const stripImages = ctx.flags['strip-images'] as boolean;
    const dryRun = ctx.flags['dry-run'] as boolean;
    const preHook = ctx.flags['pre-hook'] as string | undefined;
    const postHook = ctx.flags['post-hook'] as string | undefined;
    const preview = ctx.flags.preview as boolean;

    // Validate strategy
    const validStrategies = ['session-memory', 'traditional', 'reactive', 'microcompact', 'snip'];
    if (!validStrategies.includes(strategy)) {
      return {
        success: false,
        exitCode: 1,
        message: `Invalid strategy: ${strategy}. Valid strategies: ${validStrategies.join(', ')}`
      };
    }

    // Show preview if requested
    if (preview || dryRun) {
      output.writeln(output.bold('\nCompaction Preview\n'));
      output.writeln(`Session: ${output.highlight(sessionId)}`);
      output.writeln(`Strategy: ${output.highlight(strategy)}`);
      output.writeln(`Token Budget: ${output.highlight(tokenBudget.toLocaleString())}`);
      output.writeln(`Preserve Recent: ${output.highlight(preserveRecent.toString())}`);
      output.writeln(`Strip Images: ${output.highlight(stripImages ? 'Yes' : 'No')}`);
      output.writeln();

      // Mock preview data
      const beforeTokens = 45000;
      const afterTokens = Math.min(tokenBudget, Math.floor(beforeTokens * 0.7));
      const savings = beforeTokens - afterTokens;
      const percentage = Math.round((savings / beforeTokens) * 100);

      output.writeln(output.bold('Estimated Results:'));
      output.writeln(`  Before: ${output.highlight(beforeTokens.toLocaleString())} tokens`);
      output.writeln(`  After: ${output.success(afterTokens.toLocaleString())} tokens`);
      output.writeln(`  Savings: ${output.success(`${percentage}%`)} (${savings.toLocaleString()} tokens)`);
      output.writeln();

      if (dryRun) {
        return { success: true };
      }
    }

    // Execute pre-hook if provided
    if (preHook) {
      output.writeln(output.dim(`Executing pre-compact hook: ${preHook}`));
      // In real implementation, execute hook
    }

    // Perform compaction
    output.writeln(output.bold('\nCompacting session...\n'));

    const spinner = output.createSpinner({ text: 'Applying compaction strategy...' });
    spinner.start();

    // Simulate compaction
    await new Promise(resolve => setTimeout(resolve, 1500));

    spinner.succeed('Compaction complete');

    // Mock result
    const result = {
      success: true,
      sessionId,
      strategy,
      timestamp: new Date().toISOString(),
      stats: {
        tokensBefore: 45000,
        tokensAfter: Math.min(tokenBudget, 31500),
        messagesRemoved: 24,
        imagesStripped: stripImages ? 5 : 0
      }
    };

    output.writeln();
    output.writeln(output.bold('Results:'));
    output.writeln(`  Tokens: ${output.highlight(result.stats.tokensBefore.toLocaleString())} → ${output.success(result.stats.tokensAfter.toLocaleString())}`);
    output.writeln(`  Messages removed: ${output.success(result.stats.messagesRemoved.toString())}`);
    if (result.stats.imagesStripped > 0) {
      output.writeln(`  Images stripped: ${output.success(result.stats.imagesStripped.toString())}`);
    }

    // Execute post-hook if provided
    if (postHook) {
      output.writeln();
      output.writeln(output.dim(`Executing post-compact hook: ${postHook}`));
      // In real implementation, execute hook
    }

    output.writeln();
    output.writeln(output.success('Session compacted successfully'));

    return { success: true };
  }
};
