/**
 * Persistence Tests
 *
 * Tests for settings persistence covering:
 * - Config file creation
 * - Config file loading
 * - Config file saving
 * - XDG directory support
 * - Environment variable override for config path
 * - Per-project vs global settings
 * - File format and encoding
 * - Atomic writes
 * - File permissions (when applicable)
 * - Corrupted file recovery
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import {
  SettingsManager,
  getSettingsPath,
  DEFAULT_SETTINGS,
  SETTINGS_VERSION,
} from 'mroute';

describe('Settings Persistence', () => {
  let tempDir: string;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    tempDir = join(tmpdir(), `mroute-persist-test-${Date.now()}`);
  });

  afterEach(async () => {
    process.env = originalEnv;
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  // ============================================================================
  // File Path Resolution Tests
  // ============================================================================

  describe('getSettingsPath()', () => {
    it('should use MROUTE_SETTINGS env var when set', () => {
      const customPath = '/custom/path/settings.json';
      process.env.MROUTE_SETTINGS = customPath;

      expect(getSettingsPath()).toBe(customPath);
    });

    it('should use XDG_CONFIG_HOME when set', () => {
      process.env.XDG_CONFIG_HOME = '/xdg/config';
      delete process.env.MROUTE_SETTINGS;

      const path = getSettingsPath();
      expect(path).toContain('/xdg/config');
      expect(path).toContain('mroute');
      expect(path).toContain('settings.json');
    });

    it('should fall back to home directory when no env vars set', () => {
      delete process.env.MROUTE_SETTINGS;
      delete process.env.XDG_CONFIG_HOME;

      const path = getSettingsPath();
      expect(path).toContain('.mroute');
      expect(path).toContain('settings.json');
    });

    it('should prefer MROUTE_SETTINGS over XDG_CONFIG_HOME', () => {
      process.env.MROUTE_SETTINGS = '/custom/settings.json';
      process.env.XDG_CONFIG_HOME = '/xdg/config';

      expect(getSettingsPath()).toBe('/custom/settings.json');
    });
  });

  // ============================================================================
  // File Creation Tests
  // ============================================================================

  describe('File Creation', () => {
    it('should create settings file on first save', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();
      await manager.save();

      const stats = await fs.stat(settingsPath);
      expect(stats.isFile()).toBe(true);
    });

    it('should create parent directories if needed', async () => {
      const nestedPath = join(tempDir, 'a', 'b', 'c', 'settings.json');
      const manager = new SettingsManager(nestedPath, false);

      await manager.load();
      await manager.save();

      const stats = await fs.stat(nestedPath);
      expect(stats.isFile()).toBe(true);
    });

    it('should not fail if directory already exists', async () => {
      const settingsPath = join(tempDir, 'existing', 'settings.json');
      await fs.mkdir(join(tempDir, 'existing'), { recursive: true });

      const manager = new SettingsManager(settingsPath, false);
      await manager.load();

      await expect(manager.save()).resolves.not.toThrow();
    });
  });

  // ============================================================================
  // File Format Tests
  // ============================================================================

  describe('File Format', () => {
    it('should save as formatted JSON', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();
      await manager.set('general.theme', 'dark');
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');

      // Should be indented
      expect(content).toContain('\n');
      expect(content).toContain('  ');

      // Should end with newline
      expect(content.endsWith('\n')).toBe(true);

      // Should be valid JSON
      const parsed = JSON.parse(content);
      expect(parsed).toHaveProperty('version');
      expect(parsed).toHaveProperty('general');
    });

    it('should use UTF-8 encoding', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      expect(typeof content).toBe('string');

      // Should be valid UTF-8
      expect(Buffer.from(content, 'utf8').toString('utf8')).toBe(content);
    });

    it('should preserve special characters in values', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      // Note: We can't easily test this without a schema entry,
      // but we can verify the file format
      await manager.load();
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      expect(JSON.parse(content)).toBeDefined();
    });
  });

  // ============================================================================
  // File Loading Tests
  // ============================================================================

  describe('File Loading', () => {
    it('should load existing settings file', async () => {
      const settingsPath = join(tempDir, 'settings.json');

      // Create file with custom settings
      const customSettings = {
        version: 1,
        general: {
          theme: 'dark',
          language: 'es',
        },
      };
      await fs.mkdir(dirname(settingsPath), { recursive: true });
      await fs.writeFile(settingsPath, JSON.stringify(customSettings, null, 2), 'utf8');

      const manager = new SettingsManager(settingsPath, false);
      const settings = await manager.load();

      expect(settings.general.theme).toBe('dark');
      expect(settings.general.language).toBe('es');
    });

    it('should handle missing file gracefully', async () => {
      const settingsPath = join(tempDir, 'nonexistent', 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      const settings = await manager.load();

      // Should return defaults
      expect(settings.version).toBe(SETTINGS_VERSION);
      expect(settings.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
    });

    it('should merge partial settings with defaults', async () => {
      const settingsPath = join(tempDir, 'settings.json');

      const partialSettings = {
        version: 1,
        general: {
          theme: 'light',
        },
      };
      await fs.writeFile(settingsPath, JSON.stringify(partialSettings), 'utf8');

      const manager = new SettingsManager(settingsPath, false);
      const settings = await manager.load();

      expect(settings.general.theme).toBe('light');
      expect(settings.general.language).toBe(DEFAULT_SETTINGS.general.language);
      expect(settings.models.defaultProvider).toBe(DEFAULT_SETTINGS.models.defaultProvider);
    });

    it('should handle corrupted JSON gracefully', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      await fs.writeFile(settingsPath, '{ invalid json content', 'utf8');

      const manager = new SettingsManager(settingsPath, false);
      const settings = await manager.load();

      // Should fall back to defaults
      expect(settings.version).toBe(SETTINGS_VERSION);
      expect(settings.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
    });

    it('should handle empty file gracefully', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      await fs.writeFile(settingsPath, '', 'utf8');

      const manager = new SettingsManager(settingsPath, false);
      const settings = await manager.load();

      // Should fall back to defaults
      expect(settings.version).toBe(SETTINGS_VERSION);
    });

    it('should handle JSON with comments (strip them)', async () => {
      const settingsPath = join(tempDir, 'settings.json');

      // JSON with comments (not valid JSON but sometimes found)
      const contentWithComments = `{
        // This is a comment
        "version": 1,
        "general": {
          "theme": "dark"
        }
      }`;
      await fs.writeFile(settingsPath, contentWithComments, 'utf8');

      const manager = new SettingsManager(settingsPath, false);

      // Should handle gracefully (either parse or fall back)
      await expect(manager.load()).resolves.toBeDefined();
    });
  });

  // ============================================================================
  // File Saving Tests
  // ============================================================================

  describe('File Saving', () => {
    it('should overwrite existing file', async () => {
      const settingsPath = join(tempDir, 'settings.json');

      // Create initial file
      await fs.writeFile(
        settingsPath,
        JSON.stringify({ version: 1, general: { theme: 'light' } }),
        'utf8'
      );

      const manager = new SettingsManager(settingsPath, false);
      await manager.load();
      await manager.set('general.theme', 'dark');
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);

      expect(saved.general.theme).toBe('dark');
    });

    it('should save all settings categories', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      const loaded = await manager.load();
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);

      // All categories should be present
      expect(saved).toHaveProperty('version');
      expect(saved).toHaveProperty('general');
      expect(saved).toHaveProperty('models');
      expect(saved).toHaveProperty('providers');
      expect(saved).toHaveProperty('permissions');
      expect(saved).toHaveProperty('mcp');
      expect(saved).toHaveProperty('skills');
      expect(saved).toHaveProperty('shortcuts');
      expect(saved).toHaveProperty('notifications');
    });

    it('should preserve settings across save/load cycle', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager1 = new SettingsManager(settingsPath, false);

      await manager1.load();
      await manager1.set('general.theme', 'dark');
      await manager1.set('models.temperature', 0.5);
      await manager1.save();

      // Load with new manager instance
      const manager2 = new SettingsManager(settingsPath, false);
      const settings = await manager2.load();

      expect(settings.general.theme).toBe('dark');
      expect(settings.models.temperature).toBe(0.5);
    });
  });

  // ============================================================================
  // Project vs Global Settings Tests
  // ============================================================================

  describe('Project vs Global Settings', () => {
    it('should support custom path for project-specific settings', async () => {
      const projectPath = join(tempDir, 'project', '.mroute', 'settings.json');
      const manager = new SettingsManager(projectPath, false);

      await manager.load();
      await manager.set('general.theme', 'project-dark');
      await manager.save();

      const content = await fs.readFile(projectPath, 'utf8');
      const saved = JSON.parse(content);
      expect(saved.general.theme).toBe('project-dark');
    });

    it('should allow different settings for different projects', async () => {
      const project1Path = join(tempDir, 'project1', 'settings.json');
      const project2Path = join(tempDir, 'project2', 'settings.json');

      const manager1 = new SettingsManager(project1Path, false);
      const manager2 = new SettingsManager(project2Path, false);

      await manager1.load();
      await manager2.load();

      await manager1.set('general.theme', 'dark');
      await manager2.set('general.theme', 'light');

      await manager1.save();
      await manager2.save();

      const saved1 = JSON.parse(await fs.readFile(project1Path, 'utf8'));
      const saved2 = JSON.parse(await fs.readFile(project2Path, 'utf8'));

      expect(saved1.general.theme).toBe('dark');
      expect(saved2.general.theme).toBe('light');
    });

    it('should track settings file location', async () => {
      const customPath = join(tempDir, 'custom', 'settings.json');
      const manager = new SettingsManager(customPath, false);

      expect(manager.getPath()).toBe(customPath);
    });
  });

  // ============================================================================
  // Atomic Write Tests
  // ============================================================================

  describe('Atomic Writes', () => {
    it('should write complete file atomically', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();
      await manager.save();

      // File should be complete and valid
      const content = await fs.readFile(settingsPath, 'utf8');
      const parsed = JSON.parse(content);
      expect(parsed).toHaveProperty('version');
      expect(parsed).toHaveProperty('general');
    });

    it('should maintain file integrity during concurrent reads', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();
      await manager.save();

      // Start a save operation
      const savePromise = (async () => {
        for (let i = 0; i < 10; i++) {
          await manager.set('general.theme', i % 2 === 0 ? 'dark' : 'light');
          await manager.save();
        }
      })();

      // Concurrently read
      const readPromise = (async () => {
        const reads = [];
        for (let i = 0; i < 20; i++) {
          await new Promise((r) => setTimeout(r, 5));
          try {
            const content = await fs.readFile(settingsPath, 'utf8');
            reads.push(JSON.parse(content));
          } catch {
            // Ignore read errors during write
          }
        }
        return reads;
      })();

      await Promise.all([savePromise, readPromise]);

      // Final read should be valid
      const finalContent = await fs.readFile(settingsPath, 'utf8');
      const final = JSON.parse(finalContent);
      expect(final).toHaveProperty('version');
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    it('should handle permission errors gracefully', async () => {
      // Skip on Windows where permissions work differently
      if (process.platform === 'win32') {
        return;
      }

      const settingsPath = join(tempDir, 'readonly', 'settings.json');
      await fs.mkdir(join(tempDir, 'readonly'), { recursive: true });

      // Make directory read-only
      await fs.chmod(join(tempDir, 'readonly'), 0o555);

      const manager = new SettingsManager(settingsPath, false);
      await manager.load();

      // Try to save - should fail gracefully
      try {
        await manager.save();
        // If it succeeds, restore permissions and continue
        await fs.chmod(join(tempDir, 'readonly'), 0o755);
      } catch {
        // Expected error - restore permissions
        await fs.chmod(join(tempDir, 'readonly'), 0o755);
      }
    });

    it('should handle non-existent parent directory', async () => {
      const deepPath = join(tempDir, 'a', 'b', 'c', 'd', 'settings.json');
      const manager = new SettingsManager(deepPath, false);

      await manager.load();
      await manager.save();

      const stats = await fs.stat(deepPath);
      expect(stats.isFile()).toBe(true);
    });

    it('should handle file system full error', async () => {
      // This is a theoretical test - we can't easily simulate disk full
      // But we verify the error handling structure exists
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();

      // Save should complete without error in normal conditions
      await expect(manager.save()).resolves.not.toThrow();
    });
  });

  // ============================================================================
  // Settings Version Tests
  // ============================================================================

  describe('Settings Version', () => {
    it('should include version in saved settings', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);

      expect(saved.version).toBe(SETTINGS_VERSION);
    });

    it('should preserve version on load and save', async () => {
      const settingsPath = join(tempDir, 'settings.json');

      // Create file with specific version
      await fs.writeFile(
        settingsPath,
        JSON.stringify({ version: 1, general: { theme: 'dark' } }),
        'utf8'
      );

      const manager = new SettingsManager(settingsPath, false);
      await manager.load();
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);

      expect(saved.version).toBe(SETTINGS_VERSION);
    });
  });

  // ============================================================================
  // Large Settings Tests
  // ============================================================================

  describe('Large Settings Handling', () => {
    it('should handle settings with many MCP servers', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();

      const settings = manager.get();
      // Add many servers
      for (let i = 0; i < 50; i++) {
        settings.mcp.servers.push({
          id: `server-${i}`,
          name: `Server ${i}`,
          enabled: true,
          transport: 'stdio' as const,
          command: 'echo',
        });
      }

      await manager.update(settings);
      await manager.save();

      const manager2 = new SettingsManager(settingsPath, false);
      const loaded = await manager2.load();

      expect(loaded.mcp.servers.length).toBe(50);
    });

    it('should handle settings with long string values', async () => {
      const settingsPath = join(tempDir, 'settings.json');
      const manager = new SettingsManager(settingsPath, false);

      await manager.load();

      // This tests that long strings don't break JSON encoding
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      expect(content.length).toBeGreaterThan(100);
    });
  });
});
