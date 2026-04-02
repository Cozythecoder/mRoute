/**
 * Terminal Search Module
 * Interactive search UI and commands
 */

import { createInterface, type Interface } from 'node:readline';
import { stdin, stdout } from 'node:process';
import {
  fuzzySearch,
  searchContent,
  searchTranscripts,
  searchTools,
  highlightMatches,
  type FuzzySearchResult,
  type ContentSearchResult,
  type ContentSearchOptions,
  type TranscriptSearchResult,
  type TranscriptSession,
  type ToolMatch,
} from '@mroute/core/search';

export type { FuzzySearchResult, ContentSearchResult, TranscriptSearchResult, ToolMatch };

// ANSI escape codes
const ANSI = {
  clear: '\x1b[2J\x1b[0;0H',
  hideCursor: '\x1b[?25l',
  showCursor: '\x1b[?25h',
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',
  strikethrough: '\x1b[9m',
  // Colors
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  // Background colors
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
};

export interface InteractiveSearchOptions {
  type: 'files' | 'content' | 'transcript' | 'tools';
  items: string[];
  contentMap?: Map<string, string>;
  transcriptSessions?: TranscriptSession[];
  tools?: unknown[];
  placeholder?: string;
  limit?: number;
}

export interface SearchSelection {
  value: string;
  index: number;
  action: 'open' | 'copy' | 'preview';
}

interface SearchState {
  query: string;
  selectedIndex: number;
  results: unknown[];
  filteredResults: unknown[];
  isSearching: boolean;
}

/**
 * Interactive fuzzy finder for terminal
 */
export async function interactiveSearch(
  options: InteractiveSearchOptions
): Promise<SearchSelection | null> {
  const state: SearchState = {
    query: '',
    selectedIndex: 0,
    results: [],
    filteredResults: [],
    isSearching: false,
  };

  const rl = createInterface({ input: stdin, output: stdout });

  return new Promise((resolve) => {
    // Hide cursor
    stdout.write(ANSI.hideCursor);

    // Clear screen and render initial state
    render();

    // Handle keypress
    stdin.on('keypress', (str, key) => {
      if (key.name === 'return' || key.name === 'enter') {
        if (state.filteredResults.length > 0) {
          cleanup();
          resolve({
            value: getResultValue(state.filteredResults[state.selectedIndex], options.type),
            index: state.selectedIndex,
            action: key.shift ? 'copy' : key.ctrl ? 'preview' : 'open',
          });
        }
      } else if (key.name === 'escape' || (key.ctrl && key.name === 'c')) {
        cleanup();
        resolve(null);
      } else if (key.name === 'up') {
        state.selectedIndex = Math.max(0, state.selectedIndex - 1);
        render();
      } else if (key.name === 'down') {
        state.selectedIndex = Math.min(
          state.filteredResults.length - 1,
          state.selectedIndex + 1
        );
        render();
      } else if (key.name === 'backspace') {
        state.query = state.query.slice(0, -1);
        state.selectedIndex = 0;
        updateResults();
        render();
      } else if (key.name === 'tab') {
        // Cycle through result types if available
        render();
      } else if (str && !key.ctrl) {
        state.query += str;
        state.selectedIndex = 0;
        updateResults();
        render();
      }
    });

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    function updateResults() {
      switch (options.type) {
        case 'files':
          state.filteredResults = fuzzySearch(state.query, options.items, {
            limit: options.limit || 20,
          });
          break;
        case 'content':
          if (options.contentMap) {
            searchContent(options.contentMap, {
              pattern: state.query,
              maxResults: options.limit || 20,
            }).then(results => {
              state.filteredResults = results;
            });
          }
          break;
        case 'transcript':
          if (options.transcriptSessions) {
            state.filteredResults = searchTranscripts(options.transcriptSessions, {
              query: state.query,
              limit: options.limit || 20,
            });
          }
          break;
        case 'tools':
          if (options.tools) {
            state.filteredResults = searchTools(options.tools as import('@mroute/core/search').ToolDefinition[], {
              query: state.query,
              limit: options.limit || 20,
            });
          }
          break;
      }
    }

    function render() {
      stdout.write(ANSI.clear);

      // Header
      stdout.write(`${ANSI.bold}${options.type.toUpperCase()} SEARCH${ANSI.reset}\n`);
      stdout.write(`${ANSI.dim}Type to search, ↑↓ to navigate, Enter to select, Esc to cancel${ANSI.reset}\n\n`);

      // Input line
      const placeholder = options.placeholder || `Search ${options.type}...`;
      if (state.query) {
        stdout.write(`> ${state.query}${ANSI.dim}_${ANSI.reset}\n\n`);
      } else {
        stdout.write(`> ${ANSI.dim}${placeholder}${ANSI.reset}\n\n`);
      }

      // Results
      if (state.filteredResults.length === 0) {
        if (state.query) {
          stdout.write(`${ANSI.gray}No results found${ANSI.reset}\n`);
        }
      } else {
        (state.filteredResults.slice(0, 15) as unknown[]).forEach((result, index) => {
          const isSelected = index === state.selectedIndex;
          const prefix = isSelected ? `${ANSI.cyan}>${ANSI.reset} ` : '  ';
          const line = formatResult(result, options.type, state.query, isSelected);
          stdout.write(`${prefix}${line}\n`);
        });

        if (state.filteredResults.length > 15) {
          stdout.write(`\n${ANSI.gray}... and ${state.filteredResults.length - 15} more${ANSI.reset}\n`);
        }
      }
    }

    function cleanup() {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeAllListeners('keypress');
      stdout.write(ANSI.showCursor);
      rl.close();
    }
  });
}

