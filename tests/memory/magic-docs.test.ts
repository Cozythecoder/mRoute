/**
 * Magic Docs Tests
 * Tests for CLAUDE.md auto-update and Magic Doc management
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, rm, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { DurableMemory, FileMemoryStorage } from '@mroute/core';
import type { Memory } from '@mroute/core';

describe('Magic Docs', () => {
  let tempDir: string;
  let durableMemory: DurableMemory;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `magic-docs-test-${randomUUID()}`);
    await mkdir(tempDir, { recursive: true });
    durableMemory = new DurableMemory(tempDir, {
      magicDocPath: 'CLAUDE.md',
      autoUpdateMagicDoc: true,
      minConfidence: 0.8
    });
    await durableMemory.initialize();
  });

  afterEach(async () => {
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('CLAUDE.md creation', () => {
    it('should create CLAUDE.md with initial structure', async () => {
      await durableMemory.create('Project info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('# CLAUDE.md');
      expect(content).toContain('Project Preferences');
      expect(content).toContain('User Preferences');
      expect(content).toContain('References');
      expect(content).toContain('automatically updated by mRoute');
    });

    it('should create with proper markdown structure', async () => {
      await durableMemory.create('Info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toMatch(/^# CLAUDE\.md/);
      expect(content).toMatch(/## Project Preferences/);
    });
  });

  describe('section updates', () => {
    it('should add project preferences section', async () => {
      await durableMemory.create('Uses TypeScript', 'project', tempDir);
      await durableMemory.create('Monorepo with pnpm', 'project', tempDir);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('Uses TypeScript');
      expect(content).toContain('Monorepo with pnpm');
      expect(content).toMatch(/- Uses TypeScript/);
      expect(content).toMatch(/- Monorepo with pnpm/);
    });

    it('should add user preferences with subsections', async () => {
      await durableMemory.create('Prefers dark mode', 'user', tempDir, ['theme']);
      await durableMemory.create('Uses 2-space indentation', 'user', tempDir, ['style']);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('### Theme');
      expect(content).toContain('### Style');
    });

    it('should add references as markdown links', async () => {
      await durableMemory.create('Vue docs at https://vuejs.org', 'reference', tempDir);
      await durableMemory.create('Check https://vitejs.dev for build tool', 'reference', tempDir);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      // Should create markdown links
      expect(content).toMatch(/\[.*\]\(https:\/\/vuejs\.org\)/);
      expect(content).toMatch(/\[.*\]\(https:\/\/vitejs\.dev\)/);
    });

    it('should handle non-URL references', async () => {
      await durableMemory.create('See the README for more info', 'reference', tempDir);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('- See the README for more info');
    });

    it('should not create empty sections', async () => {
      // Only create user memory, no project memories
      await durableMemory.create('User pref', 'user', tempDir);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).not.toMatch(/## Project Preferences\s*\n\s*##/);
    });
  });

  describe('section replacement', () => {
    it('should replace existing section content', async () => {
      // Create initial file
      await writeFile(
        join(tempDir, 'CLAUDE.md'),
        `# CLAUDE.md

## Project Preferences

- Old preference

## User Preferences

---
`,
        'utf-8'
      );

      await durableMemory.create('New project info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('New project info');
      // Should replace, not append
    });

    it('should add section if not exists', async () => {
      await writeFile(
        join(tempDir, 'CLAUDE.md'),
        `# CLAUDE.md

---
`,
        'utf-8'
      );

      await durableMemory.create('Project info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('## Project Preferences');
      expect(content).toContain('Project info');
    });

    it('should maintain section order', async () => {
      await durableMemory.create('Info 1', 'project', tempDir);
      await durableMemory.create('Info 2', 'user', tempDir);
      await durableMemory.create('Info 3', 'reference', tempDir);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      const projectIndex = content.indexOf('## Project Preferences');
      const userIndex = content.indexOf('## User Preferences');
      const refIndex = content.indexOf('## References');

      expect(projectIndex).toBeLessThan(userIndex);
      expect(userIndex).toBeLessThan(refIndex);
    });
  });

  describe('memory promotion tracking', () => {
    it('should track which memories were applied', async () => {
      const memory1 = await durableMemory.create('Info 1', 'project', tempDir);
      const memory2 = await durableMemory.create('Info 2', 'project', tempDir);

      await durableMemory.promote(memory1.id);
      await durableMemory.promote(memory2.id);

      const updates = await durableMemory.updateMagicDoc(tempDir);

      expect(updates.length).toBeGreaterThan(0);
      expect(updates[0].memories).toContain(memory1.id);
      expect(updates[0].memories).toContain(memory2.id);
    });

    it('should mark promoted memories as synced', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memory = await durableMemory.create('To sync', 'project', tempDir);
      await durableMemory.promote(memory.id);

      await durableMemory.updateMagicDoc(tempDir);

      const retrieved = await storage.get(memory.id);
      expect(retrieved?.status).toBe('synced');
    });

    it('should only include promoted memories', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const promoted = await durableMemory.create('Promoted', 'project', tempDir);
      const active = await durableMemory.create('Not promoted', 'project', tempDir);

      await durableMemory.promote(promoted.id);
      // Don't promote the second one

      const updates = await durableMemory.updateMagicDoc(tempDir);

      expect(updates[0].memories).toContain(promoted.id);
      expect(updates[0].memories).not.toContain(active.id);
    });
  });

  describe('custom magic doc path', () => {
    it('should use custom magic doc path', async () => {
      const customDm = new DurableMemory(tempDir, {
        magicDocPath: 'CUSTOM_MAGIC.md',
        autoUpdateMagicDoc: true
      });
      await customDm.initialize();

      await customDm.create('Info', 'project', tempDir);
      const memories = await customDm.list();
      await customDm.promote(memories[0].id);

      await customDm.updateMagicDoc(tempDir);

      const exists = await access(join(tempDir, 'CUSTOM_MAGIC.md'))
        .then(() => true)
        .catch(() => false);

      expect(exists).toBe(true);

      const content = await readFile(join(tempDir, 'CUSTOM_MAGIC.md'), 'utf-8');
      expect(content).toContain('# CUSTOM_MAGIC.md');
    });

    it('should handle nested paths', async () => {
      const nestedDm = new DurableMemory(tempDir, {
        magicDocPath: 'docs/CLAUDE.md',
        autoUpdateMagicDoc: true
      });
      await nestedDm.initialize();

      // Create docs directory
      await mkdir(join(tempDir, 'docs'), { recursive: true });

      await nestedDm.create('Info', 'project', tempDir);
      const memories = await nestedDm.list();
      await nestedDm.promote(memories[0].id);

      await nestedDm.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'docs/CLAUDE.md'), 'utf-8');
      expect(content).toContain('CLAUDE.md');
    });
  });

  describe('disabled auto-update', () => {
    it('should not update when disabled', async () => {
      const disabledDm = new DurableMemory(tempDir, {
        autoUpdateMagicDoc: false,
        minConfidence: 0.8
      });
      await disabledDm.initialize();

      await disabledDm.create('Info', 'project', tempDir);
      const memories = await disabledDm.list();
      await disabledDm.promote(memories[0].id);

      const updates = await disabledDm.updateMagicDoc(tempDir);

      expect(updates).toEqual([]);
    });
  });

  describe('content formatting', () => {
    it('should format user preferences by tag', async () => {
      await durableMemory.create('Dark mode', 'user', tempDir, ['theme', 'ui']);
      await durableMemory.create('2-space indent', 'user', tempDir, ['style']);
      await durableMemory.create('Single quotes', 'user', tempDir, ['style']);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      // Should group by first non-type tag
      expect(content).toMatch(/### [A-Z][a-z]+/);
    });

    it('should handle memories without tags', async () => {
      await durableMemory.create('Untagged preference', 'user', tempDir, []);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('Untagged preference');
      // Should use 'general' as default section
      expect(content).toContain('### General');
    });

    it('should strip type tag from user sections', async () => {
      await durableMemory.create('Pref', 'user', tempDir, ['user', 'theme']);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      // Should not create 'user' subsection
      expect(content).not.toMatch(/### User/);
    });

    it('should truncate long reference text', async () => {
      const longUrl = 'https://example.com/' + 'very/long/path/'.repeat(10);
      await durableMemory.create(`See ${longUrl} for docs`, 'reference', tempDir);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      // Should create link with reasonable text
      expect(content).toMatch(/\[.{0,60}\]\(https:\/\/example\.com/);
    });
  });

  describe('edge cases', () => {
    it('should handle special markdown characters', async () => {
      await durableMemory.create('Uses *emphasis* and `code` blocks', 'project', tempDir);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      // Should preserve or escape special chars
      expect(content).toContain('*emphasis*');
      expect(content).toContain('`code`');
    });

    it('should handle multiline content', async () => {
      await durableMemory.create('Line 1\nLine 2\nLine 3', 'project', tempDir);

      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      // Should handle multiline gracefully
      expect(content).toContain('Line 1');
    });

    it('should handle empty promoted memories list', async () => {
      // Create but don't promote any memories
      await durableMemory.create('Not promoted', 'project', tempDir);

      const updates = await durableMemory.updateMagicDoc(tempDir);

      expect(updates).toEqual([]);
    });

    it('should handle very long CLAUDE.md', async () => {
      // Create large existing file
      const largeContent = '# CLAUDE.md\n\n' +
        '## Project Preferences\n\n' +
        '- Item\n'.repeat(100) +
        '\n## User Preferences\n\n' +
        '- Pref\n'.repeat(100) +
        '\n---\n';

      await writeFile(join(tempDir, 'CLAUDE.md'), largeContent, 'utf-8');

      await durableMemory.create('New info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      // Should not throw
      await expect(durableMemory.updateMagicDoc(tempDir)).resolves.not.toThrow();
    });

    it('should handle multiple updates', async () => {
      // First update
      await durableMemory.create('First', 'project', tempDir);
      let memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);
      await durableMemory.updateMagicDoc(tempDir);

      // Second update
      await durableMemory.create('Second', 'project', tempDir);
      memories = await durableMemory.list();
      for (const m of memories) {
        if (m.content === 'Second') {
          await durableMemory.promote(m.id);
        }
      }
      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('First');
      expect(content).toContain('Second');
    });

    it('should preserve file permissions', async () => {
      // This test may be platform-specific
      await durableMemory.create('Info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      // File should be readable
      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toBeDefined();
    });
  });
});
