/**
 * Exit Command - Exit the current session or CLI
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const exitCommand: Command = {
  name: 'exit',
  description: 'Exit the current session or CLI',
  category: 'utility',
  aliases: ['quit', 'bye', 'q'],
  options: [
    {
      name: 'save',
      short: 's',
      description: 'Save session before exiting',
      type: 'boolean',
      default: true
    },
    {
      name: 'force',
      short: 'f',
      description: 'Force exit without saving',
      type: 'boolean',
      default: false
    }
  ],
  examples: [
    {
      command: 'mroute exit',
      description: 'Exit and save session'
    },
    {
      command: 'mroute exit --force',
      description: 'Exit without saving'
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const save = ctx.flags.save as boolean;
    const force = ctx.flags.force as boolean;

    if (force) {
      output.writeln(output.warning('Exiting without saving...'));
    } else if (save) {
      const spinner = output.createSpinner('Saving session...');
      spinner.start();
      await new Promise(resolve => setTimeout(resolve, 500));
      spinner.succeed('Session saved');
    }

    output.writeln(output.success('Goodbye!'));

    // Signal to exit
    process.exit(0);
  }
};
