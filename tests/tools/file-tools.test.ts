/**
 * File Tools Tests
 * Tests for FileReadTool, FileEditTool, and FileWriteTool
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  FileReadTool,
  FileEditTool,
  FileWriteTool,
  toolRegistry,
  createToolExecutor,
  DEFAULT_PERMISSIONS,
} from '@mroute/core';
import { mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('File Tools', () => {
  let testDir: string;
  let executor: ReturnType<typeof createToolExecutor>;

  beforeEach(async () => {
    // Create a temporary directory for testing
    testDir = join(tmpdir(), `mroute-file-tools-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });

    // Create executor with full permissions
    executor = createToolExecutor({
      workspaceRoot: testDir,
      permissions: {
        ...DEFAULT_PERMISSIONS,
        fileRead: true,
        fileWrite: true,
        fileEdit: true,
      },
    });

    // Register tools
    toolRegistry.register(new FileReadTool());
    toolRegistry.register(new FileEditTool());
    toolRegistry.register(new FileWriteTool());
  });

  afterEach(async () => {
    // Clean up test directory
    try {
      await rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    // Unregister tools
    toolRegistry.unregister('filereadtool');
    toolRegistry.unregister('fileedittool');
    toolRegistry.unregister('filewritetool');
  });

  describe('FileReadTool', () => {
    it('should read a file successfully', async () => {
      const content = 'Hello, World!';
      const filePath = 'test.txt';
      await writeFile(join(testDir, filePath), content, 'utf-8');

      const result = await executor.execute('FileReadTool', { path: filePath });

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file',
        path: filePath,
        content,
        totalLines: 1,
        size: content.length,
      });
    });

    it('should read specific lines with offset and limit', async () => {
      const lines = ['Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5'];
      const filePath = 'multiline.txt';
      await writeFile(join(testDir, filePath), lines.join('\n'), 'utf-8');

      const result = await executor.execute('FileReadTool', {
        path: filePath,
        offset: 2,
        limit: 2,
      });

      expect(result.success).toBe(true);
      expect(result.result?.content).toBe('Line 2\nLine 3');
      expect(result.result?.linesRead).toBe(2);
    });

    it('should fail when file does not exist', async () => {
      const result = await executor.execute('FileReadTool', { path: 'nonexistent.txt' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('FILE_NOT_FOUND');
    });

    it('should fail without read permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: {
          ...DEFAULT_PERMISSIONS,
          fileRead: false,
        },
      });

      const result = await restrictedExecutor.execute('FileReadTool', { path: 'test.txt' });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should report progress during execution', async () => {
      const content = 'Test content';
      await writeFile(join(testDir, 'progress.txt'), content, 'utf-8');

      const progressCallbacks: Array<{ stage: string; percent?: number }> = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: { ...DEFAULT_PERMISSIONS, fileRead: true },
        onProgress: (toolName, progress) => {
          progressCallbacks.push({ stage: progress.stage, percent: progress.percent });
        },
      });

      await progressExecutor.execute('FileReadTool', { path: 'progress.txt' });

      expect(progressCallbacks.length).toBeGreaterThan(0);
      expect(progressCallbacks[0]?.stage).toBe('reading');
      expect(progressCallbacks.some(p => p.stage === 'complete')).toBe(true);
    });

    it('should handle binary files gracefully', async () => {
      const binaryContent = Buffer.from([0x00, 0x01, 0x02, 0x03]);
      await writeFile(join(testDir, 'binary.bin'), binaryContent);

      const result = await executor.execute('FileReadTool', { path: 'binary.bin' });

      expect(result.success).toBe(true);
      expect(result.result?.size).toBe(4);
    });

    it('should prevent path traversal attacks', async () => {
      const result = await executor.execute('FileReadTool', { path: '../../../etc/passwd' });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace');
    });

    it('should validate input schema', async () => {
      const result = await executor.execute('FileReadTool', { invalidField: 'value' });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('FileWriteTool', () => {
    it('should write a new file', async () => {
      const content = 'New file content';
      const filePath = 'newfile.txt';

      const result = await executor.execute('FileWriteTool', {
        path: filePath,
        content,
      });

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file_write',
        path: filePath,
        success: true,
        size: content.length,
        lines: 1,
      });

      // Verify file was created
      const writtenContent = await readFile(join(testDir, filePath), 'utf-8');
      expect(writtenContent).toBe(content);
    });

    it('should create parent directories automatically', async () => {
      const content = 'Nested file';
      const filePath = 'deep/nested/path/file.txt';

      const result = await executor.execute('FileWriteTool', {
        path: filePath,
        content,
        createDirectories: true,
      });

      expect(result.success).toBe(true);

      const writtenContent = await readFile(join(testDir, filePath), 'utf-8');
      expect(writtenContent).toBe(content);
    });

    it('should overwrite existing files', async () => {
      const filePath = 'existing.txt';
      await writeFile(join(testDir, filePath), 'Old content', 'utf-8');

      const newContent = 'New content';
      const result = await executor.execute('FileWriteTool', {
        path: filePath,
        content: newContent,
      });

      expect(result.success).toBe(true);

      const writtenContent = await readFile(join(testDir, filePath), 'utf-8');
      expect(writtenContent).toBe(newContent);
    });

    it('should require approval by default', () => {
      const tool = new FileWriteTool();
      expect(tool.definition.requiresApproval).toBe(true);
      expect(tool.definition.dangerous).toBe(true);
    });

    it('should fail without write permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: {
          ...DEFAULT_PERMISSIONS,
          fileWrite: false,
        },
      });

      const result = await restrictedExecutor.execute('FileWriteTool', {
        path: 'test.txt',
        content: 'content',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should prevent writing outside workspace', async () => {
      const result = await executor.execute('FileWriteTool', {
        path: '/etc/passwd',
        content: 'malicious',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace');
    });

    it('should report progress during write', async () => {
      const progressCallbacks: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: { ...DEFAULT_PERMISSIONS, fileWrite: true },
        onProgress: (toolName, progress) => {
          progressCallbacks.push(progress.stage);
        },
      });

      await progressExecutor.execute('FileWriteTool', {
        path: 'progress.txt',
        content: 'test',
      });

      expect(progressCallbacks).toContain('preparing');
      expect(progressCallbacks).toContain('complete');
    });
  });

  describe('FileEditTool', () => {
    it('should edit a file successfully', async () => {
      const originalContent = 'Hello, Old World!';
      const filePath = 'editable.txt';
      await writeFile(join(testDir, filePath), originalContent, 'utf-8');

      const result = await executor.execute('FileEditTool', {
        path: filePath,
        oldString: 'Old',
        newString: 'New',
      });

      expect(result.success).toBe(true);
      expect(result.result).toMatchObject({
        type: 'file_edit',
        path: filePath,
        success: true,
      });

      const editedContent = await readFile(join(testDir, filePath), 'utf-8');
      expect(editedContent).toBe('Hello, New World!');
    });

    it('should fail if old string not found', async () => {
      const filePath = 'notfound.txt';
      await writeFile(join(testDir, filePath), 'Some content', 'utf-8');

      const result = await executor.execute('FileEditTool', {
        path: filePath,
        oldString: 'Nonexistent',
        newString: 'Replacement',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Could not find the text');
    });

    it('should fail if old string appears multiple times', async () => {
      const filePath = 'duplicate.txt';
      await writeFile(join(testDir, filePath), 'test test test', 'utf-8');

      const result = await executor.execute('FileEditTool', {
        path: filePath,
        oldString: 'test',
        newString: 'replaced',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('3 occurrences');
    });

    it('should include line numbers in result', async () => {
      const content = 'Line 1\nLine 2\nTarget line\nLine 4';
      const filePath = 'lines.txt';
      await writeFile(join(testDir, filePath), content, 'utf-8');

      const result = await executor.execute('FileEditTool', {
        path: filePath,
        oldString: 'Target line',
        newString: 'Modified line',
      });

      expect(result.success).toBe(true);
      expect(result.result?.lineStart).toBe(3);
      expect(result.result?.lineEnd).toBe(3);
    });

    it('should include preview in result', async () => {
      const content = 'Line 1\nLine 2\nLine 3\nOld content\nLine 5\nLine 6';
      const filePath = 'preview.txt';
      await writeFile(join(testDir, filePath), content, 'utf-8');

      const result = await executor.execute('FileEditTool', {
        path: filePath,
        oldString: 'Old content',
        newString: 'New content',
      });

      expect(result.success).toBe(true);
      expect(result.result?.preview).toContain('Line 2');
      expect(result.result?.preview).toContain('New content');
      expect(result.result?.preview).toContain('Line 6');
    });

    it('should require approval', () => {
      const tool = new FileEditTool();
      expect(tool.definition.requiresApproval).toBe(true);
      expect(tool.definition.dangerous).toBe(true);
    });

    it('should fail without edit permission', async () => {
      const filePath = 'protected.txt';
      await writeFile(join(testDir, filePath), 'content', 'utf-8');

      const restrictedExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: {
          ...DEFAULT_PERMISSIONS,
          fileEdit: false,
        },
      });

      const result = await restrictedExecutor.execute('FileEditTool', {
        path: filePath,
        oldString: 'content',
        newString: 'modified',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should report progress during edit', async () => {
      const filePath = 'progress.txt';
      await writeFile(join(testDir, filePath), 'old content here', 'utf-8');

      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: { ...DEFAULT_PERMISSIONS, fileEdit: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('FileEditTool', {
        path: filePath,
        oldString: 'old content',
        newString: 'new content',
      });

      expect(progressStages).toContain('reading');
      expect(progressStages).toContain('searching');
      expect(progressStages).toContain('editing');
      expect(progressStages).toContain('complete');
    });
  });

  describe('Tool Aliases', () => {
    beforeEach(async () => {
      await writeFile(join(testDir, 'alias-test.txt'), 'test content', 'utf-8');
    });

    it('should work with FileReadTool aliases', async () => {
      const result = await executor.execute('read', { path: 'alias-test.txt' });
      expect(result.success).toBe(true);
    });

    it('should work with FileEditTool aliases', async () => {
      const result = await executor.execute('edit', {
        path: 'alias-test.txt',
        oldString: 'test',
        newString: 'modified',
      });
      expect(result.success).toBe(true);
    });

    it('should work with FileWriteTool aliases', async () => {
      const result = await executor.execute('write', {
        path: 'alias-write.txt',
        content: 'written via alias',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle permission errors', async () => {
      const result = await executor.execute('FileReadTool', { path: '/root/secret' });
      expect(result.success).toBe(false);
    });

    it('should provide recoverable flag in errors', async () => {
      const result = await executor.execute('FileReadTool', { path: 'nonexistent.txt' });
      expect(result.error?.recoverable).toBe(true);
    });

    it('should include execution time in result', async () => {
      const filePath = 'timing.txt';
      await writeFile(join(testDir, filePath), 'content', 'utf-8');

      const result = await executor.execute('FileReadTool', { path: filePath });
      expect(result.executionTime).toBeGreaterThanOrEqual(0);
    });

    it('should include requestId in result', async () => {
      const filePath = 'request.txt';
      await writeFile(join(testDir, filePath), 'content', 'utf-8');

      const result = await executor.execute('FileReadTool', { path: filePath });
      expect(result.requestId).toMatch(/^req-/);
    });
  });
});
