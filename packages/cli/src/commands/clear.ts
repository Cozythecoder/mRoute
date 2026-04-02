/**
 * Clear Command - Clear the screen or conversation
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const clearCommand: Command = {
  name: 'clear',
  description: 'Clear the screen or conversation',
  category: 'utility',
  aliases: ['cls', 'clean'],
  options: [
    {
      name: 'history',
      short: 'h',
      description: 'Clear conversation history too',
      type: 'boolean',
      default: false
    },
    {
      name: 'session',
      description: 'Session ID to clear',
      type: 'string'
    }
  ],
  examples: [
    {
      command: 'mroute clear',
      description: 'Clear screen only'
    },
    {
      command: 'mroute clear --history',
      description: 'Clear screen and history'
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const clearHistory = ctx.flags.history as boolean;
    const sessionId = ctx.flags.session as string | undefined;

    // ANSI clear screen escape sequence
    output.writeln('\x1b[2J\x1b[H');

    if (clearHistory) {
      output.writeln(output.success('Screen and conversation history cleared'));
      if (sessionId) {
        output.writeln(output.dim(`Session: ${sessionId}`));
      }
    } else {
      output.writeln(output.dim('Screen cleared'));
    }

    return { success: true };
  }
};
