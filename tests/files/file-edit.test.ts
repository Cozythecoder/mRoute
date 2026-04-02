/**
 * File Edit Tool Tests
 * Tests for FileEditTool - file editing with diff generation
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileEditTool } from '@mroute/core';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';

describe('FileEditTool', () => {
  let tool: FileEditTool;
  let tempDir: string;
  let testFiles: string[] = [];

  async function createTempFile(content: string, ext = '.txt'): Promise<string> {
    const filename = `test-${randomBytes(8).toString('hex')}${ext}`;
    const filepath = join(tempDir, filename);
    await fs.writeFile(filepath, content, 'utf-8');
    testFiles.push(filepath);
    return filepath;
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
    tool = new FileEditTool();
    tempDir = join(tmpdir(), `mroute-test-${randomBytes(4).toString('hex')}`);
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
      await fs.rmdir(tempDir);
    } catch {
      // Ignore errors during cleanup
    }
  });

  describe('basic editing', () => {
    it('should replace a string in a file', async () => {
      const originalContent = 'Hello, World!\nThis is a test.';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'World', newString: 'Universe' },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file_edit',
        path: relativePath,
        success: true,
        oldContent: 'World',
        newContent: 'Universe',
      });

      // Verify the file was actually modified
      const newContent = await fs.readFile(filepath, 'utf-8');
      expect(newContent).toBe('Hello, Universe!\nThis is a test.');
    });

    it('should replace multi-line strings', async () => {
      const originalContent = 'Line 1\nLine 2\nLine 3\nLine 4';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'Line 2\nLine 3', newString: 'New Line 2\nNew Line 3' },
        createContext()
      );

      expect(result.success).toBe(true);

      const newContent = await fs.readFile(filepath, 'utf-8');
      expect(newContent).toBe('Line 1\nNew Line 2\nNew Line 3\nLine 4');
    });

    it('should calculate correct line numbers', async () => {
      const originalContent = 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'Line 3', newString: 'Modified Line 3' },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        lineStart: 3,
        lineEnd: 3,
      });
    });

    it('should include preview of changes', async () => {
      const originalContent = 'Before\nTarget\nAfter';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'Target', newString: 'Modified' },
        createContext()
      );

      expect(result.success).toBe(true);
      expect(result.result).toHaveProperty('preview');
      expect(typeof result.result.preview).toBe('string');
    });
  });

  describe('edge cases', () => {
    it('should reject when oldString is not found', async () => {
      const originalContent = 'Hello, World!';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'NonExistent', newString: 'Replacement' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Could not find the text to replace');
    });

    it('should reject multiple occurrences without context', async () => {
      const originalContent = 'Hello World\nWorld is great\nGoodbye World';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'World', newString: 'Universe' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('3 occurrences');
      expect(result.error?.message).toContain('must be unique');
    });

    it('should handle single occurrence', async () => {
      const originalContent = 'Unique string here';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'Unique', newString: 'Common' },
        createContext()
      );

      expect(result.success).toBe(true);
    });

    it('should handle empty newString (deletion)', async () => {
      const originalContent = 'Hello, World!';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: ', World', newString: '' },
        createContext()
      );

      expect(result.success).toBe(true);

      const newContent = await fs.readFile(filepath, 'utf-8');
      expect(newContent).toBe('Hello!');
    });

    it('should handle newString with special characters', async () => {
      const originalContent = 'Replace me';
      const filepath = await createTempFile(originalContent);
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'Replace me', newString: 'With "quotes" and \n newlines' },
        createContext()
      );

      expect(result.success).toBe(true);

      const newContent = await fs.readFile(filepath, 'utf-8');
      expect(newContent).toBe('With "quotes" and \n newlines');
    });
  });

  describe('permission checks', () => {
    it('should fail without file edit permission', async () => {
      const filepath = await createTempFile('test content');
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'test', newString: 'modified' },
        createContext({ fileRead: true, fileWrite: false, fileEdit: false })
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should succeed with file edit permission', async () => {
      const filepath = await createTempFile('test content');
      const relativePath = filepath.replace(tempDir + '/', '');

      const result = await tool.execute(
        { path: relativePath, oldString: 'test', newString: 'modified' },
        createContext({ fileRead: true, fileWrite: false, fileEdit: true })
      );

      expect(result.success).toBe(true);
    });
  });

  describe('error handling', () => {
    it('should handle non-existent files', async () => {
      const result = await tool.execute(
        { path: 'non-existent.txt', oldString: 'test', newString: 'modified' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('FILE_NOT_FOUND');
    });

    it('should reject path traversal', async () => {
      const result = await tool.execute(
        { path: '../etc/passwd', oldString: 'root', newString: 'admin' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace root');
    });
  });

  describe('input validation', () => {
    it('should reject missing path', async () => {
      const result = await tool.execute(
        { oldString: 'test', newString: 'modified' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should reject missing oldString', async () => {
      const result = await tool.execute(
        { path: 'test.txt', newString: 'modified' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should reject missing newString', async () => {
      const result = await tool.execute(
        { path: 'test.txt', oldString: 'test' },
        createContext()
      );

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('tool definition', () => {
    it('should have correct definition', () => {
      expect(tool.definition.name).toBe('FileEditTool');
      expect(tool.definition.category).toBe('file');
      expect(tool.definition.requiresApproval).toBe(true);
      expect(tool.definition.dangerous).toBe(true);
      expect(tool.definition.aliases).toContain('edit');
      expect(tool.definition.aliases).toContain('replace');
    });
  });
});
