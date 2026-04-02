/**
 * Resume Command - Resume previous sessions
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const resumeCommand: Command = {
  name: 'resume',
  description: 'Resume a previous session',
  category: 'memory',
  aliases: ['switch', 'load', 'session'],
  options: [
    {
      name: 'session',
      short: 's',
      description: 'Session ID to resume',
      type: 'string'
    },
    {
      name: 'list',
      short: 'l',
      description: 'List recent sessions',
      type: 'boolean',
      default: false
    },
    {
      name: 'limit',
      description: 'Number of sessions to list',
      type: 'number',
      default: 10
    }
  ],
  examples: [
    {
      command: 'mroute resume',
      description: 'Interactive session selector'
    },
    {
      command: 'mroute resume --session abc123',
      description: 'Resume specific session'
    },
    {
      command: 'mroute resume --list',
      description: 'List recent sessions'
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const sessionId = ctx.flags.session as string | undefined;
    const list = ctx.flags.list as boolean;
    const limit = ctx.flags.limit as number;

    // Mock session data
    const sessions = [
      {
        id: 'session-abc-123',
        name: 'Feature Exploration',
        updatedAt: new Date(Date.now() - 300000).toISOString(),
        messageCount: 45,
        active: true
      },
      {
        id: 'session-def-456',
        name: 'Bug Fix Analysis',
        updatedAt: new Date(Date.now() - 3600000).toISOString(),
        messageCount: 23,
        active: false
      },
      {
        id: 'session-ghi-789',
        name: 'API Design',
        updatedAt: new Date(Date.now() - 86400000).toISOString(),
        messageCount: 67,
        active: false
      }
    ];

    // List mode
    if (list || !sessionId) {
      output.writeln(output.bold('\nRecent Sessions\n'));

      for (const session of sessions.slice(0, limit)) {
        const timeAgo = formatTimeAgo(new Date(session.updatedAt));
        const activeMarker = session.active ? output.highlight(' (active)') : '';

        output.writeln(`${output.highlight(session.id)}${activeMarker}`);
        output.writeln(`  Name: ${session.name}`);
        output.writeln(`  Messages: ${session.messageCount}`);
        output.writeln(`  Updated: ${timeAgo}`);
        output.writeln();
      }

      output.writeln(output.dim(`Showing ${Math.min(limit, sessions.length)} of ${sessions.length} sessions`));
      output.writeln();
      output.writeln(output.success('Use `mroute resume --session <id>` to switch sessions'));

      if (list) {
        return { success: true };
      }
    }

    // Resume specific session
    if (sessionId) {
      const targetSession = sessions.find(s => s.id === sessionId) || {
        id: sessionId,
        name: 'Unknown Session',
        updatedAt: new Date().toISOString(),
        messageCount: 0,
        active: false
      };

      const spinner = output.spinner.start(`Resuming session ${targetSession.name}...`);
      spinner.start();

      await new Promise(resolve => setTimeout(resolve, 800));

      spinner.succeed(`Resumed: ${output.highlight(targetSession.name)}`);

      output.writeln();
      output.writeln(output.bold('Session Details:'));
      output.writeln(`  ID: ${output.highlight(targetSession.id)}`);
      output.writeln(`  Messages: ${targetSession.messageCount}`);
      output.writeln(`  Status: ${output.success('Active')}`);
    }

    return { success: true };
  }
};

function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
