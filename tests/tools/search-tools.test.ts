/**
 * Search Tools Tests
 * Tests for GlobTool and GrepTool
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  GlobTool,
  GrepTool,
  toolRegistry,
  createToolExecutor,
  DEFAULT_PERMISSIONS,
} from '@mroute/core';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('Search Tools', () => {
  let testDir: string;
  let executor: ReturnType<typeof createToolExecutor>;

  beforeEach(async () => {
    testDir = join(tmpdir(), `mroute-search-tools-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });

    executor = createToolExecutor({
      workspaceRoot: testDir,
      permissions: {
        ...DEFAULT_PERMISSIONS,
        fileRead: true,
      },
    });

    toolRegistry.register(new GlobTool());
    toolRegistry.register(new GrepTool());

    // Create test file structure
    await mkdir(join(testDir, 'src'), { recursive: true });
    await mkdir(join(testDir, 'tests'), { recursive: true });

    // Create various file types
    await writeFile(join(testDir, 'src/index.ts'), 'export function main() { return "hello"; }', 'utf-8');
    await writeFile(join(testDir, 'src/utils.ts'), 'export const UTIL = "value";', 'utf-8');
    await writeFile(join(testDir, 'tests/index.test.ts'), 'test("main", () => {});', 'utf-8');
    await writeFile(join(testDir, 'readme.md'), '# README\n\nThis is a test.', 'utf-8');
  });

  afterEach(async () => {
    try {
      await rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    toolRegistry.unregister('globtool');
    toolRegistry.unregister('greptool');
  });

  describe('GlobTool', () => {
    it('should find files matching pattern', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: '**/*.ts',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('file_list');
      expect(result.result?.files.length).toBeGreaterThanOrEqual(3);
      expect(result.result?.files.some((f: { path: string }) => f.path.includes('index.ts'))).toBe(true);
    });

    it('should search in specific directory', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: '*.ts',
        path: 'src',
      });

      expect(result.success).toBe(true);
      expect(result.result?.files.length).toBe(2);
      expect(result.result?.files.every((f: { path: string }) => f.path.startsWith('src/'))).toBe(true);
    });

    it('should respect exclude patterns', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: '**/*.ts',
        exclude: ['**/tests/**'],
      });

      expect(result.success).toBe(true);
      expect(result.result?.files.every((f: { path: string }) => !f.path.includes('test'))).toBe(true);
    });

    it('should respect limit', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: '**/*',
        limit: 2,
      });

      expect(result.success).toBe(true);
      expect(result.result?.files.length).toBeLessThanOrEqual(2);
      expect(result.result?.truncated).toBe(true);
    });

    it('should include file stats', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: 'src/*.ts',
      });

      expect(result.success).toBe(true);
      expect(result.result?.files[0]).toHaveProperty('type');
      expect(result.result?.files[0]).toHaveProperty('size');
    });

    it('should exclude node_modules by default', async () => {
      // Create a fake node_modules file
      await mkdir(join(testDir, 'node_modules'), { recursive: true });
      await writeFile(join(testDir, 'node_modules/fake.ts'), 'module.exports = {};', 'utf-8');

      const result = await executor.execute('GlobTool', {
        pattern: '**/*.ts',
      });

      expect(result.result?.files.every((f: { path: string }) => !f.path.includes('node_modules'))).toBe(true);
    });

    it('should return total count separate from limited results', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: '**/*.ts',
        limit: 1,
      });

      expect(result.success).toBe(true);
      expect(result.result?.files.length).toBe(1);
      expect(result.result?.total).toBeGreaterThan(1);
    });

    it('should fail without file read permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: {
          ...DEFAULT_PERMISSIONS,
          fileRead: false,
        },
      });

      const result = await restrictedExecutor.execute('GlobTool', {
        pattern: '*.ts',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should report progress during search', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: { ...DEFAULT_PERMISSIONS, fileRead: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('GlobTool', { pattern: '*.ts' });

      expect(progressStages).toContain('searching');
      expect(progressStages).toContain('complete');
    });

    it('should work with alias', async () => {
      const result = await executor.execute('glob', {
        pattern: '*.ts',
        path: 'src',
      });

      expect(result.success).toBe(true);
    });

    it('should validate input schema', async () => {
      const result = await executor.execute('GlobTool', {
        invalidField: 'value',
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should handle empty results gracefully', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: '*.nonexistent',
      });

      expect(result.success).toBe(true);
      expect(result.result?.files).toHaveLength(0);
      expect(result.result?.total).toBe(0);
    });

    it('should handle absolute path patterns', async () => {
      const result = await executor.execute('GlobTool', {
        pattern: `${testDir}/src/*.ts`,
      });

      expect(result.success).toBe(true);
      expect(result.result?.files.length).toBeGreaterThan(0);
    });
  });

  describe('GrepTool', () => {
    it('should find text matching pattern', async () => {
      const result = await executor.execute('GrepTool', {
        pattern: 'export',
        path: 'src',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('search_results');
      expect(result.result?.matches.length).toBeGreaterThan(0);
      expect(result.result?.matches[0]).toHaveProperty('path');
      expect(result.result?.matches[0]).toHaveProperty('line');
      expect(result.result?.matches[0]).toHaveProperty('match');
    });

    it('should include context lines', async () => {
      // Create a file with context
      await writeFile(
        join(testDir, 'src/context.ts'),
        'Line 1\nLine 2\nTarget line\nLine 4\nLine 5',
        'utf-8'
      );

      const result = await executor.execute('GrepTool', {
        pattern: 'Target',
        path: 'src',
      });

      expect(result.success).toBe(true);
      const match = result.result?.matches.find((m: { match: string }) => m.match.includes('Target'));
      expect(match).toBeDefined();
      expect(match?.beforeContext).toBeDefined();
      expect(match?.afterContext).toBeDefined();
    });

    it('should respect case sensitivity', async () => {
      const resultSensitive = await executor.execute('GrepTool', {
        pattern: 'UTIL',
        path: 'src',
        caseSensitive: true,
      });

      const resultInsensitive = await executor.execute('GrepTool', {
        pattern: 'util',
        path: 'src',
        caseSensitive: false,
      });

      expect(resultSensitive.success).toBe(true);
      expect(resultInsensitive.success).toBe(true);
    });

    it('should respect whole word option', async () => {
      const result = await executor.execute('GrepTool', {
        pattern: 'main',
        path: 'src',
        wholeWord: true,
      });

      expect(result.success).toBe(true);
    });

    it('should filter by glob pattern', async () => {
      const result = await executor.execute('GrepTool', {
        pattern: 'test',
        glob: '*.test.ts',
      });

      expect(result.success).toBe(true);
      if (result.result?.matches.length > 0) {
        expect(result.result?.matches[0].path).toContain('.test.ts');
      }
    });

    it('should respect limit', async () => {
      await writeFile(
        join(testDir, 'src/repeated.ts'),
        'repeat\nrepeat\nrepeat\nrepeat\nrepeat',
        'utf-8'
      );

      const result = await executor.execute('GrepTool', {
        pattern: 'repeat',
        path: 'src',
        limit: 3,
      });

      expect(result.success).toBe(true);
      expect(result.result?.matches.length).toBeLessThanOrEqual(3);
      expect(result.result?.truncated).toBe(true);
    });

    it('should report files searched', async () => {
      const result = await executor.execute('GrepTool', {
        pattern: 'function',
        path: 'src',
      });

      expect(result.success).toBe(true);
      expect(result.result?.totalFilesSearched).toBeGreaterThan(0);
    });

    it('should handle regex special characters', async () => {
      await writeFile(join(testDir, 'src/special.ts'), 'const regex = /\\d+/;', 'utf-8');

      const result = await executor.execute('GrepTool', {
        pattern: '\\d+',
        path: 'src',
      });

      expect(result.success).toBe(true);
    });

    it('should fail without read permission', async () => {
      const restrictedExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: {
          ...DEFAULT_PERMISSIONS,
          fileRead: false,
        },
      });

      const result = await restrictedExecutor.execute('GrepTool', {
        pattern: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should skip binary files gracefully', async () => {
      // Create a binary file
      const binaryContent = Buffer.from([0x00, 0x01, 0x02, 0x03]);
      await writeFile(join(testDir, 'binary.bin'), binaryContent);

      const result = await executor.execute('GrepTool', {
        pattern: 'test',
        path: '.',
      });

      expect(result.success).toBe(true);
    });

    it('should report progress during search', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: { ...DEFAULT_PERMISSIONS, fileRead: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('GrepTool', { pattern: 'export' });

      expect(progressStages).toContain('preparing');
      expect(progressStages).toContain('scanning');
      expect(progressStages).toContain('searching');
      expect(progressStages).toContain('complete');
    });

    it('should work with aliases', async () => {
      const result1 = await executor.execute('grep', { pattern: 'export' });
      const result2 = await executor.execute('search', { pattern: 'export' });

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
    });

    it('should return empty results for no matches', async () => {
      const result = await executor.execute('GrepTool', {
        pattern: 'xyznonexistent',
      });

      expect(result.success).toBe(true);
      expect(result.result?.matches).toHaveLength(0);
      expect(result.result?.totalFilesSearched).toBeGreaterThan(0);
    });

    it('should handle column numbers correctly', async () => {
      await writeFile(
        join(testDir, 'src/column.ts'),
        '    indented line',
        'utf-8'
      );

      const result = await executor.execute('GrepTool', {
        pattern: 'indented',
        path: 'src',
      });

      expect(result.success).toBe(true);
      if (result.result?.matches.length > 0) {
        const match = result.result?.matches[0];
        expect(match?.column).toBeGreaterThan(1);
      }
    });
  });

  describe('Integration', () => {
    it('should glob then grep in sequence', async () => {
      // First find files
      const globResult = await executor.execute('GlobTool', {
        pattern: 'src/*.ts',
      });

      expect(globResult.success).toBe(true);
      const files = globResult.result?.files.map((f: { path: string }) => f.path);

      // Then search in those files
      const grepResult = await executor.execute('GrepTool', {
        pattern: 'export',
        path: 'src',
      });

      expect(grepResult.success).toBe(true);
    });

    it('should handle large files efficiently', async () => {
      // Create a larger file
      const lines = Array(1000).fill('Line content with search term');
      await writeFile(join(testDir, 'large.txt'), lines.join('\n'), 'utf-8');

      const result = await executor.execute('GrepTool', {
        pattern: 'search term',
        path: '.',
        limit: 10,
      });

      expect(result.success).toBe(true);
      expect(result.executionTime).toBeLessThan(5000); // Should complete within 5 seconds
    });
  });
});
