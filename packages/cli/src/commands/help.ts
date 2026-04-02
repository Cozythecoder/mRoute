/**
 * Help Command - Show help for commands
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const helpCommand: Command = {
  name: 'help',
  description: 'Show help for commands',
  category: 'utility',
  aliases: ['h'],
  options: [
    {
      name: 'command',
      short: 'c',
      description: 'Specific command to get help for',
      type: 'string'
    }
  ],
  examples: [
    {
      command: 'mroute help',
      description: 'Show general help'
    },
    {
      command: 'mroute help --command compact',
      description: 'Show help for compact command'
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const commandName = ctx.flags.command as string | undefined;

    if (commandName) {
      // Show specific command help
      output.writeln(output.bold(`\nHelp: ${commandName}\n`));
      output.writeln(output.dim('For detailed command help, run:'));
      output.writeln(`  mroute ${commandName} --help`);
      output.writeln();
      output.writeln('Or visit: https://docs.mroute.dev/commands/' + commandName);
      return { success: true };
    }

    // Show general help with slash commands
    output.writeln(output.bold('\nmRoute CLI - Available Commands\n'));

    const categories = {
      core: 'Core Commands',
      memory: 'Context & Memory',
      agent: 'Agent Commands',
      utility: 'Utilities',
      config: 'Configuration'
    };

    // Slash commands reference
    output.writeln(output.bold('Slash Commands (Chat Interface):'));
    output.writeln();

    const slashCommands = [
      { cmd: '/compact', desc: 'Compact conversation history' },
      { cmd: '/context', desc: 'Show current context info' },
      { cmd: '/summary', desc: 'Generate conversation summary' },
      { cmd: '/branch', desc: 'Create new session branch' },
      { cmd: '/resume', desc: 'Resume previous session' },
      { cmd: '/agents', desc: 'List and manage agents' },
      { cmd: '/tasks', desc: 'List and manage tasks' },
      { cmd: '/skills', desc: 'List available skills' },
      { cmd: '/cost', desc: 'Show cost statistics' },
      { cmd: '/help', desc: 'Show this help' },
      { cmd: '/clear', desc: 'Clear the screen' },
      { cmd: '/exit', desc: 'Exit the session' }
    ];

    for (const { cmd, desc } of slashCommands) {
      output.writeln(`  ${output.highlight(cmd.padEnd(12))} ${desc}`);
    }

    output.writeln();
    output.writeln(output.dim('Use /help <command> for more details on any command'));
    output.writeln();

    output.writeln(output.bold('CLI Commands:'));
    output.writeln(`  Run ${output.highlight('mroute --help')} to see all CLI commands`);
    output.writeln();

    output.writeln(output.bold('Quick Links:'));
    output.writeln(`  Documentation: ${output.dim('https://docs.mroute.dev')}`);
    output.writeln(`  Issues: ${output.dim('https://github.com/mroute/mroute/issues')}`);
    output.writeln();

    return { success: true };
  }
};
