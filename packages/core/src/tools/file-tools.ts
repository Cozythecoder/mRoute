/**
 * mRoute Core - File Tools
 * File reading, writing, and editing tools
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';
import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';

// ============================================
// File Read Tool
// ============================================

const FileReadInputSchema = z.object({
  path: z.string().describe('Relative path to the file to read'),
  offset: z.number().optional().describe('Line number to start reading from (1-indexed)'),
  limit: z.number().optional().describe('Maximum number of lines to read'),
});

export class FileReadTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'FileReadTool',
    description: 'Read contents of a file at the specified path. Returns the file content as a string.',
    category: 'file',
    inputSchema: FileReadInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Read a file',
        input: { path: 'src/index.ts' },
        description: 'Read the entire file',
      },
      {
        name: 'Read specific lines',
        input: { path: 'src/index.ts', offset: 10, limit: 20 },
        description: 'Read 20 lines starting from line 10',
      },
    ],
    aliases: ['read', 'cat'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { path: filePath, offset, limit } = input as z.infer<typeof FileReadInputSchema>;

    this.reportProgress(context, 'reading', `Reading file ${filePath}...`, 0);

    // Check permission
    if (!this.checkFilePermission(context, 'read', filePath)) {
      throw new Error('Permission denied: file read not allowed');
    }

    // Sanitize and resolve path
    const absolutePath = await this.sanitizePath(context, filePath);

    // Check if file exists
    try {
      await access(absolutePath);
    } catch {
      throw new Error(`File not found: ${filePath}`);
    }

    this.reportProgress(context, 'reading', `Reading file ${filePath}...`, 50);

    // Read file content
    const content = await readFile(absolutePath, 'utf-8');
    const lines = content.split('\n');

    // Apply offset and limit
    let result: string;
    if (offset !== undefined || limit !== undefined) {
      const startLine = (offset ?? 1) - 1; // Convert to 0-indexed
      const endLine = limit !== undefined ? startLine + limit : lines.length;
      result = lines.slice(startLine, endLine).join('\n');
    } else {
      result = content;
    }

    this.reportProgress(context, 'complete', `Read ${lines.length} lines from ${filePath}`, 100, {
      type: 'file',
      path: filePath,
      lines: lines.length,
      size: content.length,
    });

    return {
      type: 'file',
      path: filePath,
      content: result,
      totalLines: lines.length,
      linesRead: result.split('\n').length,
      size: content.length,
    };
  }
}

// ============================================
// File Edit Tool
// ============================================

const FileEditInputSchema = z.object({
  path: z.string().describe('Relative path to the file to edit'),
  oldString: z.string().describe('String to search for and replace'),
  newString: z.string().describe('Replacement string'),
});

export class FileEditTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'FileEditTool',
    description: 'Edit a file by replacing a specific string with another. The oldString must match exactly.',
    category: 'file',
    inputSchema: FileEditInputSchema,
    requiresApproval: true,
    dangerous: true,
    examples: [
      {
        name: 'Simple replacement',
        input: { path: 'src/index.ts', oldString: 'console.log("old")', newString: 'console.log("new")' },
        description: 'Replace a console.log statement',
      },
    ],
    aliases: ['edit', 'replace'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { path: filePath, oldString, newString } = input as z.infer<typeof FileEditInputSchema>;

    this.reportProgress(context, 'reading', `Reading file ${filePath} for editing...`, 10);

    // Check permission
    if (!this.checkFilePermission(context, 'edit', filePath)) {
      throw new Error('Permission denied: file edit not allowed');
    }

    // Sanitize and resolve path
    const absolutePath = await this.sanitizePath(context, filePath);

    // Read current content
    const content = await readFile(absolutePath, 'utf-8');

    this.reportProgress(context, 'searching', `Searching for target string...`, 30);

    // Find the old string
    const index = content.indexOf(oldString);
    if (index === -1) {
      throw new Error(`Could not find the text to replace in ${filePath}. The text must match exactly.`);
    }

    // Check for multiple occurrences
    const occurrences = content.split(oldString).length - 1;
    if (occurrences > 1) {
      throw new Error(
        `Found ${occurrences} occurrences of the text in ${filePath}. ` +
        'The oldString must be unique. Consider including more context to make it unique.'
      );
    }

    this.reportProgress(context, 'editing', `Applying edit...`, 60);

    // Perform the replacement
    const newContent = content.substring(0, index) + newString + content.substring(index + oldString.length);

    // Write back
    await writeFile(absolutePath, newContent, 'utf-8');

    this.reportProgress(context, 'complete', `Successfully edited ${filePath}`, 100, {
      type: 'file',
      path: filePath,
      changes: 1,
    });

    // Calculate line numbers for the change
    const beforeLine = content.substring(0, index).split('\n').length;
    const afterLine = newContent.substring(0, index + newString.length).split('\n').length;

    return {
      type: 'file_edit',
      path: filePath,
      success: true,
      lineStart: beforeLine,
      lineEnd: afterLine,
      oldContent: oldString,
      newContent: newString,
      preview: newContent.split('\n').slice(Math.max(0, beforeLine - 3), afterLine + 3).join('\n'),
    };
  }
}

// ============================================
// File Write Tool
// ============================================

const FileWriteInputSchema = z.object({
  path: z.string().describe('Relative path to write the file to'),
  content: z.string().describe('Content to write to the file'),
  createDirectories: z.boolean().optional().default(true).describe('Create parent directories if they do not exist'),
});

export class FileWriteTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'FileWriteTool',
    description: 'Create a new file or overwrite an existing file with the specified content.',
    category: 'file',
    inputSchema: FileWriteInputSchema,
    requiresApproval: true,
    dangerous: true,
    examples: [
      {
        name: 'Create a new file',
        input: { path: 'src/utils/helper.ts', content: 'export function helper() { return true; }' },
        description: 'Create a new helper file',
      },
    ],
    aliases: ['write', 'touch'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { path: filePath, content, createDirectories } = input as z.infer<typeof FileWriteInputSchema>;

    this.reportProgress(context, 'preparing', `Preparing to write file ${filePath}...`, 10);

    // Check permission
    if (!this.checkFilePermission(context, 'write', filePath)) {
      throw new Error('Permission denied: file write not allowed');
    }

    // Sanitize and resolve path
    const absolutePath = await this.sanitizePath(context, filePath);

    this.reportProgress(context, 'creating_dirs', `Creating directories...`, 30);

    // Create directories if needed
    if (createDirectories) {
      const dir = dirname(absolutePath);
      try {
        await mkdir(dir, { recursive: true });
      } catch (error) {
        // Directory might already exist
      }
    }

    this.reportProgress(context, 'writing', `Writing file content...`, 60);

    // Write the file
    await writeFile(absolutePath, content, 'utf-8');

    this.reportProgress(context, 'complete', `Successfully wrote ${filePath}`, 100, {
      type: 'file',
      path: filePath,
      size: content.length,
    });

    return {
      type: 'file_write',
      path: filePath,
      success: true,
      size: content.length,
      lines: content.split('\n').length,
    };
  }
}
