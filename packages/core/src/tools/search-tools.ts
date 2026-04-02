/**
 * mRoute Core - Search Tools
 * File and content search tools
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';

// ============================================
// Glob Tool
// ============================================

const GlobInputSchema = z.object({
  pattern: z.string().describe('Glob pattern to search for files (e.g., "**/*.ts", "src/**/*.js")'),
  path: z.string().optional().describe('Directory to search in (relative to workspace root)'),
  exclude: z.array(z.string()).optional().describe('Patterns to exclude'),
  limit: z.number().optional().default(100).describe('Maximum number of results to return'),
});

export interface GlobResult {
  path: string;
  type: 'file' | 'directory';
  size?: number;
}

export class GlobTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'GlobTool',
    description: 'Search for files matching a glob pattern. Returns a list of file paths.',
    category: 'search',
    inputSchema: GlobInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Find all TypeScript files',
        input: { pattern: '**/*.ts' },
        description: 'Search for all .ts files in the workspace',
      },
      {
        name: 'Find files in specific directory',
        input: { pattern: '*.test.ts', path: 'packages/core' },
        description: 'Find test files in the core package',
      },
      {
        name: 'Exclude node_modules',
        input: { pattern: '**/*.js', exclude: ['**/node_modules/**', '**/dist/**'] },
        description: 'Find JS files excluding node_modules',
      },
    ],
    aliases: ['glob', 'find'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { pattern, path: searchPath, exclude, limit = 100 } = input as z.infer<typeof GlobInputSchema>;

    this.reportProgress(context, 'searching', `Searching for files matching "${pattern}"...`, 0);

    // Check permission
    if (!context.permissions.fileRead) {
      throw new Error('Permission denied: file search not allowed');
    }

    // Resolve search directory
    const searchDir = searchPath
      ? await this.sanitizePath(context, searchPath)
      : context.workspaceRoot;

    // Use fast-glob for glob matching
    const { globby } = await import('globby');

    this.reportProgress(context, 'matching', `Matching files...`, 30);

    const results = await globby(pattern, {
      cwd: searchDir,
      ignore: exclude || ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/.nuxt/**'],
      dot: true,
      onlyFiles: false,
      absolute: false,
      gitignore: true,
    });

    this.reportProgress(context, 'processing', `Processing ${results.length} results...`, 70);

    // Get file stats for each result
    const { stat } = await import('node:fs/promises');
    const { relative: relativePathFn } = await import('node:path');

    const fileResults: GlobResult[] = [];
    const maxResults = Math.min(results.length, limit);

    for (let i = 0; i < maxResults; i++) {
      const filePath = results[i];
      if (!filePath) continue;

      try {
        // The filePath from globby is relative to searchDir
        // Construct the absolute path by joining with searchDir
        const { resolve } = await import('node:path');
        const fullPath = resolve(searchDir, filePath);
        const stats = await stat(fullPath);

        // Return path relative to workspace root for consistency
        const relativePath = relativePathFn(context.workspaceRoot, fullPath);

        fileResults.push({
          path: relativePath,
          type: stats.isDirectory() ? 'directory' : 'file',
          size: stats.isFile() ? stats.size : undefined,
        });
      } catch {
        // Skip files we can't stat, but still include them in results
        fileResults.push({
          path: filePath,
          type: 'file',
        });
      }
    }

    this.reportProgress(context, 'complete', `Found ${fileResults.length} matching files`, 100, {
      type: 'file_list',
      count: fileResults.length,
    });

    return {
      type: 'file_list',
      pattern,
      path: searchPath,
      files: fileResults,
      total: results.length,
      truncated: results.length > limit,
    };
  }
}

// ============================================
// Grep Tool
// ============================================

const GrepInputSchema = z.object({
  pattern: z.string().describe('Regular expression pattern to search for'),
  path: z.string().optional().describe('Directory or file to search in (relative to workspace root)'),
  glob: z.string().optional().describe('Glob pattern to filter files (e.g., "*.ts")'),
  caseSensitive: z.boolean().optional().default(false).describe('Whether the search is case sensitive'),
  wholeWord: z.boolean().optional().default(false).describe('Match whole words only'),
  limit: z.number().optional().default(100).describe('Maximum number of matches to return'),
});

export interface GrepMatch {
  path: string;
  line: number;
  column: number;
  match: string;
  beforeContext: string[];
  afterContext: string[];
}

export class GrepTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'GrepTool',
    description: 'Search file contents using regular expressions. Returns matches with line numbers and context.',
    category: 'search',
    inputSchema: GrepInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Search for function definitions',
        input: { pattern: 'function\\s+\\w+', glob: '*.ts' },
        description: 'Find all function definitions in TypeScript files',
      },
      {
        name: 'Search for imports',
        input: { pattern: 'import.*from', path: 'src' },
        description: 'Find import statements in src directory',
      },
      {
        name: 'Case-sensitive search',
        input: { pattern: 'TODO', caseSensitive: true },
        description: 'Find TODO comments (case-sensitive)',
      },
    ],
    aliases: ['grep', 'search'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { pattern, path: searchPath, glob, caseSensitive, wholeWord, limit = 100 } = input as z.infer<typeof GrepInputSchema>;

    this.reportProgress(context, 'preparing', `Preparing to search for "${pattern}"...`, 0);

    // Check permission
    if (!context.permissions.fileRead) {
      throw new Error('Permission denied: content search not allowed');
    }

    // Resolve search directory
    const searchDir = searchPath
      ? await this.sanitizePath(context, searchPath)
      : context.workspaceRoot;

    // Build regex
    let regexPattern = pattern;
    if (wholeWord) {
      regexPattern = `\\b${pattern}\\b`;
    }

    const regex = new RegExp(regexPattern, caseSensitive ? 'g' : 'gi');

    this.reportProgress(context, 'scanning', `Scanning files...`, 20);

    // Find files to search
    const { globby } = await import('globby');
    const filePattern = glob || '**/*';

    const files = await globby(filePattern, {
      cwd: searchDir,
      ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/.nuxt/**'],
      dot: true,
      onlyFiles: true,
      absolute: true,
      gitignore: true,
    });

    this.reportProgress(context, 'searching', `Searching ${files.length} files...`, 40);

    // Search each file
    const { readFile } = await import('node:fs/promises');
    const { relative: relativePath } = await import('node:path');

    const matches: GrepMatch[] = [];
    const contextLines = 2; // Lines of context before and after

    for (const file of files) {
      if (matches.length >= limit) break;

      try {
        const content = await readFile(file, 'utf-8');
        const lines = content.split('\n');

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!line) continue;

          regex.lastIndex = 0;
          const matchResult = regex.exec(line);

          if (matchResult) {
            const relativeFile = relativePath(context.workspaceRoot, file);

            matches.push({
              path: relativeFile,
              line: i + 1, // 1-indexed
              column: matchResult.index + 1,
              match: matchResult[0],
              beforeContext: lines.slice(Math.max(0, i - contextLines), i),
              afterContext: lines.slice(i + 1, Math.min(lines.length, i + 1 + contextLines)),
            });

            if (matches.length >= limit) {
              break;
            }
          }
        }
      } catch {
        // Skip files we can't read (binary, etc.)
      }
    }

    this.reportProgress(context, 'complete', `Found ${matches.length} matches`, 100, {
      type: 'search_results',
      count: matches.length,
    });

    return {
      type: 'search_results',
      pattern,
      path: searchPath,
      glob,
      matches,
      totalFilesSearched: files.length,
      truncated: matches.length >= limit,
    };
  }
}
