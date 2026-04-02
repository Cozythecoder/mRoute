/**
 * Search Command - mRoute CLI
 * Unified search for files, content, transcripts, and tools
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, select, input, confirm } from '../index.js';
import { readFile } from 'node:fs/promises';
import { glob } from 'glob';
import {
  interactiveSearch,
  terminalSearch,
  terminalContentSearch,
  type InteractiveSearchOptions,
} from '../search/interactive.js';
import {
  fuzzySearch,
  searchContent as searchContentCore,
  searchTranscripts as searchTranscriptsCore,
  searchTools as searchToolsCore,
  type FuzzySearchResult,
  type ContentSearchResult,
  type TranscriptSearchResult,
  type ToolMatch,
  type FileEntry,
  type TranscriptSession,
  type ToolDefinition,
} from '@mroute/core/search';

export const searchCommand: Command = {
  name: 'search',
  description: 'Search files, content, transcripts, and tools',
  category: 'utility',
  aliases: ['find', 'grep'],
  options: [
    {
      name: 'type',
      short: 't',
      description: 'Search type: files, content, transcript, tools',
      type: 'string',
      choices: ['files', 'content', 'transcript', 'tools'],
      default: 'files',
    },
    {
      name: 'interactive',
      short: 'i',
      description: 'Use interactive fuzzy finder',
      type: 'boolean',
      default: false,
    },
    {
      name: 'query',
      short: 'q',
      description: 'Search query',
      type: 'string',
    },
    {
      name: 'path',
      short: 'p',
      description: 'Limit search to specific path pattern',
      type: 'string',
    },
    {
      name: 'limit',
      short: 'l',
      description: 'Maximum number of results',
      type: 'number',
      default: 20,
    },
    {
      name: 'json',
      short: 'j',
      description: 'Output results as JSON',
      type: 'boolean',
      default: false,
    },
    {
      name: 'context',
      short: 'c',
      description: 'Number of context lines for content search',
      type: 'number',
      default: 2,
    },
  ],
  examples: [
    {
      command: 'search -t files -q "search.ts"',
      description: 'Search for files matching "search.ts"',
    },
    {
      command: 'search -i',
      description: 'Open interactive file finder',
    },
    {
      command: 'search -t content -q "function" -p "*.ts"',
      description: 'Search for "function" in TypeScript files',
    },
    {
      command: 'search -t transcript -q "error"',
      description: 'Search conversation history for "error"',
    },
    {
      command: 'search -t tools -q "git"',
      description: 'Search for tools related to "git"',
    },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const type = (ctx.flags.type as string) || 'files';
    const interactive = ctx.flags.interactive === true;
    let query = ctx.flags.query as string | undefined;
    const path = ctx.flags.path as string | undefined;
    const limit = parseInt(String(ctx.flags.limit || '20'));
    const json = ctx.flags.json === true;
    const context = parseInt(String(ctx.flags.context || '2'));

    // Validate search type
    const validTypes = ['files', 'content', 'transcript', 'tools'];
    if (!validTypes.includes(type)) {
      output.printError(`Invalid search type: ${type}`);
      output.writeln(`Valid types: ${validTypes.join(', ')}`);
      return { success: false, exitCode: 1 };
    }

    // Interactive mode
    if (interactive) {
      return runInteractiveSearch(type, limit, ctx);
    }

    // Get query if not provided
    if (!query) {
      if (!ctx.interactive) {
        output.printError('Query required in non-interactive mode');
        return { success: false, exitCode: 1 };
      }

      query = await input({
        message: `Search ${type}:`,
        placeholder: `Enter ${type} search term...`,
      });

      if (!query) {
        output.printWarning('Search cancelled');
        return { success: true };
      }
    }

    // Execute search based on type
    switch (type) {
      case 'files':
        return searchFiles(query, { path, limit, json }, ctx);
      case 'content':
        return searchContent(query, { path, limit, json, context }, ctx);
      case 'transcript':
        return searchTranscripts(query, { limit, json });
      case 'tools':
        return searchTools(query, { limit, json });
      default:
        return { success: false, exitCode: 1 };
    }
  },
};

/**
 * Run interactive fuzzy search
 */
async function runInteractiveSearch(
  type: string,
  limit: number,
  ctx: CommandContext
): Promise<CommandResult> {
  // Gather items to search
  let items: string[] = [];

  if (type === 'files') {
    // Index files
    output.printInfo('Indexing files...');
    items = await indexFiles(ctx.cwd);
  }

  const options: InteractiveSearchOptions = {
    type: type as 'files' | 'content' | 'transcript' | 'tools',
    items,
    limit,
  };

  const selection = await interactiveSearch(options);

  if (selection) {
    output.printSuccess(`Selected: ${selection.value}`);
    return { success: true, data: selection };
  }

  output.printWarning('No selection made');
  return { success: true };
}

/**
 * Search files with fuzzy matching
 */
async function searchFiles(
  query: string,
  options: { path?: string; limit: number; json: boolean },
  ctx: CommandContext
): Promise<CommandResult> {
  const files = await indexFiles(ctx.cwd, options.path);

  const results = fuzzySearch(query, files, {
    limit: options.limit,
    threshold: 0,
  });

  if (options.json) {
    output.printJson(results);
    return { success: true };
  }

  if (results.length === 0) {
    output.printWarning(`No files matching "${query}"`);
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold(`Found ${results.length} file${results.length === 1 ? '' : 's'}:`));
  output.writeln();

  for (const result of results) {
    const highlighted = highlightFilePath(result.item, result.matches);
    output.writeln(`  ${output.highlight(highlighted)}`);
    output.writeln(`    ${output.dim(`Score: ${Math.round(result.score)} | Rank: ${result.rank}`)}`);
    output.writeln();
  }

  return { success: true, data: results };
}

