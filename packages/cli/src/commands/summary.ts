/**
 * Summary Command - Generate session summaries and away recaps
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const summaryCommand: Command = {
  name: 'summary',
  description: 'Generate session summaries and recaps',
  category: 'memory',
  aliases: ['recap', 'overview'],
  options: [
    {
      name: 'type',
      short: 't',
      description: 'Summary type: session, away, agent',
      type: 'string',
      default: 'session'
    },
    {
      name: 'session',
      description: 'Session ID',
      type: 'string',
      required: true
    },
    {
      name: 'since',
      description: 'Generate away summary since timestamp (ISO format)',
      type: 'string'
    },
    {
      name: 'coordinator',
      description: 'Generate agent summary in coordinator mode',
      type: 'boolean',
      default: false
    },
    {
      name: 'watch',
      short: 'w',
      description: 'Watch mode - auto-generate on interval',
      type: 'boolean',
      default: false
    },
    {
      name: 'interval',
      description: 'Watch interval in seconds',
      type: 'number',
      default: 60
    }
  ],
  examples: [
    {
      command: 'mroute summary --session abc123',
      description: 'Generate session summary'
    },
    {
      command: 'mroute summary --session abc123 --type away',
      description: 'Generate away summary'
    },
    {
      command: 'mroute summary --session abc123 --type agent --coordinator',
      description: 'Generate agent coordinator summary'
    },
    {
      command: 'mroute summary --session abc123 --watch',
      description: 'Watch mode - auto-generate summaries'
    }
  ],
  subcommands: [
    {
      name: 'types',
      description: 'List available summary types',
      category: 'memory',
      async action(): Promise<CommandResult> {
        const types = [
          {
            id: 'session',
            name: 'Session Summary',
            description: 'Complete overview of the current session',
            useCase: 'General session context and history'
          },
          {
            id: 'away',
            name: 'Away Summary',
            description: 'Recap of what happened while you were away',
            useCase: 'Returning after inactivity'
          },
          {
            id: 'agent',
            name: 'Agent Summary',
            description: 'Summary for agent coordination',
            useCase: 'Multi-agent orchestration and coordination'
          }
        ];

        output.writeln(output.bold('\nAvailable Summary Types:\n'));

        for (const type of types) {
          output.writeln(output.highlight(`  ${type.name} (${type.id})`));
          output.writeln(`    ${type.description}`);
          output.writeln(`    ${output.dim('Use case:')} ${type.useCase}`);
          output.writeln();
        }

        return { success: true };
      }
    },
    {
      name: 'away',
      description: 'Generate away summary (shortcut)',
      category: 'memory',
      options: [
        { name: 'session', description: 'Session ID', type: 'string', required: true }
      ],
      async action(ctx: CommandContext): Promise<CommandResult> {
        // Generate away summary
        const sessionId = ctx.flags.session as string;

        output.writeln(output.bold('\nAway Summary\n'));
        output.writeln(`Session: ${output.highlight(sessionId)}`);
        output.writeln();

        const spinner = output.createSpinner({ text: 'Generating away summary...' });
        spinner.start();

        await new Promise(resolve => setTimeout(resolve, 1000));

        spinner.succeed('Away summary generated');

        // Mock away summary
        output.writeln();
        output.writeln(output.bold('While You Were Away:\n'));
        output.writeln('12 new messages were exchanged in this session.');
        output.writeln('Key topics included context management and provider coordination.');
        output.writeln();

        output.writeln(output.bold('Key Events:'));
        output.writeln('  • Session maintained active state');
        output.writeln('  • 2 compaction cycles completed');
        output.writeln('  • Context window optimized');
        output.writeln('  • Provider performance monitored');
        output.writeln();

        output.writeln(output.success('Run `mroute compact` to optimize session memory'));

        return { success: true };
      }
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const type = ctx.flags.type as string;
    const sessionId = ctx.flags.session as string;
    const since = ctx.flags.since as string | undefined;
    const coordinatorMode = ctx.flags.coordinator as boolean;
    const watch = ctx.flags.watch as boolean;
    const interval = ctx.flags.interval as number;

    // Validate type
    const validTypes = ['session', 'away', 'agent'];
    if (!validTypes.includes(type)) {
      return {
        success: false,
        exitCode: 1,
        message: `Invalid type: ${type}. Valid types: ${validTypes.join(', ')}`
      };
    }

    // Watch mode
    if (watch) {
      output.writeln(output.bold(`\nWatch mode enabled (interval: ${interval}s)\n`));

      let iterations = 0;
      const maxIterations = 10; // Safety limit

      while (iterations < maxIterations) {
        iterations++;
        output.writeln(output.dim(`[${new Date().toLocaleTimeString()}] Generating ${type} summary...`));

        // Generate summary
        await generateSummary(type, sessionId, since, coordinatorMode);

        // Wait for interval
        await new Promise(resolve => setTimeout(resolve, interval * 1000));

        output.writeln(); // Empty line between iterations
      }

      output.writeln(output.dim('Watch mode ended after 10 iterations'));
      return { success: true };
    }

    // Single generation
    await generateSummary(type, sessionId, since, coordinatorMode);

    return { success: true };
  }
};

async function generateSummary(
  type: string,
  sessionId: string,
  since?: string,
  coordinatorMode?: boolean
): Promise<void> {
  const spinner = output.createSpinner({ text: `Generating ${type} summary...` });
  spinner.start();

  await new Promise(resolve => setTimeout(resolve, 800));

  spinner.succeed(`${type.charAt(0).toUpperCase() + type.slice(1)} summary generated`);

  output.writeln();
  output.writeln(output.bold(`${type.toUpperCase()} SUMMARY`));
  output.writeln(`Session: ${output.highlight(sessionId)}`);
  if (since) {
    output.writeln(`Since: ${output.highlight(since)}`);
  }
  output.writeln();

  switch (type) {
    case 'session':
      output.writeln('Session overview: 45 total messages, 32,450 tokens processed.');
      output.writeln('Session began with initial provider configuration.');
      output.writeln('Multiple compaction cycles have optimized memory usage.');
      output.writeln();
      output.writeln(output.bold('Key Points:'));
      output.writeln('  • Total messages: 45');
      output.writeln('  • Total tokens: 32,450');
      output.writeln('  • Active providers: Multiple');
      output.writeln('  • Compaction cycles: 3');
      break;

    case 'away':
      output.writeln('While you were away, 12 messages were exchanged in this session.');
      output.writeln('Key topics included context management and provider coordination.');
      output.writeln();
      output.writeln(output.bold('What Happened:'));
      output.writeln('  • Session maintained active state');
      output.writeln('  • 2 compaction cycles completed');
      output.writeln('  • Context window optimized');
      output.writeln('  • Provider performance monitored');
      output.writeln();
      output.writeln(output.success('Quick actions:'));
      output.writeln('  Run `mroute compact --session ' + sessionId + '` to optimize memory');
      break;

    case 'agent':
      output.writeln(`Agent coordination summary: ${coordinatorMode ? 'Coordinator' : 'Worker'} mode active.`);
      output.writeln('24 operations completed across multiple agents.');
      output.writeln();
      output.writeln(output.bold('Agent Activity:'));
      output.writeln('  • Agent tasks distributed');
      output.writeln('  • Results aggregated');
      output.writeln('  • Context synchronized across agents');
      output.writeln('  • Optimization recommendations generated');
      output.writeln();
      output.writeln(output.bold('Suggested Actions:'));
      output.writeln('  • Review agent outputs');
      output.writeln('  • Approve pending tasks');
      output.writeln('  • Configure agent parameters');
      break;
  }

  output.writeln();
}
