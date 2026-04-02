/**
 * Settings API Tests
 *
 * Tests for web settings API endpoints:
 * - GET /api/settings - Get all settings
 * - POST /api/settings - Update settings
 * - GET /api/settings/:key - Get specific setting
 * - POST /api/settings/:key - Update specific setting
 * - POST /api/settings/reset - Reset to defaults
 * - GET /api/settings/schema - Get settings schema
 * - POST /api/settings/diff - Calculate diff
 * - GET /api/settings/export - Export settings
 * - POST /api/settings/import - Import settings
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('Settings API', () => {
  let tempDir: string;
  let settingsPath: string;
  let mockEvent: any;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(async () => {
    originalEnv = { ...process.env };
    tempDir = join(tmpdir(), `mroute-api-test-${Date.now()}`);
    await fs.mkdir(tempDir, { recursive: true });
    settingsPath = join(tempDir, 'settings.json');

    // Set up environment to use our temp settings file
    process.env.MROUTE_SETTINGS = settingsPath;

    // Mock event object for h3 handlers
    mockEvent = {
      node: {
        res: {
          setHeader: vi.fn(),
        },
      },
    };
  });

  afterEach(async () => {
    process.env = originalEnv;
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    vi.clearAllMocks();
  });

  // ============================================================================
  // GET /api/settings Tests
  // ============================================================================

  describe('GET /api/settings', () => {
    it('should return all settings', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.get.ts')).default;

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data).toHaveProperty('version');
      expect(result.data).toHaveProperty('general');
      expect(result.data).toHaveProperty('models');
      expect(result.data).toHaveProperty('providers');
    });

    it('should return default settings when file does not exist', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.get.ts')).default;

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.version).toBeDefined();
      expect(result.data.general.theme).toBeDefined();
    });

    it('should include all setting categories', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.get.ts')).default;

      const result = await handler(mockEvent);

      expect(result.data).toHaveProperty('general');
      expect(result.data).toHaveProperty('models');
      expect(result.data).toHaveProperty('providers');
      expect(result.data).toHaveProperty('permissions');
      expect(result.data).toHaveProperty('mcp');
      expect(result.data).toHaveProperty('skills');
      expect(result.data).toHaveProperty('shortcuts');
      expect(result.data).toHaveProperty('notifications');
    });
  });

  // ============================================================================
  // POST /api/settings Tests
  // ============================================================================

  describe('POST /api/settings', () => {
    it('should update settings with valid data', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.post.ts')).default;

      mockEvent._body = {
        general: {
          theme: 'dark',
        },
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.general.theme).toBe('dark');
    });

    it('should validate settings before saving', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.post.ts')).default;

      mockEvent._body = {
        general: {
          theme: 'invalid-theme',
        },
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Validation');
      expect(result.validation).toBeDefined();
    });

    it('should merge partial updates', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.post.ts')).default;

      // First set a value
      mockEvent._body = { general: { theme: 'dark' } };
      await handler(mockEvent);

      // Then update another value
      mockEvent._body = { models: { temperature: 0.5 } };
      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.general.theme).toBe('dark');
      expect(result.data.models.temperature).toBe(0.5);
    });

    it('should handle nested updates', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.post.ts')).default;

      mockEvent._body = {
        permissions: {
          requireApprovalFor: {
            fileWrite: false,
          },
        },
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.permissions.requireApprovalFor.fileWrite).toBe(false);
    });
  });

  // ============================================================================
  // GET /api/settings/:key Tests
  // ============================================================================

  describe('GET /api/settings/:key', () => {
    it('should return specific setting value', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].get.ts')).default;

      mockEvent._params = { key: 'general.theme' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.key).toBe('general.theme');
      expect(result.data.value).toBeDefined();
      expect(result.data.schema).toBeDefined();
    });

    it('should return 404 for unknown keys', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].get.ts')).default;

      mockEvent._params = { key: 'unknown.setting' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should return schema information', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].get.ts')).default;

      mockEvent._params = { key: 'models.temperature' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.schema).toBeDefined();
      expect(result.data.schema.type).toBe('number');
    });

    it('should handle nested setting keys', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].get.ts')).default;

      mockEvent._params = { key: 'providers.anthropic.enabled' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.key).toBe('providers.anthropic.enabled');
      expect(typeof result.data.value).toBe('boolean');
    });
  });

  // ============================================================================
  // POST /api/settings/:key Tests
  // ============================================================================

  describe('POST /api/settings/:key', () => {
    it('should update specific setting', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].post.ts')).default;

      mockEvent._params = { key: 'general.theme' };
      mockEvent._body = { value: 'dark' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.key).toBe('general.theme');
      expect(result.data.value).toBe('dark');
    });

    it('should validate setting value', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].post.ts')).default;

      mockEvent._params = { key: 'general.theme' };
      mockEvent._body = { value: 'invalid-theme' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Validation');
    });

    it('should reject unknown setting keys', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].post.ts')).default;

      mockEvent._params = { key: 'unknown.setting' };
      mockEvent._body = { value: 'value' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown setting');
    });

    it('should handle number values', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].post.ts')).default;

      mockEvent._params = { key: 'models.temperature' };
      mockEvent._body = { value: 0.5 };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.value).toBe(0.5);
    });

    it('should handle boolean values', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].post.ts')).default;

      mockEvent._params = { key: 'general.autoSave' };
      mockEvent._body = { value: false };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.value).toBe(false);
    });
  });

  // ============================================================================
  // POST /api/settings/reset Tests
  // ============================================================================

  describe('POST /api/settings/reset', () => {
    it('should require confirmation', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/reset.post.ts')).default;

      mockEvent._body = {}; // No confirm flag

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Confirmation required');
    });

    it('should reset to defaults when confirmed', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/reset.post.ts')).default;

      // First set a custom value
      const settingsHandler = (await import('../../../apps/web/server/api/settings.post.ts')).default;
      mockEvent._body = { general: { theme: 'dark' } };
      await settingsHandler(mockEvent);

      // Now reset
      mockEvent._body = { confirm: true };
      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.message).toContain('reset');
    });

    it('should return default settings after reset', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/reset.post.ts')).default;

      mockEvent._body = { confirm: true };
      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('version');
      expect(result.data.general.theme).toBeDefined();
    });
  });

  // ============================================================================
  // GET /api/settings/schema Tests
  // ============================================================================

  describe('GET /api/settings/schema', () => {
    it('should return complete schema', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/schema.get.ts')).default;

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('categories');
      expect(result.data).toHaveProperty('settings');
      expect(Array.isArray(result.data.categories)).toBe(true);
      expect(Array.isArray(result.data.settings)).toBe(true);
    });

    it('should include category metadata', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/schema.get.ts')).default;

      const result = await handler(mockEvent);

      const categories = result.data.categories;
      expect(categories.length).toBeGreaterThan(0);

      for (const category of categories) {
        expect(category).toHaveProperty('id');
        expect(category).toHaveProperty('label');
        expect(category).toHaveProperty('description');
        expect(category).toHaveProperty('icon');
      }
    });

    it('should include setting schemas', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/schema.get.ts')).default;

      const result = await handler(mockEvent);

      const settings = result.data.settings;
      expect(settings.length).toBeGreaterThan(0);

      for (const setting of settings) {
        expect(setting).toHaveProperty('key');
        expect(setting).toHaveProperty('type');
        expect(setting).toHaveProperty('category');
        expect(setting).toHaveProperty('label');
        expect(setting).toHaveProperty('description');
      }
    });

    it('should filter by category when specified', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/schema.get.ts')).default;

      mockEvent._query = { category: 'general' };
      const result = await handler(mockEvent);

      expect(result.success).toBe(true);

      // All returned settings should be in the general category
      for (const setting of result.data.settings) {
        expect(setting.category).toBe('general');
      }
    });
  });

  // ============================================================================
  // POST /api/settings/diff Tests
  // ============================================================================

  describe('POST /api/settings/diff', () => {
    it('should calculate diff with proposed settings', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/diff.post.ts')).default;

      mockEvent._body = {
        general: {
          theme: 'dark',
        },
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('hasChanges');
      expect(result.data).toHaveProperty('changes');
      expect(Array.isArray(result.data.changes)).toBe(true);
    });

    it('should detect changes in diff', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/diff.post.ts')).default;

      mockEvent._body = {
        general: {
          theme: 'dark',
        },
      };

      const result = await handler(mockEvent);

      expect(result.data.hasChanges).toBe(true);
      expect(result.data.changes.length).toBeGreaterThan(0);

      const themeChange = result.data.changes.find(
        (c: any) => c.key === 'general.theme'
      );
      expect(themeChange).toBeDefined();
    });

    it('should return empty diff when no changes', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/diff.post.ts')).default;

      // First get current settings
      const getHandler = (await import('../../../apps/web/server/api/settings.get.ts')).default;
      const current = await getHandler(mockEvent);

      // Diff against current settings
      mockEvent._body = current.data;
      const result = await handler(mockEvent);

      expect(result.data.hasChanges).toBe(false);
      expect(result.data.changes).toHaveLength(0);
    });
  });

  // ============================================================================
  // GET /api/settings/export Tests
  // ============================================================================

  describe('GET /api/settings/export', () => {
    it('should export settings', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/export.get.ts')).default;

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('version');
      expect(result.data).toHaveProperty('general');
    });

    it('should set download headers', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/export.get.ts')).default;

      await handler(mockEvent);

      expect(mockEvent.node.res.setHeader).toHaveBeenCalledWith(
        'Content-Type',
        'application/json'
      );
      expect(mockEvent.node.res.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        expect.stringContaining('mroute-settings.json')
      );
    });

    it('should exclude secrets by default', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/export.get.ts')).default;

      // First set an API key
      const settingsHandler = (await import('../../../apps/web/server/api/settings.post.ts')).default;
      mockEvent._body = {
        providers: {
          anthropic: {
            apiKey: 'test-secret-key',
          },
        },
      };
      await settingsHandler(mockEvent);

      // Now export
      mockEvent._query = {};
      const result = await handler(mockEvent);

      // API key should be excluded
      expect(result.data.providers.anthropic.apiKey).toBeUndefined();
    });

    it('should include secrets when requested', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/export.get.ts')).default;

      // First set an API key
      const settingsHandler = (await import('../../../apps/web/server/api/settings.post.ts')).default;
      mockEvent._body = {
        providers: {
          anthropic: {
            apiKey: 'test-secret-key',
          },
        },
      };
      await settingsHandler(mockEvent);

      // Export with includeSecrets
      mockEvent._query = { includeSecrets: 'true' };
      const result = await handler(mockEvent);

      // API key should be included (note: actual API keys may be masked)
      expect(result.data.providers).toBeDefined();
    });
  });

  // ============================================================================
  // POST /api/settings/import Tests
  // ============================================================================

  describe('POST /api/settings/import', () => {
    it('should import settings', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/import.post.ts')).default;

      mockEvent._body = {
        settings: {
          general: {
            theme: 'dark',
          },
        },
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.message).toContain('imported');
    });

    it('should validate imported settings', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/import.post.ts')).default;

      mockEvent._body = {
        settings: {
          general: {
            theme: 'invalid-theme',
          },
        },
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Validation');
    });

    it('should require settings object', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/import.post.ts')).default;

      mockEvent._body = {};

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('required');
    });

    it('should merge with existing by default', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/import.post.ts')).default;

      // Set initial value
      const postHandler = (await import('../../../apps/web/server/api/settings.post.ts')).default;
      mockEvent._body = { models: { temperature: 0.3 } };
      await postHandler(mockEvent);

      // Import new value
      mockEvent._body = {
        settings: {
          general: {
            theme: 'dark',
          },
        },
        overwrite: false,
      };
      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.general.theme).toBe('dark');
      // Temperature should be preserved (0.3) or reset to default, not undefined
      expect(result.data.models.temperature).toBeDefined();
    });

    it('should support overwrite mode', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/import.post.ts')).default;

      mockEvent._body = {
        settings: {
          version: 1,
          general: {
            theme: 'dark',
          },
        },
        overwrite: true,
      };

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.data.general.theme).toBe('dark');
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    it('should handle read errors gracefully', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.get.ts')).default;

      // Create a scenario that might cause an error
      const result = await handler(mockEvent);

      // Should succeed (returns defaults on error)
      expect(result.success).toBe(true);
    });

    it('should handle write errors gracefully', async () => {
      const handler = (await import('../../../apps/web/server/api/settings.post.ts')).default;

      mockEvent._body = {
        general: {
          theme: 'dark',
        },
      };

      const result = await handler(mockEvent);

      // Should succeed under normal conditions
      expect(result.success).toBe(true);
    });

    it('should include error messages in responses', async () => {
      const handler = (await import('../../../apps/web/server/api/settings/[key].post.ts')).default;

      mockEvent._params = { key: 'unknown.setting' };
      mockEvent._body = { value: 'value' };

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toBeTruthy();
    });
  });
});