/**
 * Format a search result for display
 */
function formatResult(result: unknown, type: string, query: string, isSelected: boolean): string {
  const highlightFn = (text: string, matches?: number[]): string => {
    if (!isSelected) return text;
    if (!matches || matches.length === 0) return text;
    return highlightMatches(text, matches);
  };

  switch (type) {
    case 'files': {
      const r = result as FuzzySearchResult;
      const path = highlightFn(r.item, r.matches);
      const score = `${ANSI.gray}(${Math.round(r.score)})${ANSI.reset}`;
      return `${path} ${score}`;
    }

    case 'content': {
      const r = result as ContentSearchResult;
      const file = `${ANSI.bold}${r.file}${ANSI.reset}`;
      const matches = `${ANSI.cyan}${r.totalMatches} matches${ANSI.reset}`;
      return `${file} ${matches}`;
    }

    case 'transcript': {
      const r = result as TranscriptSearchResult;
      const title = r.session.title || 'Untitled';
      const matches = `${ANSI.cyan}${r.totalMatches} messages${ANSI.reset}`;
      return `${title} ${matches}`;
    }

    case 'tools': {
      const r = result as ToolMatch;
      const name = `${ANSI.bold}${r.tool.name}${ANSI.reset}`;
      const matchType = `${ANSI.gray}[${r.matchType}]${ANSI.reset}`;
      const score = `${ANSI.gray}(${Math.round(r.score)})${ANSI.reset}`;
      return `${name} ${matchType} ${score}`;
    }

    default:
      return String(result);
  }
}

/**
 * Get the value from a search result
 */
function getResultValue(result: unknown, type: string): string {
  switch (type) {
    case 'files':
      return (result as FuzzySearchResult).item;
    case 'content':
      return (result as ContentSearchResult).file;
    case 'transcript':
      return (result as TranscriptSearchResult).session.id;
    case 'tools':
      return (result as ToolMatch).tool.name;
    default:
      return String(result);
  }
}

/**
 * Simple terminal search (non-interactive)
 */
export function terminalSearch(
  query: string,
  items: string[],
  options: { limit?: number; format?: 'list' | 'json' } = {}
): void {
  const { limit = 20, format = 'list' } = options;

  const results = fuzzySearch(query, items, { limit });

  if (format === 'json') {
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  if (results.length === 0) {
    console.log(`${ANSI.yellow}No results found${ANSI.reset}`);
    return;
  }

  console.log(`${ANSI.bold}Found ${results.length} results:${ANSI.reset}\n`);

  results.forEach((result: FuzzySearchResult, index: number) => {
    const highlighted = highlightMatches(result.item, result.matches);
    console.log(`  ${index + 1}. ${highlighted}`);
    console.log(`     ${ANSI.gray}Score: ${Math.round(result.score)} | Rank: ${result.rank}${ANSI.reset}\n`);
  });
}

/**
 * Content search for terminal
 */
export async function terminalContentSearch(
  query: string,
  contentMap: Map<string, string>,
  options: { contextLines?: number; maxResults?: number } = {}
): Promise<void> {
  const results = await searchContent(contentMap, {
    pattern: query,
    contextLines: options.contextLines || 2,
    maxResults: options.maxResults || 50,
  });

  if (results.length === 0) {
    console.log(`${ANSI.yellow}No matches found${ANSI.reset}`);
    return;
  }

  let totalMatches = 0;
  results.forEach(r => {
    totalMatches += r.totalMatches;
  });

  console.log(`${ANSI.bold}${totalMatches} matches in ${results.length} files:${ANSI.reset}\n`);

  results.forEach((fileResult: ContentSearchResult, fileIndex: number) => {
    console.log(`${ANSI.bold}${fileIndex + 1}. ${fileResult.file}${ANSI.reset}`);

    fileResult.matches.slice(0, 5).forEach((match) => {
      console.log(`   ${ANSI.cyan}${match.line}:${match.column}${ANSI.reset}`);

      // Context before
      match.context.before.forEach((line: string, i: number) => {
        const lineNum = match.line - match.context.before.length + i;
        console.log(`   ${ANSI.gray}${lineNum}:${ANSI.reset} ${line}`);
      });

      // Match line (highlighted)
      const beforeMatch = match.text.slice(0, match.matchIndex);
      const matchText = match.text.slice(match.matchIndex, match.matchIndex + match.matchLength);
      const afterMatch = match.text.slice(match.matchIndex + match.matchLength);
      console.log(`   ${ANSI.cyan}${match.line}:${ANSI.reset} ${beforeMatch}${ANSI.bgYellow}${ANSI.bold}${matchText}${ANSI.reset}${afterMatch}`);

      // Context after
      match.context.after.forEach((line: string, i: number) => {
        const lineNum = match.line + i + 1;
        console.log(`   ${ANSI.gray}${lineNum}:${ANSI.reset} ${line}`);
      });

      console.log();
    });

    if (fileResult.matches.length > 5) {
      console.log(`   ${ANSI.gray}... and ${fileResult.matches.length - 5} more matches${ANSI.reset}\n`);
    }

    console.log();
  });
}
