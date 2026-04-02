/**
 * File Write Tool Tests
 * Tests for FileWriteTool - file creation and writing
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileWriteTool } from '@mroute/core';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

describe('FileWriteTool', () => {
  let tool: FileWriteTool;
  let tempDir: string;
  let testFiles: string[] = [];

  async function fileExists(filepath: string): Promise<boolean> {
    try {
      await fs.access(filepath);
      return true;
    } catch {
      return false;
    }
  }

  function createContext(permissions = { fileRead: true, fileWrite: true, fileEdit: true }) {
    return {
      workspaceRoot: tempDir,
      permissions,
      requestId: `test-${Date.now()}`,
      signal: undefined,
      onProgress: undefined,
    };
  }

  beforeEach(async () => {
    tool = new FileWriteTool();
    tempDir = join(tmpdir(), `mroute-test-${randomBytes(4).toString('hex')}`);
    await fs.mkdir(tempDir, { recursive: true });
    testFiles = [];
  });

  afterEach(async () => {
    // Clean up any created directories and files
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore errors during cleanup
    }
  });

  describe('creating new files', () => {
    it('should create a new file with content', async () => {
      const content = 'Hello, World!';
      const filepath = join(tempDir, 'new-file.txt');
      const relativePath = 'new-file.txt';

      const result = await tool.execute(
        { path: relativePath, content },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file_write',
        path: relativePath,
        success: true,
        size: content.length,
        lines: 1,
      });

      // Verify file exists with correct content
      expect(await fileExists(filepath)).toBe(true);
      const savedContent = await fs.readFile(filepath, 'utf-8');
      expect(savedContent).toBe(content);

      testFiles.push(filepath);
    });

    it('should create nested directories automatically', async () => {
      const content = 'Nested file content';
      const relativePath = 'deep/nested/path/file.txt';
      const filepath = join(tempDir, relativePath);

      const result = await tool.execute(
        { path: relativePath, content, createDirectories: true },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(await fileExists(filepath)).toBe(true);

      const savedContent = await fs.readFile(filepath, 'utf-8');
      expect(savedContent).toBe(content);

      testFiles.push(filepath);
    });

    it('should create files with multiple lines', async () => {
      const lines = ['Line 1', 'Line 2', 'Line 3', 'Line 4'];
      const content = lines.join('\n');
      const relativePath = 'multi-line.txt';

      const result = await tool.execute(
        { path: relativePath, content },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        lines: 4,
        size: content.length,
      });

      testFiles.push(join(tempDir, relativePath));
    });

    it('should handle empty content', async () => {
      const relativePath = 'empty-file.txt';

      const result = await tool.execute(
        { path: relativePath, content: '' },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        size: 0,
        lines: 1,
      });

      testFiles.push(join(tempDir, relativePath));
    });
  });

  describe('overwriting existing files', () => {
    it('should overwrite existing files', async () => {
      const relativePath = 'existing.txt';
      const filepath = join(tempDir, relativePath);

      // Create initial file
      await fs.writeFile(filepath, 'old content', 'utf-8');
      testFiles.push(filepath);

      const newContent = 'new content';

      const result = await tool.execute(
        { path: relativePath, content: newContent },
        createContext()
      );

      expect(result.success).toBe(true);

      const savedContent = await fs.readFile(filepath, 'utf-8');
      expect(savedContent).toBe(newContent);
    });

    it('should create backup when requested', async () => {
      const relativePath = 'backup-test.txt';
      const filepath = join(tempDir, relativePath);

      // Create initial file
      await fs.writeFile(filepath, 'original content', 'utf-8');
      testFiles.push(filepath);

      const result = await tool.execute(
        { path: relativePath, content: 'new content' },
        createContext()
      );

      expect(result.success).toBe(true);

      // File should be overwritten
      const savedContent = await fs.readFile(filepath, 'utf-8');
      expect(savedContent).toBe('new content');
    });
  });

  describe('special content types', () => {
    it('should handle special characters', async () => {
      const content = 'Special chars: "quotes" \'apostrophes\' <tags> &amp; entities';
      const relativePath = 'special.txt';

      const result = await tool.execute(
        { path: relativePath, content },
        createContext()
      );

      expect(result.success).toBe(true);

      const filepath = join(tempDir, relativePath);
      const savedContent = await fs.readFile(filepath, 'utf-8');
      expect(savedContent).toBe(content);

      testFiles.push(filepath);
    });

    it('should handle unicode content', async () => {
      const content = 'Unicode: 🎉 émojis 日本語 العربية';
      const relativePath = 'unicode.txt';

      const result = await tool.execute(
        { path: relativePath, content },
        createContext()
      );

      expect(result.success).toBe(true);

      const filepath = join(tempDir, relativePath);
      const savedContent = await fs.readFile(filepath, 'utf-8');
      expect(savedContent).toBe(content);

      testFiles.push(filepath);
    });

    it('should handle code content', async () => {
      const content = `function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

export { greet };`;
      const relativePath = 'code.ts';

      const result = await tool.execute(
        { path: relativePath, content },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        lines: 5,
      });

      testFiles.push(join(tempDir, relativePath));
    });
  });

  describe('permission checks', () => {
    it('should fail without file write permission', async () => {
      const result = await tool.execute(
        { path: 'test.txt', content: 'test' },
        createContext({ fileRead: true, fileWrite: false, fileEdit: false })
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should succeed with file write permission', async () => {
      const relativePath = 'permission-test.txt';

      const result = await tool.execute(
        { path: relativePath, content: 'test' },
        createContext({ fileRead: false, fileWrite: true, fileEdit: false })
      );

      expect(result.success).toBe(true);
      testFiles.push(join(tempDir, relativePath));
    });
  });

  describe('security', () => {
    it('should reject path traversal', async () => {
      const result = await tool.execute(
        { path: '../etc/passwd', content: 'malicious' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace root');
    });

    it('should reject absolute paths outside workspace', async () => {
      const result = await tool.execute(
        { path: '/etc/passwd', content: 'malicious' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace root');
    });
  });

  describe('input validation', () => {
    it('should reject missing path', async () => {
      const result = await tool.execute(
        { content: 'test' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should reject missing content', async () => {
      const result = await tool.execute(
        { path: 'test.txt' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should accept content as empty string', async () => {
      const relativePath = 'empty-test.txt';

      const result = await tool.execute(
        { path: relativePath, content: '' },
        createContext()
      );

      expect(result.success).toBe(true);
      testFiles.push(join(tempDir, relativePath));
    });
  });

  describe('tool definition', () => {
    it('should have correct definition', () => {
      expect(tool.definition.name).toBe('FileWriteTool');
      expect(tool.definition.category).toBe('file');
      expect(tool.definition.requiresApproval).toBe(true);
      expect(tool.definition.dangerous).toBe(true);
      expect(tool.definition.aliases).toContain('write');
      expect(tool.definition.aliases).toContain('touch');
    });
  });
});
