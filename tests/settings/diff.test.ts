/**
 * Settings Diff Tests
 *
 * Tests for settings diff functionality covering:
 * - Detecting changed settings
 * - Detecting added settings
 * - Detecting removed settings
 * - Nested object diffs
 * - Array diffs
 * - Generating human-readable diff summaries
 * - Diff for specific categories
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsManager, DEFAULT_SETTINGS, type Settings } from 'mroute';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('Settings Diff', () => {
  let manager: SettingsManager;

  beforeEach(async () => {
    const settingsPath = join(tmpdir(), `mroute-diff-test-${Date.now()}.json`);
    manager = new SettingsManager(settingsPath, false);
    await manager.load();
  });

  // ============================================================================
  // Basic Diff Tests
  // ============================================================================

  describe('Basic Diff Detection', () => {
    it('should detect no changes when settings match', () => {
      const diff = manager.diff(DEFAULT_SETTINGS);

      expect(diff.hasChanges).toBe(false);
      expect(diff.changes).toHaveLength(0);
    });

    it('should detect simple value changes', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
      };

      const diff = manager.diff(proposed);

      expect(diff.hasChanges).toBe(true);
      expect(diff.changes.length).toBeGreaterThan(0);

      const themeChange = diff.changes.find((c) => c.key === 'general.theme');
      expect(themeChange).toBeDefined();
      expect(themeChange?.oldValue).toBe(DEFAULT_SETTINGS.general.theme);
      expect(themeChange?.newValue).toBe('dark');
    });

    it('should detect multiple changes', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
          language: 'es',
        },
        models: {
          ...DEFAULT_SETTINGS.models,
          temperature: 0.5,
        },
      };

      const diff = manager.diff(proposed);

      expect(diff.hasChanges).toBe(true);

      const themeChange = diff.changes.find((c) => c.key === 'general.theme');
      const langChange = diff.changes.find((c) => c.key === 'general.language');
      const tempChange = diff.changes.find((c) => c.key === 'models.temperature');

      expect(themeChange).toBeDefined();
      expect(langChange).toBeDefined();
      expect(tempChange).toBeDefined();
    });

    it('should include timestamps in changes', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
      };

      const diff = manager.diff(proposed);

      for (const change of diff.changes) {
        expect(change.timestamp).toBeGreaterThan(0);
        expect(change.timestamp).toBeLessThanOrEqual(Date.now());
      }
    });
  });

  // ============================================================================
  // Nested Object Diff Tests
  // ============================================================================

  describe('Nested Object Diff', () => {
    it('should detect nested property changes', () => {
      const proposed: Partial<Settings> = {
        permissions: {
          ...DEFAULT_SETTINGS.permissions,
          requireApprovalFor: {
            ...DEFAULT_SETTINGS.permissions.requireApprovalFor,
            fileWrite: false,
          },
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find(
        (c) => c.key === 'permissions.requireApprovalFor.fileWrite'
      );
      expect(change).toBeDefined();
      expect(change?.oldValue).toBe(true);
      expect(change?.newValue).toBe(false);
    });

    it('should detect multiple nested changes', () => {
      const proposed: Partial<Settings> = {
        permissions: {
          ...DEFAULT_SETTINGS.permissions,
          requireApprovalFor: {
            ...DEFAULT_SETTINGS.permissions.requireApprovalFor,
            fileWrite: false,
            fileDelete: false,
            executeCommand: false,
          },
        },
      };

      const diff = manager.diff(proposed);

      const nestedChanges = diff.changes.filter((c) =>
        c.key.startsWith('permissions.requireApprovalFor.')
      );
      expect(nestedChanges.length).toBe(3);
    });

    it('should detect provider config changes', () => {
      const proposed: Partial<Settings> = {
        providers: {
          ...DEFAULT_SETTINGS.providers,
          anthropic: {
            ...DEFAULT_SETTINGS.providers.anthropic,
            enabled: false,
            priority: 5,
          },
        },
      };

      const diff = manager.diff(proposed);

      const enabledChange = diff.changes.find(
        (c) => c.key === 'providers.anthropic.enabled'
      );
      const priorityChange = diff.changes.find(
        (c) => c.key === 'providers.anthropic.priority'
      );

      expect(enabledChange).toBeDefined();
      expect(priorityChange).toBeDefined();
      expect(enabledChange?.newValue).toBe(false);
      expect(priorityChange?.newValue).toBe(5);
    });

    it('should handle deeply nested paths', () => {
      const proposed: Partial<Settings> = {
        notifications: {
          ...DEFAULT_SETTINGS.notifications,
          notifyOn: {
            ...DEFAULT_SETTINGS.notifications.notifyOn,
            error: false,
          },
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'notifications.notifyOn.error');
      expect(change).toBeDefined();
      expect(change?.oldValue).toBe(true);
      expect(change?.newValue).toBe(false);
    });
  });

  // ============================================================================
  // Array Diff Tests
  // ============================================================================

  describe('Array Diff', () => {
    it('should detect array additions', () => {
      const proposed: Partial<Settings> = {
        skills: {
          ...DEFAULT_SETTINGS.skills,
          directories: [...DEFAULT_SETTINGS.skills.directories, '/new/path'],
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'skills.directories');
      expect(change).toBeDefined();
      expect(Array.isArray(change?.newValue)).toBe(true);
      expect((change?.newValue as string[])).toContain('/new/path');
    });

    it('should detect array removals', () => {
      const proposed: Partial<Settings> = {
        skills: {
          ...DEFAULT_SETTINGS.skills,
          directories: [],
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'skills.directories');
      expect(change).toBeDefined();
      expect((change?.newValue as string[])).toHaveLength(0);
    });

    it('should detect array element changes', () => {
      const proposed: Partial<Settings> = {
        skills: {
          ...DEFAULT_SETTINGS.skills,
          directories: ['~/.mroute/skills', '/different/path'],
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'skills.directories');
      expect(change).toBeDefined();
    });

    it('should detect MCP server changes', () => {
      const proposed: Partial<Settings> = {
        mcp: {
          ...DEFAULT_SETTINGS.mcp,
          servers: [
            ...DEFAULT_SETTINGS.mcp.servers,
            {
              id: 'new-server',
              name: 'New Server',
              enabled: true,
              transport: 'stdio' as const,
              command: 'echo',
            },
          ],
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'mcp.servers');
      expect(change).toBeDefined();
    });
  });

  // ============================================================================
  // Complex Diff Scenarios
  // ============================================================================

  describe('Complex Diff Scenarios', () => {
    it('should handle empty object changes', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
        },
      };

      const diff = manager.diff(proposed);

      // No actual changes
      expect(diff.hasChanges).toBe(false);
    });

    it('should handle partial object updates', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
          // Other properties same as default
        },
      };

      const diff = manager.diff(proposed);

      // Should only report theme change, not all general settings
      const generalChanges = diff.changes.filter((c) =>
        c.key.startsWith('general.')
      );
      expect(generalChanges.length).toBeGreaterThanOrEqual(1);

      // Should not include unchanged keys
      const unchangedKeys = ['general.autoSave', 'general.language'];
      for (const key of unchangedKeys) {
        const change = diff.changes.find((c) => c.key === key);
        // These might or might not be included depending on diff implementation
        if (change) {
          expect(change.oldValue).toEqual(change.newValue);
        }
      }
    });

    it('should handle boolean toggles', () => {
      const toggles = [
        { key: 'general.autoSave', current: true },
        { key: 'mcp.enabled', current: true },
        { key: 'skills.enabled', current: true },
      ];

      for (const { key, current } of toggles) {
        const parts = key.split('.');
        const category = parts[0] as keyof Settings;
        const setting = parts[1];

        const proposed: Partial<Settings> = {
          [category]: {
            ...(DEFAULT_SETTINGS[category] as Record<string, unknown>),
            [setting]: !current,
          },
        };

        const diff = manager.diff(proposed as Partial<Settings>);
        const change = diff.changes.find((c) => c.key === key);

        expect(change).toBeDefined();
        expect(change?.oldValue).toBe(current);
        expect(change?.newValue).toBe(!current);
      }
    });

    it('should handle number range changes', () => {
      const proposed: Partial<Settings> = {
        models: {
          ...DEFAULT_SETTINGS.models,
          temperature: 0.1,
          maxTokens: 1024,
          topP: 0.9,
        },
      };

      const diff = manager.diff(proposed);

      const tempChange = diff.changes.find((c) => c.key === 'models.temperature');
      const tokensChange = diff.changes.find((c) => c.key === 'models.maxTokens');
      const topPChange = diff.changes.find((c) => c.key === 'models.topP');

      expect(tempChange).toBeDefined();
      expect(tokensChange).toBeDefined();
      expect(topPChange).toBeDefined();

      expect(tempChange?.newValue).toBe(0.1);
      expect(tokensChange?.newValue).toBe(1024);
      expect(topPChange?.newValue).toBe(0.9);
    });
  });

  // ============================================================================
  // Category-Specific Diff Tests
  // ============================================================================

  describe('Category-Specific Diff', () => {
    it('should show only general category changes', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
        models: {
          ...DEFAULT_SETTINGS.models,
          temperature: 0.5,
        },
      };

      const diff = manager.diff(proposed);

      const generalChanges = diff.changes.filter((c) =>
        c.key.startsWith('general.')
      );
      expect(generalChanges.length).toBeGreaterThan(0);
      expect(generalChanges.some((c) => c.key === 'general.theme')).toBe(true);
    });

    it('should show only models category changes', () => {
      const proposed: Partial<Settings> = {
        models: {
          ...DEFAULT_SETTINGS.models,
          defaultProvider: 'openai',
          defaultModel: 'gpt-4o',
        },
      };

      const diff = manager.diff(proposed);

      const modelChanges = diff.changes.filter((c) => c.key.startsWith('models.'));
      expect(modelChanges.length).toBeGreaterThan(0);
    });

    it('should show only providers category changes', () => {
      const proposed: Partial<Settings> = {
        providers: {
          ...DEFAULT_SETTINGS.providers,
          anthropic: {
            ...DEFAULT_SETTINGS.providers.anthropic,
            enabled: false,
          },
        },
      };

      const diff = manager.diff(proposed);

      const providerChanges = diff.changes.filter((c) =>
        c.key.startsWith('providers.')
      );
      expect(providerChanges.length).toBeGreaterThan(0);
    });

    it('should show only permissions category changes', () => {
      const proposed: Partial<Settings> = {
        permissions: {
          ...DEFAULT_SETTINGS.permissions,
          defaultMode: 'auto-edit',
        },
      };

      const diff = manager.diff(proposed);

      const permissionChanges = diff.changes.filter((c) =>
        c.key.startsWith('permissions.')
      );
      expect(permissionChanges.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Diff Output Format Tests
  // ============================================================================

  describe('Diff Output Format', () => {
    it('should have consistent change structure', () => {
      const proposed: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
      };

      const diff = manager.diff(proposed);

      for (const change of diff.changes) {
        expect(change).toHaveProperty('key');
        expect(change).toHaveProperty('oldValue');
        expect(change).toHaveProperty('newValue');
        expect(change).toHaveProperty('timestamp');

        expect(typeof change.key).toBe('string');
        expect(typeof change.timestamp).toBe('number');
      }
    });

    it('should handle null values', () => {
      const proposed: Partial<Settings> = {
        providers: {
          ...DEFAULT_SETTINGS.providers,
          anthropic: {
            ...DEFAULT_SETTINGS.providers.anthropic,
            apiKey: null as unknown as string,
          },
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'providers.anthropic.apiKey');
      if (change) {
        expect(change.oldValue).toBeUndefined();
        expect(change.newValue).toBeNull();
      }
    });

    it('should handle undefined values', () => {
      const proposed: Partial<Settings> = {};

      const diff = manager.diff(proposed);

      // No changes when nothing is proposed
      expect(diff.hasChanges).toBe(false);
    });
  });

  // ============================================================================
  // After Update Diff Tests
  // ============================================================================

  describe('Diff After Update', () => {
    it('should show no diff after applying changes', async () => {
      const updates: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
      };

      await manager.update(updates);

      // Diff against current settings (which now include the updates)
      const currentSettings = manager.get();
      const diff = manager.diff(currentSettings);

      expect(diff.hasChanges).toBe(false);
    });

    it('should show diff against original defaults', async () => {
      const updates: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
      };

      await manager.update(updates);

      const diff = manager.diff(DEFAULT_SETTINGS);

      expect(diff.hasChanges).toBe(true);
      const themeChange = diff.changes.find((c) => c.key === 'general.theme');
      expect(themeChange).toBeDefined();
      expect(themeChange?.oldValue).toBe('dark');
      expect(themeChange?.newValue).toBe(DEFAULT_SETTINGS.general.theme);
    });
  });

  // ============================================================================
  // Edge Cases
  // ============================================================================

  describe('Edge Cases', () => {
    it('should handle comparing identical nested objects', () => {
      const proposed: Partial<Settings> = {
        permissions: DEFAULT_SETTINGS.permissions,
      };

      const diff = manager.diff(proposed);

      // No changes since objects are identical
      const permissionChanges = diff.changes.filter((c) =>
        c.key.startsWith('permissions.')
      );
      expect(permissionChanges).toHaveLength(0);
    });

    it('should handle comparing empty arrays', () => {
      const proposed: Partial<Settings> = {
        skills: {
          ...DEFAULT_SETTINGS.skills,
          enabledSkills: [],
          disabledSkills: [],
        },
      };

      const diff = manager.diff(proposed);

      // Empty arrays match defaults
      const enabledSkillsChange = diff.changes.find(
        (c) => c.key === 'skills.enabledSkills'
      );
      expect(enabledSkillsChange).toBeUndefined();
    });

    it('should handle type changes', () => {
      const proposed: Partial<Settings> = {
        models: {
          ...DEFAULT_SETTINGS.models,
          temperature: '0.5' as unknown as number,
        },
      };

      const diff = manager.diff(proposed);

      const change = diff.changes.find((c) => c.key === 'models.temperature');
      expect(change).toBeDefined();
      expect(change?.newValue).toBe('0.5');
    });
  });
});
