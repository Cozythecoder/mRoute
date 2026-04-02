/**
 * File Read Tool Tests
 * Tests for FileReadTool - text, image, PDF, notebook file reading
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileReadTool } from '@mroute/core';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

describe('FileReadTool', () => {
  let tool: FileReadTool;
  let tempDir: string;
  let testFiles: string[] = [];

  // Helper to create temp file
  async function createTempFile(content: string | Buffer, ext = '.txt'): Promise<string> {
    const filename = `test-${randomBytes(8).toString('hex')}${ext}`;
    const filepath = join(tempDir, filename);
    await fs.writeFile(filepath, content, typeof content === 'string' ? 'utf-8' : undefined);
    testFiles.push(filepath);
    return filepath;
  }

  // Create tool context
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
    tool = new FileReadTool();
    tempDir = join(tmpdir(), `mroute-test-${randomBytes(4).toString('hex')}`);
    await fs.mkdir(tempDir, { recursive: true });
    testFiles = [];
  });

  afterEach(async () => {
    // Clean up temp files
    for (const file of testFiles) {
      try {
        await fs.unlink(file);
      } catch {
        // Ignore errors during cleanup
      }
    }
    try {
      await fs.rmdir(tempDir);
    } catch {
      // Ignore errors during cleanup
    }
  });

  describe('text file reading', () => {
    it('should read a simple text file', async () => {
      const content = 'Hello, World!\nThis is a test file.\nLine 3.';
      const filepath = await createTempFile(content);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute({ path: relativePath }, createContext());

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file',
        path: relativePath,
        content,
        totalLines: 3,
        size: content.length,
      });
    });

    it('should read with offset and limit', async () => {
      const lines = Array.from({ length: 100 }, (_, i) => `Line ${i + 1}`);
      const content = lines.join('\n');
      const filepath = await createTempFile(content);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, offset: 10, limit: 5 },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file',
        path: relativePath,
        content: lines.slice(9, 14).join('\n'),
        totalLines: 100,
        linesRead: 5,
      });
    });

    it('should handle empty files', async () => {
      const filepath = await createTempFile('');
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute({ path: relativePath }, createContext());

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file',
        content: '',
        totalLines: 1,
        linesRead: 1,
      });
    });

    it('should handle large files within limits', async () => {
      const lines = Array.from({ length: 1000 }, (_, i) => `Line ${i + 1} with some content`);
      const content = lines.join('\n');
      const filepath = await createTempFile(content);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute({ path: relativePath }, createContext());

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file',
        totalLines: 1000,
      });
    });
  });

  describe('permission checks', () => {
    it('should fail without file read permission', async () => {
      const filepath = await createTempFile('test content');
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath },
        createContext({ fileRead: false, fileWrite: false, fileEdit: false })
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('EXECUTION_ERROR');
      expect(result.error?.message).toContain('Permission denied');
    });
  });

  describe('error handling', () => {
    it('should handle non-existent files', async () => {
      const result = await tool.execute(
        { path: 'non-existent-file.txt' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('File not found');
    });

    it('should reject directories', async () => {
      const dirPath = join(tempDir, 'test-dir');
      await fs.mkdir(dirPath);

      const result = await tool.execute(
        { path: 'test-dir' },
        createContext()
      );

      expect(result.success).toBe(false);
      // Directory read results in EISDIR error
      expect(result.error?.message).toMatch(/File not found|EISDIR|directory/);
    });

    it('should reject path traversal attempts', async () => {
      const result = await tool.execute(
        { path: '../etc/passwd' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace root');
    });

    it('should reject absolute paths outside workspace', async () => {
      const result = await tool.execute(
        { path: '/etc/passwd' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace root');
    });
  });

  describe('input validation', () => {
    it('should reject missing path parameter', async () => {
      const result = await tool.execute({}, createContext());

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid offset type', async () => {
      const filepath = await createTempFile('test');
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, offset: 'not-a-number' as unknown as number },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('tool definition', () => {
    it('should have correct definition', () => {
      expect(tool.definition.name).toBe('FileReadTool');
      expect(tool.definition.category).toBe('file');
      expect(tool.definition.requiresApproval).toBe(false);
      expect(tool.definition.dangerous).toBe(false);
      expect(tool.definition.aliases).toContain('read');
      expect(tool.definition.aliases).toContain('cat');
    });

    it('should validate correct input', () => {
      const validation = tool.validate({ path: 'test.txt' });
      expect(validation.valid).toBe(true);
    });

    it('should reject invalid input', () => {
      const validation = tool.validate({ offset: 1 });
      expect(validation.valid).toBe(false);
      expect(validation.errors).toBeDefined();
      expect(validation.errors?.length).toBeGreaterThan(0);
    });
  });
});