/**
 * Search content with grep-style matching
 */
async function searchContent(
  query: string,
  options: { path?: string; limit: number; json: boolean; context: number },
  ctx: CommandContext
): Promise<CommandResult> {
  // Build content map
  const contentMap = new Map<string, string>();
  const files = await indexFiles(ctx.cwd, options.path);

  output.printInfo(`Indexing ${files.length} files...`);

  for (const file of files.slice(0, 100)) { // Limit for performance
    try {
      const content = await readFile(`${ctx.cwd}/${file}`, 'utf-8');
      contentMap.set(file, content);
    } catch {
      // Skip files that can't be read
    }
  }

  const results = await searchContentCore(contentMap, {
    pattern: query,
    contextLines: options.context,
    maxResults: options.limit,
  });

  if (options.json) {
    output.printJson(results);
    return { success: true };
  }

  if (results.length === 0) {
    output.printWarning(`No content matching "${query}"`);
    return { success: true };
  }

  let totalMatches = 0;
  results.forEach(r => (totalMatches += r.totalMatches));

  output.writeln();
  output.writeln(output.bold(`${totalMatches} matches in ${results.length} file${results.length === 1 ? '' : 's'}:`));
  output.writeln();

  for (let i = 0; i < results.length; i++) {
    const fileResult = results[i]!;
    output.writeln(`${i + 1}. ${output.highlight(fileResult.file)}`);

    for (const match of fileResult.matches.slice(0, 5)) {
      output.writeln(`   ${output.highlight(`${match.line}:${match.column}`)}`);

      // Show match with context
      const lines = match.text.split('\n');
      const matchLine = lines[0]!;
      const beforeMatch = matchLine.slice(0, match.matchIndex);
      const matchText = matchLine.slice(match.matchIndex, match.matchIndex + match.matchLength);
      const afterMatch = matchLine.slice(match.matchIndex + match.matchLength);

      output.writeln(
        `   ${beforeMatch}${output.bold(output.yellow(matchText))}${afterMatch}`
      );
    }

    if (fileResult.matches.length > 5) {
      output.writeln(
        `   ${output.dim(`... and ${fileResult.matches.length - 5} more matches`)}`
      );
    }

    output.writeln();
  }

  return { success: true, data: results };
}

/**
 * Search transcripts
 */
async function searchTranscripts(
  query: string,
  options: { limit: number; json: boolean }
): Promise<CommandResult> {
  // In real implementation, load from storage
  const sessions: TranscriptSession[] = [];

  const results = searchTranscriptsCore(sessions, {
    query,
    limit: options.limit,
  });

  if (options.json) {
    output.printJson(results);
    return { success: true };
  }

  if (results.length === 0) {
    output.printWarning(`No transcript messages matching "${query}"`);
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold(`Found ${results.length} session${results.length === 1 ? '' : 's'}:`));
  output.writeln();

  for (const result of results) {
    const title = result.session.title || 'Untitled Session';
    output.writeln(output.highlight(title));
    output.writeln(output.dim(`${result.totalMatches} matches`));

    for (const match of result.matches.slice(0, 5)) {
      output.writeln(`  [${match.message.role}] ${match.snippet.slice(0, 60)}...`);
    }

    output.writeln();
  }

  return { success: true, data: results };
}

/**
 * Search tools
 */
async function searchTools(
  query: string,
  options: { limit: number; json: boolean }
): Promise<CommandResult> {
  // In real implementation, load from registry
  const tools: ToolDefinition[] = [];

  const results = searchToolsCore(tools, {
    query,
    limit: options.limit,
  });

  if (options.json) {
    output.printJson(results);
    return { success: true };
  }

  if (results.length === 0) {
    output.printWarning(`No tools matching "${query}"`);
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold(`Found ${results.length} tool${results.length === 1 ? '' : 's'}:`));
  output.writeln();

  for (const result of results) {
    const tool = result.tool;
    output.writeln(`${output.highlight(tool.name)} ${output.dim(`[${result.matchType}]`)}`);

    if (tool.description) {
      output.writeln(`  ${tool.description}`);
    }

    if (tool.category) {
      output.writeln(`  ${output.dim(`Category: ${tool.category}`)}`);
    }

    output.writeln();
  }

  return { success: true, data: results };
}

/**
 * Index files in the project
 */
async function indexFiles(cwd: string, pattern?: string): Promise<string[]> {
  const globPattern = pattern || '**/*.{ts,tsx,js,jsx,vue,json,md,css,scss,yml,yaml,sh}';
  const ignore = ['node_modules/**', '.git/**', 'dist/**', 'build/**', '.next/**'];

  try {
    const files = await glob(globPattern, {
      cwd,
      ignore,
      absolute: false,
    });

    return files;
  } catch {
    return [];
  }
}

/**
 * Highlight file path with matched characters
 */
function highlightFilePath(path: string, matches: number[]): string {
  if (matches.length === 0) return path;

  let result = '';
  let lastIndex = 0;

  for (const matchIndex of matches) {
    if (matchIndex > lastIndex) {
      result += path.slice(lastIndex, matchIndex);
    }
    result += output.yellow(path[matchIndex]!);
    lastIndex = matchIndex + 1;
  }

  if (lastIndex < path.length) {
    result += path.slice(lastIndex);
  }

  return result;
}
