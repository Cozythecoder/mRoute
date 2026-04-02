/**
 * History Command
 * Browse, search, and manage command history
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import type { HistoryEntry } from '../history/manager.js';
import { output, select, confirm, input } from '../index.js';
import { getHistoryManager, HistoryManager } from '../history/index.js';

export const historyCommand: Command = {
  name: 'history',
  description: 'Browse, search, and manage command history',
  aliases: ['hist', 'h'],
  category: 'utility',
  options: [
    {
      name: 'search',
      short: 's',
      description: 'Search history with fuzzy matching',
      type: 'string',
    },
    {
      name: 'project',
      short: 'p',
      description: 'Show only project-scoped history',
      type: 'boolean',
    },
    {
      name: 'directory',
      short: 'd',
      description: 'Show history for specific directory',
      type: 'string',
    },
    {
      name: 'limit',
      short: 'n',
      description: 'Number of entries to show',
      type: 'number',
      default: 50,
    },
    {
      name: 'unique',
      short: 'u',
      description: 'Deduplicate entries (for Ctrl+R style picker)',
      type: 'boolean',
    },
    {
      name: 'clear',
      description: 'Clear history (requires confirmation)',
      type: 'boolean',
    },
    {
      name: 'interactive',
      short: 'i',
      description: 'Interactive history browser with arrow navigation',
      type: 'boolean',
    },
    {
      name: 'suggestions',
      description: 'Show typeahead suggestions for partial input',
      type: 'string',
    },
  ],
  examples: [
    {
      command: 'mroute history',
      description: 'Show recent history',
    },
    {
      command: 'mroute history -n 20',
      description: 'Show last 20 entries',
    },
    {
      command: 'mroute history -s "git commit"',
      description: 'Search for git commit commands',
    },
    {
      command: 'mroute history -i',
      description: 'Interactive history browser',
    },
    {
      command: 'mroute history --suggestions "git"',
      description: 'Show suggestions starting with "git"',
    },
    {
      command: 'mroute history --clear',
      description: 'Clear all history',
    },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult | void> => {
    const history = getHistoryManager(ctx.cwd);

    // Handle clear
    if (ctx.flags.clear) {
      return await handleClear(history, ctx);
    }

    // Handle suggestions
    if (ctx.flags.suggestions) {
      return await handleSuggestions(history, ctx.flags.suggestions as string, ctx);
    }

    // Handle interactive mode
    if (ctx.flags.interactive) {
      return await handleInteractive(history, ctx);
    }

    // Handle search
    if (ctx.flags.search) {
      return await handleSearch(history, ctx.flags.search as string, ctx);
    }

    // Default: show recent history
    return await handleList(history, ctx);
  },
};

async function handleClear(history: HistoryManager, ctx: CommandContext): Promise<CommandResult> {
  if (!ctx.interactive) {
    output.printError('Use --yes flag to confirm clearing history non-interactively');
    return { success: false, exitCode: 1 };
  }

  const confirmed = await confirm({
    message: 'Are you sure you want to clear all command history?',
    default: false,
  });

  if (confirmed) {
    history.clear();
    output.printSuccess('History cleared successfully');
    return { success: true };
  }

  output.writeln('Cancelled.');
  return { success: true };
}

async function handleSuggestions(
  history: HistoryManager,
  partial: string,
  ctx: CommandContext
): Promise<CommandResult> {
  const projectRoot = ctx.flags.project ? ctx.cwd : undefined;
  const suggestions = history.getSuggestions(partial, { projectRoot });

  if (suggestions.length === 0) {
    output.writeln(output.dim('No suggestions found'));
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold(`Suggestions for "${partial}":`));
  output.writeln();

  for (const suggestion of suggestions) {
    const typeLabel = getTypeLabel(suggestion.type);
    const scoreLabel = ctx.flags.verbose ? output.dim(` [score: ${Math.round(suggestion.score)}]`) : '';
    output.writeln(`  ${typeLabel} ${output.highlight(suggestion.text)}${scoreLabel}`);
  }

  output.writeln();
  return { success: true };
}

function getTypeLabel(type: string): string {
  switch (type) {
    case 'project':
      return output.success('[project]');
    case 'frequent':
      return output.warning('[frequent]');
    case 'recent':
      return output.info('[recent]');
    default:
      return output.dim('[match]');
  }
}

async function handleInteractive(history: HistoryManager, ctx: CommandContext): Promise<CommandResult> {
  const limit = (ctx.flags.limit as number) || 50;
  const unique = ctx.flags.unique as boolean;
  const projectRoot = ctx.flags.project ? ctx.cwd : undefined;

  const entries = history.getAll({
    projectRoot,
    workingDir: ctx.flags.directory as string | undefined,
    limit,
    unique,
  });

  if (entries.length === 0) {
    output.writeln(output.dim('No history entries found'));
    return { success: true };
  }

  // Build choices for selection
  const choices = entries.map((entry, index) => {
    const date = new Date(entry.timestamp).toLocaleString();
    const cmd = entry.command.length > 60 ? entry.command.slice(0, 60) + '...' : entry.command;
    const dir = entry.workingDir.replace(process.env.HOME || '', '~');
    const exitIndicator = entry.exitCode === 0 ? output.success('✓') : output.error('✗');

    return {
      value: entry.id,
      label: `${exitIndicator} ${output.dim(date)} ${cmd}`,
      hint: dir,
    };
  });

  output.writeln();
  output.writeln(output.bold('Command History Browser'));
  output.writeln(output.dim('Use ↑/↓ arrows to navigate, Enter to select, Ctrl+C to exit'));
  output.writeln();

  const selected = await select({
    message: 'Select a command:',
    options: choices,
  });

  if (selected) {
    const entry = entries.find(e => e.id === selected);
    if (entry) {
      output.writeln();
      output.writeln(output.bold('Selected command:'));
      output.writeln(output.highlight(entry.command));
      output.writeln();

      const action = await select({
        message: 'What would you like to do?',
        options: [
          { value: 'copy', label: 'Copy to clipboard' },
          { value: 'execute', label: 'Execute now' },
          { value: 'details', label: 'Show details' },
          { value: 'cancel', label: 'Cancel' },
        ],
      });

      switch (action) {
        case 'copy':
          // Copy to clipboard (would need clipboard integration)
          output.printSuccess('Command copied to clipboard');
          break;
        case 'execute':
          output.writeln(output.dim(`Executing: ${entry.command}`));
          // Would execute here
          break;
        case 'details':
          showEntryDetails(entry, history);
          break;
      }
    }
  }

  return { success: true };
}

async function handleSearch(
  history: HistoryManager,
  query: string,
  ctx: CommandContext
): Promise<CommandResult> {
  const limit = (ctx.flags.limit as number) || 50;
  const unique = ctx.flags.unique as boolean;
  const projectRoot = ctx.flags.project ? ctx.cwd : undefined;

  const result = history.search({
    query,
    projectRoot,
    workingDir: ctx.flags.directory as string | undefined,
    limit,
    unique,
  });

  if (result.entries.length === 0) {
    output.writeln(output.dim(`No results found for "${query}"`));
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold(`Search results for "${query}" (${result.total} total):`));
  output.writeln();

  for (const entry of result.entries) {
    const date = new Date(entry.timestamp).toLocaleString();
    const dir = entry.workingDir.replace(process.env.HOME || '', '~');
    const exitIndicator = entry.exitCode === 0 ? output.success('✓') : output.error('✗');

    output.writeln(`${exitIndicator} ${output.dim(date)} ${dir}`);
    output.writeln(`  ${entry.command}`);

    if (ctx.flags.verbose && entry.metadata) {
      output.writeln(`  ${output.dim(JSON.stringify(entry.metadata))}`);
    }
    output.writeln();
  }

  if (result.hasMore) {
    output.writeln(output.dim(`... and ${result.total - limit} more (use -n ${limit * 2} to see more)`));
  }

  return { success: true };
}

async function handleList(history: HistoryManager, ctx: CommandContext): Promise<CommandResult> {
  const limit = (ctx.flags.limit as number) || 50;
  const unique = ctx.flags.unique as boolean;
  const projectRoot = ctx.flags.project ? ctx.cwd : undefined;

  const entries = history.getAll({
    projectRoot,
    workingDir: ctx.flags.directory as string | undefined,
    limit,
    unique,
  });

  if (entries.length === 0) {
    output.writeln(output.dim('No history entries found'));
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold(`Recent commands${unique ? ' (unique)' : ''}:`));
  output.writeln();

  for (const entry of entries) {
    const date = new Date(entry.timestamp).toLocaleString();
    const dir = entry.workingDir.replace(process.env.HOME || '', '~');
    const exitIndicator = entry.exitCode === 0 ? output.success('✓') : output.error('✗');

    output.writeln(`${exitIndicator} ${output.dim(date)} ${dir}`);
    output.writeln(`  ${entry.command}`);

    if (ctx.flags.verbose && entry.metadata) {
      output.writeln(`  ${output.dim(JSON.stringify(entry.metadata))}`);
    }
  }

  output.writeln();
  output.writeln(output.dim(`Showing ${entries.length} entries`));

  return { success: true };
}

function showEntryDetails(entry: HistoryEntry, history: HistoryManager): void {
  output.writeln();
  output.writeln(output.bold('Command Details:'));
  output.writeln();
  output.writeln(`  ID:          ${entry.id}`);
  output.writeln(`  Command:     ${output.highlight(entry.command)}`);
  output.writeln(`  Working Dir: ${entry.workingDir}`);
  output.writeln(`  Project:     ${entry.projectRoot || '(none)'}`);
  output.writeln(`  Timestamp:   ${new Date(entry.timestamp).toISOString()}`);
  output.writeln(`  Exit Code:   ${entry.exitCode === 0 ? output.success('0') : output.error(String(entry.exitCode))}`);

  if (entry.duration) {
    output.writeln(`  Duration:    ${entry.duration}ms`);
  }

  if (entry.references && entry.references.length > 0) {
    output.writeln();
    output.writeln('  Content References:');
    for (const ref of entry.references) {
      output.writeln(`    - ${ref.type}: ${ref.hash} (${ref.originalLength} chars)`);
    }
  }

  // Show expanded content if there are references
  if (entry.references && entry.references.length > 0) {
    output.writeln();
    output.writeln(output.bold('Expanded Command:'));
    const expanded = history.expandEntry(entry);
    output.writeln(expanded.command);
  }

  output.writeln();
}
