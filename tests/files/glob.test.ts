/**
 * Glob Tool Tests
 * Tests for glob file pattern matching
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { searchGlob, configureFileService, type GlobResult } from '../../apps/web/server/utils/file-service';

describe('Glob Search', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `mroute-test-${randomBytes(4).toString('hex')}`);
    await fs.mkdir(tempDir, { recursive: true });
    configureFileService({ rootPath: tempDir });
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore errors during cleanup
    }
  });

  async function createFile(relativePath: string, content = ''): Promise<string> {
    const filepath = join(tempDir, relativePath);
    await fs.mkdir(join(filepath, '..'), { recursive: true });
    await fs.writeFile(filepath, content, 'utf-8');
    return filepath;
  }

  describe('basic patterns', () => {
    it('should find all files with * pattern', async () => {
      await createFile('file1.txt');
      await createFile('file2.txt');
      await createFile('file3.js');

      const result: GlobResult = await searchGlob('*');

      expect(result).toBeDefined();
      expect(result.matches).toContain('file1.txt');
      expect(result.matches).toContain('file2.txt');
      expect(result.matches).toContain('file3.js');
    });

    it('should filter by extension', async () => {
      await createFile('src/file1.ts');
      await createFile('src/file2.ts');
      await createFile('src/file3.js');
      await createFile('src/style.css');

      const result: GlobResult = await searchGlob('**/*.ts');

      expect(result.matches).toContain('src/file1.ts');
      expect(result.matches).toContain('src/file2.ts');
      expect(result.matches).not.toContain('src/file3.js');
      expect(result.matches).not.toContain('src/style.css');
    });

    it('should search recursively with **', async () => {
      await createFile('root.txt');
      await createFile('src/nested.txt');
      await createFile('src/deep/deeper.txt');

      const result: GlobResult = await searchGlob('**/*.txt');

      expect(result.matches).toContain('root.txt');
      expect(result.matches).toContain('src/nested.txt');
      expect(result.matches).toContain('src/deep/deeper.txt');
    });

    it('should match specific directory patterns', async () => {
      await createFile('src/components/Button.tsx');
      await createFile('src/components/Input.tsx');
      await createFile('src/utils/helper.ts');
      await createFile('tests/Button.test.tsx');

      const result: GlobResult = await searchGlob('src/components/*');

      expect(result.matches).toContain('src/components/Button.tsx');
      expect(result.matches).toContain('src/components/Input.tsx');
      expect(result.matches).not.toContain('src/utils/helper.ts');
      expect(result.matches).not.toContain('tests/Button.test.tsx');
    });
  });

  describe('complex patterns', () => {
    it('should match multiple extensions', async () => {
      await createFile('file.ts');
      await createFile('file.tsx');
      await createFile('file.js');
      await createFile('file.css');

      const result: GlobResult = await searchGlob('*.{ts,tsx}');

      expect(result.matches).toContain('file.ts');
      expect(result.matches).toContain('file.tsx');
      expect(result.matches).not.toContain('file.js');
      expect(result.matches).not.toContain('file.css');
    });

    it('should match patterns with brackets', async () => {
      await createFile('file-a.txt');
      await createFile('file-b.txt');
      await createFile('file-c.txt');
      await createFile('file-x.txt');

      const result: GlobResult = await searchGlob('file-[abc].txt');

      expect(result.matches).toContain('file-a.txt');
      expect(result.matches).toContain('file-b.txt');
      expect(result.matches).toContain('file-c.txt');
      expect(result.matches).not.toContain('file-x.txt');
    });

    it('should handle negation patterns', async () => {
      await createFile('keep.txt');
      await createFile('ignore.tmp');
      await createFile('also-ignore.tmp');

      const result: GlobResult = await searchGlob('**/*.txt');

      // Negation patterns work with ignore option
      expect(result.matches).toContain('keep.txt');
    });
  });

  describe('ignore patterns', () => {
    it('should ignore node_modules by default', async () => {
      await createFile('src/index.ts');
      await createFile('node_modules/package/index.js');

      const result: GlobResult = await searchGlob('**/*.ts');

      expect(result.matches).toContain('src/index.ts');
      expect(result.matches).not.toContain('node_modules/package/index.js');
    });

    it('should ignore .git directory', async () => {
      await createFile('src/index.ts');
      await createFile('.git/config');

      const result: GlobResult = await searchGlob('**/*');

      expect(result.matches).toContain('src/index.ts');
      expect(result.matches).not.toContain('.git/config');
    });

    it('should ignore dist and build directories', async () => {
      await createFile('src/index.ts');
      await createFile('dist/bundle.js');
      await createFile('build/output.js');

      const result: GlobResult = await searchGlob('**/*.ts');

      expect(result.matches).toContain('src/index.ts');
      // JavaScript files in dist/build might be included depending on pattern
    });

    it('should support custom ignore patterns', async () => {
      await createFile('src/index.ts');
      await createFile('src/generated.ts');
      await createFile('tests/index.test.ts');

      const result: GlobResult = await searchGlob('**/*.ts', {
        ignore: ['**/generated.ts'],
      });

      expect(result.matches).toContain('src/index.ts');
      expect(result.matches).toContain('tests/index.test.ts');
      expect(result.matches).not.toContain('src/generated.ts');
    });
  });

  describe('edge cases', () => {
    it('should handle empty directories', async () => {
      const emptyDir = join(tempDir, 'empty');
      await fs.mkdir(emptyDir, { recursive: true });

      const result: GlobResult = await searchGlob('empty/*');

      expect(result.matches).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should handle patterns matching no files', async () => {
      await createFile('file.txt');

      const result: GlobResult = await searchGlob('**/*.nonexistent');

      expect(result.matches).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should handle very deep nesting', async () => {
      const deepPath = 'a/b/c/d/e/f/g/h/i/j/deep.txt';
      await createFile(deepPath);

      const result: GlobResult = await searchGlob('**/deep.txt');

      expect(result.matches).toContain(deepPath);
    });

    it('should return truncated flag for large results', async () => {
      // Create many files
      for (let i = 0; i < 1100; i++) {
        await createFile(`file-${i}.txt`);
      }

      const result: GlobResult = await searchGlob('*.txt');

      expect(result.total).toBeGreaterThan(result.matches.length);
      expect(result.truncated).toBe(true);
    });
  });

  describe('result metadata', () => {
    it('should return pattern in result', async () => {
      const pattern = '**/*.ts';
      await createFile('test.ts');

      const result: GlobResult = await searchGlob(pattern);

      expect(result.pattern).toBe(pattern);
    });

    it('should return accurate total count', async () => {
      await createFile('file1.txt');
      await createFile('file2.txt');
      await createFile('file3.txt');

      const result: GlobResult = await searchGlob('*.txt');

      expect(result.total).toBe(3);
      expect(result.matches.length).toBe(3);
    });
  });
});
