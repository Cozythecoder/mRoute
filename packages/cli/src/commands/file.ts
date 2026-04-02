/**
 * CLI File Commands - Terminal file operations
 */

import { promises as fs } from 'node:fs';
import { join, relative, basename, dirname, extname } from 'node:path';
import { createInterface } from 'node:readline';
import { glob } from 'glob';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { confirm, input, select } from '../prompt.js';

// =============================================================================
// File Read Command
// =============================================================================

export const fileReadCommand: Command = {
  name: 'read',
  description: 'Read file contents',
  category: 'utility',
  options: [
    {
      name: 'path',
      short: 'p',
      description: 'File path to read',
      type: 'string',
      required: true,
    },
    {
      name: 'offset',
      short: 'o',
      description: 'Starting line number',
      type: 'number',
    },
    {
      name: 'limit',
      short: 'l',
      description: 'Number of lines to read',
      type: 'number',
    },
    {
      name: 'tokens',
      short: 't',
      description: 'Max tokens (approximate)',
      type: 'number',
    },
  ],
  examples: [
    { command: 'mroute file read -p README.md', description: 'Read README file' },
    { command: 'mroute file read -p src/index.ts -o 1 -l 50', description: 'Read first 50 lines' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const filePath = ctx.flags.path as string;
    const offset = ctx.flags.offset ? parseInt(String(ctx.flags.offset), 10) : undefined;
    const limit = ctx.flags.limit ? parseInt(String(ctx.flags.limit), 10) : undefined;
    const maxTokens = ctx.flags.tokens ? parseInt(String(ctx.flags.tokens), 10) : undefined;

    if (!filePath) {
      return { success: false, exitCode: 1, message: 'Path is required (--path or -p)' };
    }

    try {
      const resolvedPath = join(ctx.cwd, filePath);
      const stats = await fs.stat(resolvedPath);

      if (stats.isDirectory()) {
        return { success: false, exitCode: 1, message: `Path is a directory: ${filePath}` };
      }

      // Check for binary files
      const isBinary = await checkBinary(resolvedPath);
      if (isBinary) {
        return { success: false, exitCode: 1, message: `Cannot display binary file: ${filePath}` };
      }

      const content = await fs.readFile(resolvedPath, 'utf-8');
      const lines = content.split('\n');

      // Apply limits
      let startLine = offset || 1;
      let endLine = limit ? Math.min(lines.length, startLine + limit - 1) : lines.length;

      if (maxTokens) {
        const maxChars = maxTokens * 4; // Approximate 4 chars per token
        let charCount = 0;
        let tokenLimit = startLine;

        for (let i = startLine - 1; i < endLine; i++) {
          if (!lines[i]) continue;
          charCount += lines[i]!.length + 1;
          if (charCount > maxChars) {
            tokenLimit = i;
            break;
          }
        }
        endLine = Math.min(endLine, tokenLimit);
      }

      const selectedLines = lines.slice(startLine - 1, endLine);
      const isTruncated = startLine > 1 || endLine < lines.length;

      // Header
      output.writeln();
      output.writeln(output.bold(output.highlight(` ${filePath} `)));
      output.writeln(output.dim(`Lines ${startLine}-${endLine} of ${lines.length} | ${stats.size} bytes`));
      if (isTruncated) {
        output.writeln(output.warning(' (truncated)'));
      }
      output.writeln(output.dim('─'.repeat(60)));

      // Content with line numbers
      const lineNumWidth = String(endLine).length;
      for (let i = 0; i < selectedLines.length; i++) {
        const lineNum = startLine + i;
        const lineNumStr = String(lineNum).padStart(lineNumWidth);
        output.writeln(`${output.dim(lineNumStr)}  ${selectedLines[i]}`);
      }

      output.writeln();

      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to read file';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// File Edit Command
// =============================================================================

export const fileEditCommand: Command = {
  name: 'edit',
  description: 'Edit file with interactive diff',
  category: 'utility',
  options: [
    {
      name: 'path',
      short: 'p',
      description: 'File path to edit',
      type: 'string',
      required: true,
    },
    {
      name: 'interactive',
      short: 'i',
      description: 'Interactive mode (open editor)',
      type: 'boolean',
    },
    {
      name: 'replace-all',
      description: 'Replace all occurrences',
      type: 'boolean',
    },
    {
      name: 'no-confirm',
      description: 'Skip confirmation',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute file edit -p README.md -i', description: 'Edit file interactively' },
    { command: 'mroute file edit -p config.json --no-confirm', description: 'Quick edit without confirmation' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const filePath = ctx.flags.path as string;
    const interactive = ctx.flags.interactive === true;
    const noConfirm = ctx.flags['no-confirm'] === true;

    if (!filePath) {
      return { success: false, exitCode: 1, message: 'Path is required (--path or -p)' };
    }

    const resolvedPath = join(ctx.cwd, filePath);

    try {
      let originalContent: string;
      try {
        originalContent = await fs.readFile(resolvedPath, 'utf-8');
      } catch {
        originalContent = '';
      }

      let newContent: string;

      if (interactive && ctx.interactive) {
        // Interactive editing with line-by-line interface
        output.writeln();
        output.writeln(output.bold('Interactive File Editor'));
        output.writeln(output.dim(`Editing: ${filePath}`));
        output.writeln(output.dim('Commands: :q (quit), :w (save), :d (show diff), :h (help)'));
        output.writeln();

        const rl = createInterface({
          input: process.stdin,
          output: process.stdout,
        });

        const lines = originalContent.split('\n');
        let currentLine = 0;

        const askQuestion = (query: string): Promise<string> => {
          return new Promise((resolve) => {
            rl.question(query, resolve);
          });
        };

        while (true) {
          const line = lines[currentLine] || '(end of file)';
          output.writeln(`${output.dim(String(currentLine + 1).padStart(4))}  ${line}`);

          const answer = await askQuestion(': ');

          if (answer === ':q') {
            rl.close();
            return { success: true, message: 'Editing cancelled' };
          }

          if (answer === ':w') {
            newContent = lines.join('\n');
            rl.close();
            break;
          }

          if (answer === ':d') {
            showDiff(output, filePath, originalContent, lines.join('\n'));
            continue;
          }

          if (answer === ':h') {
            output.writeln(output.dim('Commands:'));
            output.writeln(output.dim('  :q - Quit without saving'));
            output.writeln(output.dim('  :w - Save and exit'));
            output.writeln(output.dim('  :d - Show diff'));
            output.writeln(output.dim('  :n - Next line'));
            output.writeln(output.dim('  :p - Previous line'));
            output.writeln(output.dim('  text - Replace current line'));
            continue;
          }

          if (answer === ':n') {
            currentLine = Math.min(lines.length, currentLine + 1);
            continue;
          }

          if (answer === ':p') {
            currentLine = Math.max(0, currentLine - 1);
            continue;
          }

          // Replace current line
          lines[currentLine] = answer;
          currentLine++;
        }
      } else {
        // Non-interactive: show error
        return {
          success: false,
          exitCode: 1,
          message: 'Use --interactive (-i) flag for editing or use --old-string and --new-string',
        };
      }

      // Show diff and confirm
      if (!noConfirm) {
        showDiff(output, filePath, originalContent, newContent);

        const confirmed = await confirm({
          message: 'Apply these changes?',
          default: false,
        });

        if (!confirmed) {
          return { success: true, message: 'Changes discarded' };
        }
      }

      // Apply changes
      await fs.mkdir(dirname(resolvedPath), { recursive: true });
      await fs.writeFile(resolvedPath, newContent, 'utf-8');

      output.printSuccess(`File updated: ${filePath}`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to edit file';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// File Write Command
// =============================================================================

export const fileWriteCommand: Command = {
  name: 'write',
  description: 'Write file contents',
  category: 'utility',
  options: [
    {
      name: 'path',
      short: 'p',
      description: 'File path to write',
      type: 'string',
      required: true,
    },
    {
      name: 'content',
      short: 'c',
      description: 'Content to write',
      type: 'string',
    },
    {
      name: 'stdin',
      description: 'Read content from stdin',
      type: 'boolean',
    },
    {
      name: 'no-confirm',
      description: 'Skip confirmation for overwriting',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute file write -p hello.txt -c "Hello World"', description: 'Write text to file' },
    { command: 'echo "Data" | mroute file write -p data.txt --stdin', description: 'Write from stdin' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const filePath = ctx.flags.path as string;
    let content = ctx.flags.content as string | undefined;
    const fromStdin = ctx.flags.stdin === true;
    const noConfirm = ctx.flags['no-confirm'] === true;

    if (!filePath) {
      return { success: false, exitCode: 1, message: 'Path is required (--path or -p)' };
    }

    // Get content
    if (fromStdin) {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) {
        chunks.push(Buffer.from(chunk));
      }
      content = Buffer.concat(chunks).toString('utf-8');
    }

    if (content === undefined) {
      return { success: false, exitCode: 1, message: 'Content required (--content, -c, or --stdin)' };
    }

    const resolvedPath = join(ctx.cwd, filePath);

    try {
      // Check if file exists
      let fileExists = false;
      try {
        await fs.access(resolvedPath);
        fileExists = true;
      } catch {
        // File doesn't exist
      }

      if (fileExists && !noConfirm) {
        const confirmed = await confirm({
          message: `File exists: ${filePath}. Overwrite?`,
          default: false,
        });

        if (!confirmed) {
          return { success: true, message: 'Write cancelled' };
        }
      }

      // Write file
      await fs.mkdir(dirname(resolvedPath), { recursive: true });
      await fs.writeFile(resolvedPath, content, 'utf-8');

      output.printSuccess(`File written: ${filePath}`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to write file';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// File Search (Glob) Command
// =============================================================================

export const fileGlobCommand: Command = {
  name: 'glob',
  description: 'Find files by glob pattern',
  category: 'utility',
  options: [
    {
      name: 'pattern',
      short: 'p',
      description: 'Glob pattern (e.g., **/*.ts)',
      type: 'string',
      required: true,
    },
    {
      name: 'json',
      short: 'j',
      description: 'Output as JSON',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute file glob -p "**/*.ts"', description: 'Find all TypeScript files' },
    { command: 'mroute file glob -p "src/**/*.{ts,vue}" -j', description: 'Find TS and Vue files (JSON)' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const pattern = ctx.flags.pattern as string;
    const asJson = ctx.flags.json === true;

    if (!pattern) {
      return { success: false, exitCode: 1, message: 'Pattern is required (--pattern or -p)' };
    }

    try {
      const matches = await glob(pattern, {
        cwd: ctx.cwd,
        ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
        dot: true,
        absolute: false,
      });

      if (asJson) {
        output.writeln(JSON.stringify({ pattern, matches, total: matches.length }, null, 2));
      } else {
        output.writeln();
        output.writeln(output.bold(`Pattern: ${pattern}`));
        output.writeln(output.dim(`Found ${matches.length} files`));
        output.writeln();

        for (const match of matches.slice(0, 100)) {
          output.writeln(`  ${match}`);
        }

        if (matches.length > 100) {
          output.writeln(output.dim(`  ... and ${matches.length - 100} more`));
        }

        output.writeln();
      }

      return { success: true, data: { matches, total: matches.length } };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to search files';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// File Search (Grep) Command
// =============================================================================

export const fileGrepCommand: Command = {
  name: 'grep',
  description: 'Search file contents',
  category: 'utility',
  options: [
    {
      name: 'pattern',
      short: 'p',
      description: 'Search pattern (regex)',
      type: 'string',
      required: true,
    },
    {
      name: 'glob',
      short: 'g',
      description: 'File glob pattern',
      type: 'string',
    },
    {
      name: 'context',
      short: 'c',
      description: 'Lines of context',
      type: 'number',
    },
    {
      name: 'json',
      short: 'j',
      description: 'Output as JSON',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute file grep -p "function.*\\(\\)"', description: 'Find function definitions' },
    { command: 'mroute file grep -p "TODO|FIXME" -g "*.ts"', description: 'Find TODOs in TS files' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const pattern = ctx.flags.pattern as string;
    const fileGlob = (ctx.flags.glob as string) || '**/*';
    const contextLines = ctx.flags.context ? parseInt(String(ctx.flags.context), 10) : 2;
    const asJson = ctx.flags.json === true;

    if (!pattern) {
      return { success: false, exitCode: 1, message: 'Pattern is required (--pattern or -p)' };
    }

    try {
      const regex = new RegExp(pattern, 'g');
      const files = await glob(fileGlob, {
        cwd: ctx.cwd,
        ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**'],
        dot: true,
        nodir: true,
      });

      interface Match {
        path: string;
        line: number;
        column: number;
        content: string;
        contextBefore: string[];
        contextAfter: string[];
      }

      const matches: Match[] = [];
      let filesSearched = 0;

      for (const file of files) {
        if (!file || filesSearched >= 1000) break;

        try {
          const content = await fs.readFile(join(ctx.cwd, file), 'utf-8');
          filesSearched++;

          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            regex.lastIndex = 0;
            const match = regex.exec(lines[i]!);

            if (match && lines[i]) {
              const contextBefore = lines.slice(Math.max(0, i - contextLines), i);
              const contextAfter = lines.slice(i + 1, Math.min(lines.length, i + 1 + contextLines));

              matches.push({
                path: file,
                line: i + 1,
                column: match.index + 1,
                content: lines[i]!,
                contextBefore,
                contextAfter,
              });
            }
          }
        } catch {
          // Skip files that can't be read
        }
      }

      if (asJson) {
        output.writeln(JSON.stringify({ pattern, matches, total: matches.length }, null, 2));
      } else {
        output.writeln();
        output.writeln(output.bold(`Pattern: ${pattern}`));
        output.writeln(output.dim(`${matches.length} matches in ${filesSearched} files`));
        output.writeln();

        let currentFile = '';
        for (const match of matches.slice(0, 50)) {
          if (match.path !== currentFile) {
            currentFile = match.path;
            output.writeln(output.highlight(currentFile));
          }

          // Context before
          for (const ctx of match.contextBefore) {
            output.writeln(output.dim(`  ${ctx}`));
          }

          // Match line
          const highlighted = match.content.replace(regex, (m) => output.warning(m));
          output.writeln(`  ${output.bold(String(match.line))}: ${highlighted}`);

          // Context after
          for (const ctx of match.contextAfter) {
            output.writeln(output.dim(`  ${ctx}`));
          }

          output.writeln();
        }

        if (matches.length > 50) {
          output.writeln(output.dim(`... and ${matches.length - 50} more matches`));
        }
      }

      return { success: true, data: { matches, total: matches.length } };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to search file contents';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// File Tree Command
// =============================================================================

export const fileTreeCommand: Command = {
  name: 'tree',
  description: 'Display file tree',
  category: 'utility',
  options: [
    {
      name: 'path',
      short: 'p',
      description: 'Directory path',
      type: 'string',
    },
    {
      name: 'depth',
      short: 'd',
      description: 'Maximum depth',
      type: 'number',
    },
  ],
  examples: [
    { command: 'mroute file tree', description: 'Show current directory tree' },
    { command: 'mroute file tree -p src -d 3', description: 'Show src tree (max 3 levels)' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const dirPath = (ctx.flags.path as string) || '.';
    const maxDepth = ctx.flags.depth ? parseInt(String(ctx.flags.depth), 10) : 3;

    const resolvedPath = join(ctx.cwd, dirPath);

    try {
      output.writeln();
      await printTree(resolvedPath, '', 0, maxDepth, ctx.cwd);
      output.writeln();

      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to display tree';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// File Diff Command
// =============================================================================

export const fileDiffCommand: Command = {
  name: 'diff',
  description: 'Show file diff',
  category: 'utility',
  options: [
    {
      name: 'path',
      short: 'p',
      description: 'File path',
      type: 'string',
      required: true,
    },
    {
      name: 'new-content',
      short: 'c',
      description: 'New content to compare',
      type: 'string',
    },
    {
      name: 'compare-to',
      description: 'Compare to another file',
      type: 'string',
    },
  ],
  examples: [
    { command: 'mroute file diff -p README.md -c "New content"', description: 'Show diff with new content' },
    { command: 'mroute file diff -p file.txt --compare-to file.txt.backup', description: 'Compare two files' },
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    const filePath = ctx.flags.path as string;
    const newContent = ctx.flags['new-content'] as string | undefined;
    const compareTo = ctx.flags['compare-to'] as string | undefined;

    if (!filePath) {
      return { success: false, exitCode: 1, message: 'Path is required (--path or -p)' };
    }

    try {
      const resolvedPath = join(ctx.cwd, filePath);
      let originalContent: string;

      try {
        originalContent = await fs.readFile(resolvedPath, 'utf-8');
      } catch {
        originalContent = '';
      }

      let modifiedContent: string;

      if (newContent !== undefined) {
        modifiedContent = newContent;
      } else if (compareTo !== undefined) {
        const comparePath = join(ctx.cwd, compareTo);
        modifiedContent = await fs.readFile(comparePath, 'utf-8');
      } else {
        return { success: false, exitCode: 1, message: 'Either --new-content or --compare-to is required' };
      }

      showDiff(output, filePath, originalContent, modifiedContent);

      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to show diff';
      output.printError(message);
      return { success: false, exitCode: 1, message };
    }
  },
};

// =============================================================================
// Parent File Command
// =============================================================================

export const fileCommand: Command = {
  name: 'file',
  description: 'File operations',
  category: 'utility',
  subcommands: [
    fileReadCommand,
    fileEditCommand,
    fileWriteCommand,
    fileGlobCommand,
    fileGrepCommand,
    fileTreeCommand,
    fileDiffCommand,
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    // Show help when no subcommand is specified
    output.writeln();
    output.writeln(output.bold('File Operations'));
    output.writeln();
    output.writeln('Available subcommands:');
    for (const cmd of fileCommand.subcommands || []) {
      output.writeln(`  ${output.highlight(cmd.name.padEnd(10))} ${cmd.description}`);
    }
    output.writeln();
    output.writeln(output.dim('Run "mroute file <subcommand> --help" for more info'));
    output.writeln();

    return { success: true };
  },
};

// =============================================================================
// Helper Functions
// =============================================================================

async function checkBinary(filePath: string): Promise<boolean> {
  try {
    const buffer = await fs.readFile(filePath);
    for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
      if (buffer[i] === 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function showDiff(
  out: typeof output,
  filePath: string,
  original: string,
  modified: string
): void {
  const originalLines = original.split('\n');
  const modifiedLines = modified.split('\n');

  out.writeln();
  out.writeln(out.bold(`Diff: ${filePath}`));
  out.writeln(out.dim('─'.repeat(60)));

  const maxLen = Math.max(originalLines.length, modifiedLines.length);
  const lineNumWidth = String(maxLen).length;

  for (let i = 0; i < maxLen; i++) {
    const oldLine = originalLines[i];
    const newLine = modifiedLines[i];
    const lineNum = String(i + 1).padStart(lineNumWidth);

    if (i >= originalLines.length) {
      // Added
      out.writeln(`${out.dim(lineNum)} ${out.success('+')} ${newLine}`);
    } else if (i >= modifiedLines.length) {
      // Deleted
      out.writeln(`${out.dim(lineNum)} ${out.error('-')} ${oldLine}`);
    } else if (oldLine !== newLine) {
      // Modified
      out.writeln(`${out.dim(lineNum)} ${out.error('-')} ${oldLine || ''}`);
      out.writeln(`${out.dim(lineNum)} ${out.success('+')} ${newLine || ''}`);
    } else {
      // Unchanged
      out.writeln(`${out.dim(lineNum)} ${out.dim(' ')} ${out.dim(oldLine || '')}`);
    }
  }

  out.writeln();
}

async function printTree(
  dirPath: string,
  prefix: string,
  depth: number,
  maxDepth: number,
  rootPath: string
): Promise<void> {
  if (depth > maxDepth) return;

  const entries = await fs.readdir(dirPath, { withFileTypes: true });

  // Sort: directories first, then alphabetically
  const sorted = entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  // Filter out common hidden directories
  const filtered = sorted.filter(e =>
    !e.name.startsWith('.') ||
    e.name === '.gitignore' ||
    e.name === '.env.example'
  );

  for (let i = 0; i < filtered.length; i++) {
    const entry = filtered[i];
    if (!entry) continue;
    const isLast = i === filtered.length - 1;
    const connector = isLast ? '└── ' : '├── ';
    const childPrefix = isLast ? '    ' : '│   ';

    if (entry.isDirectory()) {
      // Skip common non-source directories
      if (['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', 'coverage'].includes(entry.name)) {
        output.writeln(`${prefix}${connector}${output.dim(entry.name + '/')}`);
        continue;
      }

      output.writeln(`${prefix}${connector}${output.highlight(entry.name + '/')}`);

      const fullPath = join(dirPath, entry.name);
      await printTree(fullPath, prefix + childPrefix, depth + 1, maxDepth, rootPath);
    } else {
      output.writeln(`${prefix}${connector}${entry.name}`);
    }
  }
}
