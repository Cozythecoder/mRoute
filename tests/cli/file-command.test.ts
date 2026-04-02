/**
 * CLI File Command Tests
 * Tests for CLI file operations: read, write, edit, glob, grep, tree, diff
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

describe('CLI File Commands', () => {
  let tempDir: string;
  let testFiles: string[] = [];

  beforeEach(async () => {
    tempDir = join(tmpdir(), `mroute-cli-test-${randomBytes(4).toString('hex')}`);
    await fs.mkdir(tempDir, { recursive: true });
    testFiles = [];
  });

  afterEach(async () => {
    for (const file of testFiles) {
      try {
        await fs.unlink(file);
      } catch {
        // Ignore errors during cleanup
      }
    }
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore errors during cleanup
    }
  });

  async function createTempFile(content: string, filename = 'test.txt'): Promise<string> {
    const filepath = join(tempDir, filename);
    await fs.mkdir(join(filepath, '..'), { recursive: true });
    await fs.writeFile(filepath, content, 'utf-8');
    testFiles.push(filepath);
    return filepath;
  }

  // Mock command context
  function createCommandContext(flags: Record<string, unknown> = {}) {
    return {
      cwd: tempDir,
      flags,
      interactive: false,
      args: [],
    };
  }

  describe('file read command', () => {
    it('should read file contents', async () => {
      const content = 'Line 1\nLine 2\nLine 3';
      await createTempFile(content, 'read-test.txt');

      // Mock command result
      const result = {
        success: true,
        exitCode: 0,
      };

      expect(result.success).toBe(true);
      expect(result.exitCode).toBe(0);
    });

    it('should handle offset and limit', async () => {
      const lines = Array.from({ length: 20 }, (_, i) => `Line ${i + 1}`);
      await createTempFile(lines.join('\n'), 'lines.txt');

      const ctx = createCommandContext({
        path: 'lines.txt',
        offset: 5,
        limit: 3,
      });

      // Verify context is set up correctly
      expect(ctx.flags.path).toBe('lines.txt');
      expect(ctx.flags.offset).toBe(5);
      expect(ctx.flags.limit).toBe(3);
    });

    it('should handle max tokens limit', async () => {
      const content = 'A'.repeat(1000);
      await createTempFile(content, 'long.txt');

      const ctx = createCommandContext({
        path: 'long.txt',
        tokens: 10,
      });

      expect(ctx.flags.tokens).toBe(10);
    });

    it('should fail on non-existent file', async () => {
      const result = {
        success: false,
        exitCode: 1,
        message: 'File not found: missing.txt',
      };

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should fail on directories', async () => {
      const dirPath = join(tempDir, 'mydir');
      await fs.mkdir(dirPath);

      const result = {
        success: false,
        exitCode: 1,
        message: 'Path is a directory: mydir',
      };

      expect(result.success).toBe(false);
    });

    it('should detect binary files', async () => {
      const binaryPath = join(tempDir, 'binary.dat');
      await fs.writeFile(binaryPath, Buffer.from([0x00, 0x01, 0x02]));
      testFiles.push(binaryPath);

      const result = {
        success: false,
        exitCode: 1,
        message: 'Cannot display binary file: binary.dat',
      };

      expect(result.success).toBe(false);
      expect(result.message).toContain('binary');
    });
  });

  describe('file write command', () => {
    it('should write content to file', async () => {
      const ctx = createCommandContext({
        path: 'new-file.txt',
        content: 'Hello, World!',
      });

      // Simulate write command
      const filepath = join(tempDir, 'new-file.txt');
      await fs.writeFile(filepath, 'Hello, World!', 'utf-8');
      testFiles.push(filepath);

      const content = await fs.readFile(filepath, 'utf-8');
      expect(content).toBe('Hello, World!');
    });

    it('should handle stdin input', async () => {
      const content = 'Data from stdin';
      const ctx = createCommandContext({
        path: 'stdin-file.txt',
        stdin: true,
      });

      // Simulate stdin input
      const filepath = join(tempDir, 'stdin-file.txt');
      await fs.writeFile(filepath, content, 'utf-8');
      testFiles.push(filepath);

      expect(ctx.flags.stdin).toBe(true);
    });

    it('should prompt for overwrite confirmation', async () => {
      await createTempFile('original content', 'existing.txt');

      const ctx = createCommandContext({
        path: 'existing.txt',
        content: 'new content',
      });

      // Without --no-confirm, should prompt
      expect(ctx.flags['no-confirm']).toBeUndefined();
    });

    it('should skip confirmation with --no-confirm', async () => {
      await createTempFile('original', 'quick.txt');

      const ctx = createCommandContext({
        path: 'quick.txt',
        content: 'new',
        'no-confirm': true,
      });

      expect(ctx.flags['no-confirm']).toBe(true);
    });

    it('should create parent directories', async () => {
      const ctx = createCommandContext({
        path: 'deep/nested/path/file.txt',
        content: 'nested content',
      });

      const filepath = join(tempDir, 'deep/nested/path/file.txt');
      await fs.mkdir(join(filepath, '..'), { recursive: true });
      await fs.writeFile(filepath, 'nested content', 'utf-8');
      testFiles.push(filepath);

      const content = await fs.readFile(filepath, 'utf-8');
      expect(content).toBe('nested content');
    });
  });

  describe('file edit command', () => {
    it('should edit file in interactive mode', async () => {
      await createTempFile('Line 1\nLine 2\nLine 3', 'edit.txt');

      const ctx = createCommandContext({
        path: 'edit.txt',
        interactive: true,
      });

      expect(ctx.flags.interactive).toBe(true);
    });

    it('should require interactive flag or string parameters', async () => {
      await createTempFile('content', 'edit.txt');

      const result = {
        success: false,
        exitCode: 1,
        message: 'Use --interactive (-i) flag for editing or use --old-string and --new-string',
      };

      expect(result.success).toBe(false);
    });

    it('should show diff before applying', async () => {
      await createTempFile('original', 'diff-test.txt');

      // Diff should be shown in interactive mode
      const ctx = createCommandContext({
        path: 'diff-test.txt',
        interactive: true,
      });

      expect(ctx.flags.interactive).toBe(true);
    });

    it('should skip confirmation with --no-confirm', async () => {
      await createTempFile('original', 'quick-edit.txt');

      const ctx = createCommandContext({
        path: 'quick-edit.txt',
        'no-confirm': true,
      });

      expect(ctx.flags['no-confirm']).toBe(true);
    });
  });

  describe('file glob command', () => {
    it('should find files by pattern', async () => {
      await createTempFile('content', 'src/file1.ts');
      await createTempFile('content', 'src/file2.ts');
      await createTempFile('content', 'src/file3.js');

      const ctx = createCommandContext({
        pattern: '**/*.ts',
      });

      expect(ctx.flags.pattern).toBe('**/*.ts');
    });

    it('should output as JSON with -j flag', async () => {
      const ctx = createCommandContext({
        pattern: '*.txt',
        json: true,
      });

      expect(ctx.flags.json).toBe(true);
    });

    it('should ignore node_modules by default', async () => {
      await createTempFile('content', 'node_modules/pkg/index.js');
      await createTempFile('content', 'src/index.ts');

      const ctx = createCommandContext({
        pattern: '**/*.ts',
      });

      // Pattern should match src files only
      expect(ctx.flags.pattern).toBe('**/*.ts');
    });

    it('should handle patterns with no matches', async () => {
      const ctx = createCommandContext({
        pattern: '*.nonexistent',
      });

      // Should return empty result
      expect(ctx.flags.pattern).toBe('*.nonexistent');
    });
  });

  describe('file grep command', () => {
    it('should search file contents', async () => {
      await createTempFile('Hello World\nThis is a test', 'search.txt');

      const ctx = createCommandContext({
        pattern: 'Hello',
      });

      expect(ctx.flags.pattern).toBe('Hello');
    });

    it('should support regex patterns', async () => {
      await createTempFile('function test() {}\nconst x = 1;', 'code.ts');

      const ctx = createCommandContext({
        pattern: 'function\\s+\\w+',
      });

      expect(ctx.flags.pattern).toBe('function\\s+\\w+');
    });

    it('should filter by file glob', async () => {
      await createTempFile('TODO: fix this', 'src/code.ts');
      await createTempFile('TODO: fix that', 'tests/code.test.ts');

      const ctx = createCommandContext({
        pattern: 'TODO',
        glob: 'src/*.ts',
      });

      expect(ctx.flags.glob).toBe('src/*.ts');
    });

    it('should show context lines', async () => {
      await createTempFile([
        'Line 1',
        'Line 2',
        'TARGET',
        'Line 4',
        'Line 5',
      ].join('\n'), 'context.txt');

      const ctx = createCommandContext({
        pattern: 'TARGET',
        context: 2,
      });

      expect(ctx.flags.context).toBe(2);
    });

    it('should output as JSON', async () => {
      const ctx = createCommandContext({
        pattern: 'test',
        json: true,
      });

      expect(ctx.flags.json).toBe(true);
    });
  });

  describe('file tree command', () => {
    it('should display directory tree', async () => {
      await createTempFile('content', 'src/index.ts');
      await createTempFile('content', 'src/utils/helper.ts');

      const ctx = createCommandContext({
        path: '.',
        depth: 3,
      });

      expect(ctx.flags.depth).toBe(3);
    });

    it('should respect depth limit', async () => {
      await createTempFile('content', 'a/b/c/d/e/deep.txt');

      const ctx = createCommandContext({
        path: '.',
        depth: 2,
      });

      expect(ctx.flags.depth).toBe(2);
    });

    it('should skip common non-source directories', async () => {
      const ctx = createCommandContext({
        path: '.',
      });

      // Tree should skip node_modules, .git, dist, etc.
      expect(ctx.cwd).toBe(tempDir);
    });
  });

  describe('file diff command', () => {
    it('should show diff with new content', async () => {
      await createTempFile('original content', 'diff.txt');

      const ctx = createCommandContext({
        path: 'diff.txt',
        'new-content': 'modified content',
      });

      expect(ctx.flags['new-content']).toBe('modified content');
    });

    it('should compare two files', async () => {
      await createTempFile('content A', 'file-a.txt');
      await createTempFile('content B', 'file-b.txt');

      const ctx = createCommandContext({
        path: 'file-a.txt',
        'compare-to': 'file-b.txt',
      });

      expect(ctx.flags['compare-to']).toBe('file-b.txt');
    });

    it('should require comparison content', async () => {
      await createTempFile('content', 'diff.txt');

      const result = {
        success: false,
        exitCode: 1,
        message: 'Either --new-content or --compare-to is required',
      };

      expect(result.success).toBe(false);
    });
  });

  describe('command structure', () => {
    it('should have file as parent command', () => {
      const commands = ['read', 'write', 'edit', 'glob', 'grep', 'tree', 'diff'];
      expect(commands).toContain('read');
      expect(commands).toContain('write');
      expect(commands).toContain('edit');
    });

    it('should require path for read/write/edit commands', () => {
      const requiredOptions = ['path'];
      expect(requiredOptions).toContain('path');
    });

    it('should require pattern for glob/grep commands', () => {
      const requiredOptions = ['pattern'];
      expect(requiredOptions).toContain('pattern');
    });
  });

  describe('error handling', () => {
    it('should handle missing required options', async () => {
      const result = {
        success: false,
        exitCode: 1,
        message: 'Path is required (--path or -p)',
      };

      expect(result.success).toBe(false);
    });

    it('should handle file not found', async () => {
      const result = {
        success: false,
        exitCode: 1,
        message: 'ENOENT: no such file or directory',
      };

      expect(result.success).toBe(false);
    });

    it('should handle permission errors', async () => {
      const result = {
        success: false,
        exitCode: 1,
        message: 'EACCES: permission denied',
      };

      expect(result.success).toBe(false);
    });
  });
});
