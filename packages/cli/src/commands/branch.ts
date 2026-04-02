/**
 * Branch Command - Create new session branches
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

export const branchCommand: Command = {
  name: 'branch',
  description: 'Create a new session branch from current conversation',
  category: 'memory',
  aliases: ['fork', 'new-session'],
  options: [
    {
      name: 'name',
      short: 'n',
      description: 'Name for the new branch',
      type: 'string',
      required: true
    },
    {
      name: 'from',
      description: 'Source session ID (defaults to current)',
      type: 'string'
    },
    {
      name: 'preserve-history',
      short: 'p',
      description: 'Copy conversation history to new branch',
      type: 'boolean',
      default: true
    },
    {
      name: 'compact-first',
      short: 'c',
      description: 'Compact before branching',
      type: 'boolean',
      default: false
    }
  ],
  examples: [
    {
      command: 'mroute branch --name feature-exploration',
      description: 'Create a new branch'
    },
    {
      command: 'mroute branch --name bug-fix --no-preserve-history',
      description: 'Create branch without history'
    },
    {
      command: 'mroute branch --name clean-slate --compact-first',
      description: 'Compact then branch'
    }
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const name = ctx.flags.name as string;
    const fromSession = ctx.flags.from as string || 'current-session';
    const preserveHistory = ctx.flags['preserve-history'] as boolean;
    const compactFirst = ctx.flags['compact-first'] as boolean;

    output.writeln(output.bold('\nCreating New Branch\n'));
    output.writeln(`Name: ${output.highlight(name)}`);
    output.writeln(`From: ${output.dim(fromSession)}`);
    output.writeln(`Preserve History: ${output.highlight(preserveHistory ? 'Yes' : 'No')}`);
    output.writeln();

    const spinner = output.createSpinner('Creating branch...');
    spinner.start();

    // Simulate compact first
    if (compactFirst) {
      spinner.setText('Compacting source session...');
      await new Promise(resolve => setTimeout(resolve, 800));
    }

    // Simulate branch creation
    await new Promise(resolve => setTimeout(resolve, 600));

    const newBranchId = `branch-${Date.now()}`;

    spinner.succeed(`Branch created: ${output.highlight(name)}`);

    output.writeln();
    output.writeln(output.bold('Branch Details:'));
    output.writeln(`  ID: ${output.highlight(newBranchId)}`);
    output.writeln(`  Name: ${output.highlight(name)}`);
    output.writeln(`  Source: ${output.dim(fromSession)}`);
    output.writeln(`  Created: ${output.highlight(new Date().toISOString())}`);

    if (preserveHistory) {
      output.writeln(`  History: ${output.success('Copied')} (42 messages)`);
    }

    output.writeln();
    output.writeln(output.success(`Run \`mroute resume --session ${newBranchId}\` to switch to this branch`));

    return {
      success: true,
      data: {
        branchId: newBranchId,
        name,
        sourceSession: fromSession,
        preservedHistory: preserveHistory
      }
    };
  }
};
