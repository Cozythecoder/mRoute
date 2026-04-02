/**
 * SettingsManager Tests
 *
 * Tests for the SettingsManager class covering:
 * - Settings loading from file
 * - Settings saving to file
 * - Settings updates and validation
 * - Deep merge functionality
 * - Nested value access (get/set)
 * - Subscriber notifications
 * - Auto-save behavior
 * - Diff calculation
 * - Reset to defaults
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  SettingsManager,
  getNestedValue,
  setNestedValue,
  validateSetting,
  validateSettings,
  DEFAULT_SETTINGS,
  SETTINGS_VERSION,
  type Settings,
} from 'mroute';

describe('SettingsManager', () => {
  let tempDir: string;
  let settingsPath: string;
  let manager: SettingsManager;

  beforeEach(async () => {
    // Create a temporary directory for each test
    tempDir = join(tmpdir(), `mroute-settings-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    await fs.mkdir(tempDir, { recursive: true });
    settingsPath = join(tempDir, 'settings.json');
    manager = new SettingsManager(settingsPath, false);
  });

  afterEach(async () => {
    // Clean up temp directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  // ============================================================================
  // Loading Tests
  // ============================================================================

  describe('load()', () => {
    it('should load settings from existing file', async () => {
      // Create a settings file with custom values
      const customSettings: Partial<Settings> = {
        version: 1,
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
          language: 'es',
        },
      };
      await fs.mkdir(tempDir, { recursive: true });
      await fs.writeFile(settingsPath, JSON.stringify(customSettings, null, 2), 'utf8');

      const settings = await manager.load();

      expect(settings.general.theme).toBe('dark');
      expect(settings.general.language).toBe('es');
      // Should merge with defaults
      expect(settings.general.autoSave).toBe(DEFAULT_SETTINGS.general.autoSave);
    });

    it('should return defaults when file does not exist', async () => {
      const settings = await manager.load();

      expect(settings.version).toBe(SETTINGS_VERSION);
      expect(settings.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
      expect(settings.models.defaultProvider).toBe(DEFAULT_SETTINGS.models.defaultProvider);
    });

    it('should merge partial settings with defaults', async () => {
      // Create partial settings
      const partialSettings = {
        version: 1,
        general: {
          theme: 'light',
        },
      };
      await fs.writeFile(settingsPath, JSON.stringify(partialSettings), 'utf8');

      const settings = await manager.load();

      // Custom value preserved
      expect(settings.general.theme).toBe('light');
      // Default values filled in
      expect(settings.general.language).toBe(DEFAULT_SETTINGS.general.language);
      expect(settings.general.autoSave).toBe(DEFAULT_SETTINGS.general.autoSave);
    });

    it('should handle corrupted JSON gracefully', async () => {
      // Write invalid JSON
      await fs.writeFile(settingsPath, '{ invalid json }', 'utf8');

      // Should fall back to defaults
      const settings = await manager.load();
      expect(settings.version).toBe(SETTINGS_VERSION);
    });

    it('should ensure version is always set correctly', async () => {
      const settings = await manager.load();
      expect(settings.version).toBe(SETTINGS_VERSION);
    });
  });

  // ============================================================================
  // Saving Tests
  // ============================================================================

  describe('save()', () => {
    it('should save settings to file', async () => {
      await manager.load();
      await manager.set('general.theme', 'dark');
      await manager.save();

      // Read back from file
      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);

      expect(saved.general.theme).toBe('dark');
      expect(saved.version).toBe(SETTINGS_VERSION);
    });

    it('should create directories if they do not exist', async () => {
      const nestedPath = join(tempDir, 'nested', 'deep', 'settings.json');
      const nestedManager = new SettingsManager(nestedPath, false);

      await nestedManager.load();
      await nestedManager.save();

      // Verify file exists
      const stats = await fs.stat(nestedPath);
      expect(stats.isFile()).toBe(true);
    });

    it('should save with proper formatting', async () => {
      await manager.load();
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      // Should be indented JSON
      expect(content).toContain('\n');
      expect(content).toContain('  ');
      // Should end with newline
      expect(content.endsWith('\n')).toBe(true);
    });

    it('should overwrite existing file', async () => {
      // First save
      await manager.load();
      await manager.set('general.theme', 'dark');
      await manager.save();

      // Modify and save again
      await manager.set('general.theme', 'light');
      await manager.save();

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);
      expect(saved.general.theme).toBe('light');
    });
  });

  // ============================================================================
  // Get/Set Tests
  // ============================================================================

  describe('get() and getByKey()', () => {
    beforeEach(async () => {
      await manager.load();
    });

    it('should return complete settings with get()', () => {
      const settings = manager.get();
      expect(settings).toHaveProperty('version');
      expect(settings).toHaveProperty('general');
      expect(settings).toHaveProperty('models');
      expect(settings).toHaveProperty('providers');
    });

    it('should return deep copy with get()', async () => {
      const settings = manager.get();
      settings.general.theme = 'modified';

      const fresh = manager.get();
      expect(fresh.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
    });

    it('should get nested values by path', () => {
      expect(manager.getByKey('general.theme')).toBe(DEFAULT_SETTINGS.general.theme);
      expect(manager.getByKey('models.defaultProvider')).toBe(DEFAULT_SETTINGS.models.defaultProvider);
      expect(manager.getByKey('providers.anthropic.enabled')).toBe(true);
    });

    it('should return undefined for unknown keys', () => {
      expect(manager.getByKey('unknown.key')).toBeUndefined();
      expect(manager.getByKey('general.nonexistent')).toBeUndefined();
    });

    it('should handle deeply nested keys', () => {
      expect(manager.getByKey('permissions.requireApprovalFor.fileWrite')).toBe(true);
      expect(manager.getByKey('notifications.notifyOn.error')).toBe(true);
    });
  });

  describe('set()', () => {
    beforeEach(async () => {
      await manager.load();
    });

    it('should set simple values', async () => {
      const result = await manager.set('general.theme', 'dark');
      expect(result.valid).toBe(true);
      expect(manager.getByKey('general.theme')).toBe('dark');
    });

    it('should set nested values', async () => {
      await manager.set('models.temperature', 0.5);
      expect(manager.getByKey('models.temperature')).toBe(0.5);
    });

    it('should validate values against schema', async () => {
      // Invalid theme value
      const result = await manager.set('general.theme', 'invalid-theme');
      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].message).toContain('Theme');
    });

    it('should validate number constraints', async () => {
      // Temperature out of range
      const result = await manager.set('models.temperature', 5);
      expect(result.valid).toBe(false);
      expect(result.errors[0].message).toContain('at most 2');
    });

    it('should not validate unknown keys without force', async () => {
      const result = await manager.set('unknown.key', 'value');
      expect(result.valid).toBe(false);
      expect(result.errors[0].message).toContain('Unknown setting');
    });

    it('should return validation result with errors array', async () => {
      const result = await manager.set('general.theme', 'invalid');
      expect(result).toHaveProperty('valid');
      expect(result).toHaveProperty('errors');
      expect(Array.isArray(result.errors)).toBe(true);
    });
  });

  // ============================================================================
  // Update Tests
  // ============================================================================

  describe('update()', () => {
    beforeEach(async () => {
      await manager.load();
    });

    it('should update multiple settings at once', async () => {
      const updates = {
        general: {
          theme: 'dark' as const,
          language: 'fr',
        },
        models: {
          temperature: 0.8,
        },
      };

      const result = await manager.update(updates);
      expect(result.valid).toBe(true);

      expect(manager.getByKey('general.theme')).toBe('dark');
      expect(manager.getByKey('general.language')).toBe('fr');
      expect(manager.getByKey('models.temperature')).toBe(0.8);
    });

    it('should validate all updates', async () => {
      const updates = {
        general: {
          theme: 'invalid-theme' as any,
        },
        models: {
          temperature: 5, // out of range
        },
      };

      const result = await manager.update(updates);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should track changes in result', async () => {
      const updates = {
        general: {
          theme: 'dark' as const,
        },
      };

      await manager.update(updates);

      // Check that changes were tracked
      const settings = manager.get();
      expect(settings.general.theme).toBe('dark');
    });
  });

  // ============================================================================
  // Nested Value Helpers Tests
  // ============================================================================

  describe('getNestedValue()', () => {
    const testObj = {
      level1: {
        level2: {
          level3: 'deep value',
        },
        array: [1, 2, 3],
      },
      simple: 'simple value',
    };

    it('should get nested values', () => {
      expect(getNestedValue(testObj, 'level1.level2.level3')).toBe('deep value');
      expect(getNestedValue(testObj, 'simple')).toBe('simple value');
      expect(getNestedValue(testObj, 'level1.level2')).toEqual({ level3: 'deep value' });
    });

    it('should return undefined for non-existent paths', () => {
      expect(getNestedValue(testObj, 'nonexistent')).toBeUndefined();
      expect(getNestedValue(testObj, 'level1.nonexistent')).toBeUndefined();
      expect(getNestedValue(testObj, 'level1.level2.nonexistent')).toBeUndefined();
    });

    it('should handle array access', () => {
      expect(getNestedValue(testObj, 'level1.array')).toEqual([1, 2, 3]);
    });

    it('should return undefined for null/undefined in path', () => {
      expect(getNestedValue({ a: null }, 'a.b')).toBeUndefined();
    });
  });

  describe('setNestedValue()', () => {
    const testObj = {
      level1: {
        level2: {
          existing: 'value',
        },
      },
      simple: 'simple value',
    };

    it('should set nested values', () => {
      const result = setNestedValue(testObj, 'level1.level2.new', 'new value');
      expect(result.level1.level2).toHaveProperty('new', 'new value');
      expect(result.level1.level2).toHaveProperty('existing', 'value');
    });

    it('should create intermediate objects', () => {
      const result = setNestedValue(testObj, 'level1.newLevel.newProp', 'deep value');
      expect(result.level1.newLevel.newProp).toBe('deep value');
    });

    it('should not mutate original object', () => {
      const result = setNestedValue(testObj, 'level1.new', 'value');
      expect(testObj.level1).not.toHaveProperty('new');
      expect(result.level1).toHaveProperty('new');
    });

    it('should overwrite existing values', () => {
      const result = setNestedValue(testObj, 'simple', 'updated');
      expect(result.simple).toBe('updated');
    });
  });

  // ============================================================================
  // Validation Tests
  // ============================================================================

  describe('validateSetting()', () => {
    it('should validate string type', () => {
      const schema = {
        key: 'test.string',
        type: 'string' as const,
        category: 'general' as const,
        label: 'Test String',
        description: 'A test string',
        validation: { minLength: 3, maxLength: 10 },
      };

      expect(validateSetting('test.string', 'valid', schema)).toBeNull();
      expect(validateSetting('test.string', 'ab', schema)?.message).toContain('at least 3');
      expect(validateSetting('test.string', 'a'.repeat(11), schema)?.message).toContain('at most 10');
    });

    it('should validate number type', () => {
      const schema = {
        key: 'test.number',
        type: 'number' as const,
        category: 'general' as const,
        label: 'Test Number',
        description: 'A test number',
        min: 0,
        max: 100,
      };

      expect(validateSetting('test.number', 50, schema)).toBeNull();
      expect(validateSetting('test.number', -1, schema)?.message).toContain('at least 0');
      expect(validateSetting('test.number', 101, schema)?.message).toContain('at most 100');
    });

    it('should validate boolean type', () => {
      const schema = {
        key: 'test.boolean',
        type: 'boolean' as const,
        category: 'general' as const,
        label: 'Test Boolean',
        description: 'A test boolean',
      };

      expect(validateSetting('test.boolean', true, schema)).toBeNull();
      expect(validateSetting('test.boolean', false, schema)).toBeNull();
      expect(validateSetting('test.boolean', 'true', schema)?.message).toContain('boolean');
    });

    it('should validate select type', () => {
      const schema = {
        key: 'test.select',
        type: 'select' as const,
        category: 'general' as const,
        label: 'Test Select',
        description: 'A test select',
        options: [
          { value: 'option1', label: 'Option 1' },
          { value: 'option2', label: 'Option 2' },
        ],
      };

      expect(validateSetting('test.select', 'option1', schema)).toBeNull();
      expect(validateSetting('test.select', 'option2', schema)).toBeNull();
      expect(validateSetting('test.select', 'invalid', schema)?.message).toContain('one of');
    });

    it('should validate required fields', () => {
      const schema = {
        key: 'test.required',
        type: 'string' as const,
        category: 'general' as const,
        label: 'Required Field',
        description: 'A required field',
        required: true,
      };

      expect(validateSetting('test.required', '', schema)?.message).toContain('required');
      expect(validateSetting('test.required', null, schema)?.message).toContain('required');
      expect(validateSetting('test.required', undefined, schema)?.message).toContain('required');
    });

    it('should validate array type', () => {
      const schema = {
        key: 'test.array',
        type: 'array' as const,
        category: 'general' as const,
        label: 'Test Array',
        description: 'A test array',
      };

      expect(validateSetting('test.array', [1, 2, 3], schema)).toBeNull();
      expect(validateSetting('test.array', [], schema)).toBeNull();
      expect(validateSetting('test.array', 'not an array', schema)?.message).toContain('array');
    });

    it('should validate object type', () => {
      const schema = {
        key: 'test.object',
        type: 'object' as const,
        category: 'general' as const,
        label: 'Test Object',
        description: 'A test object',
      };

      expect(validateSetting('test.object', { a: 1 }, schema)).toBeNull();
      expect(validateSetting('test.object', {}, schema)).toBeNull();
      expect(validateSetting('test.object', [1, 2], schema)?.message).toContain('object');
      expect(validateSetting('test.object', 'string', schema)?.message).toContain('object');
    });

    it('should validate password type as string', () => {
      const schema = {
        key: 'test.password',
        type: 'password' as const,
        category: 'providers' as const,
        label: 'API Key',
        description: 'An API key',
      };

      expect(validateSetting('test.password', 'secret-key-123', schema)).toBeNull();
      expect(validateSetting('test.password', 123, schema)?.message).toContain('string');
    });
  });

  describe('validateSettings()', () => {
    it('should validate all settings against schema', () => {
      const validSettings: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'dark',
        },
      };

      const result = validateSettings(validSettings);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should collect all validation errors', () => {
      const invalidSettings: Partial<Settings> = {
        general: {
          ...DEFAULT_SETTINGS.general,
          theme: 'invalid' as any,
          language: 'invalid' as any,
        },
        models: {
          ...DEFAULT_SETTINGS.models,
          temperature: 5, // out of range
        },
      };

      const result = validateSettings(invalidSettings);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Subscriber Tests
  // ============================================================================

  describe('subscribe()', () => {
    beforeEach(async () => {
      await manager.load();
    });

    it('should notify subscribers on set', async () => {
      const subscriber = vi.fn();
      manager.subscribe(subscriber);

      await manager.set('general.theme', 'dark');

      expect(subscriber).toHaveBeenCalled();
      const [settings, changes] = subscriber.mock.calls[0];
      expect(settings.general.theme).toBe('dark');
      expect(changes).toHaveLength(1);
      expect(changes[0].key).toBe('general.theme');
      expect(changes[0].oldValue).toBe(DEFAULT_SETTINGS.general.theme);
      expect(changes[0].newValue).toBe('dark');
    });

    it('should notify subscribers on update', async () => {
      const subscriber = vi.fn();
      manager.subscribe(subscriber);

      await manager.update({
        general: { theme: 'dark' as const },
        models: { temperature: 0.5 },
      });

      expect(subscriber).toHaveBeenCalled();
    });

    it('should allow unsubscribing', async () => {
      const subscriber = vi.fn();
      const unsubscribe = manager.subscribe(subscriber);

      unsubscribe();
      await manager.set('general.theme', 'dark');

      expect(subscriber).not.toHaveBeenCalled();
    });

    it('should support multiple subscribers', async () => {
      const subscriber1 = vi.fn();
      const subscriber2 = vi.fn();

      manager.subscribe(subscriber1);
      manager.subscribe(subscriber2);

      await manager.set('general.theme', 'dark');

      expect(subscriber1).toHaveBeenCalled();
      expect(subscriber2).toHaveBeenCalled();
    });

    it('should include timestamp in changes', async () => {
      const subscriber = vi.fn();
      manager.subscribe(subscriber);

      await manager.set('general.theme', 'dark');

      const [, changes] = subscriber.mock.calls[0];
      expect(changes[0].timestamp).toBeGreaterThan(0);
      expect(changes[0].timestamp).toBeLessThanOrEqual(Date.now());
    });
  });

  // ============================================================================
  // Auto-save Tests
  // ============================================================================

  describe('auto-save', () => {
    it('should auto-save on set when enabled', async () => {
      const autoManager = new SettingsManager(settingsPath, true);
      await autoManager.load();

      await autoManager.set('general.theme', 'dark');

      // Wait for debounced save
      await new Promise((resolve) => setTimeout(resolve, 1100));

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);
      expect(saved.general.theme).toBe('dark');
    });

    it('should auto-save on update when enabled', async () => {
      const autoManager = new SettingsManager(settingsPath, true);
      await autoManager.load();

      await autoManager.update({ general: { theme: 'dark' as const } });

      // Wait for debounced save
      await new Promise((resolve) => setTimeout(resolve, 1100));

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);
      expect(saved.general.theme).toBe('dark');
    });

    it('should auto-save on reset when enabled', async () => {
      const autoManager = new SettingsManager(settingsPath, true);
      await autoManager.load();
      await autoManager.set('general.theme', 'dark');
      await autoManager.save();

      await autoManager.reset();

      const content = await fs.readFile(settingsPath, 'utf8');
      const saved = JSON.parse(content);
      expect(saved.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
    });
  });

  // ============================================================================
  // Diff Tests
  // ============================================================================

  describe('diff()', () => {
    beforeEach(async () => {
      await manager.load();
    });

    it('should calculate differences with current settings', () => {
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

    it('should return no changes when settings match', () => {
      const diff = manager.diff(DEFAULT_SETTINGS);
      expect(diff.hasChanges).toBe(false);
      expect(diff.changes).toHaveLength(0);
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
      expect(diff.changes.length).toBeGreaterThanOrEqual(3);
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
  // Reset Tests
  // ============================================================================

  describe('reset()', () => {
    beforeEach(async () => {
      await manager.load();
    });

    it('should reset all settings to defaults', async () => {
      // Modify some settings
      await manager.set('general.theme', 'dark');
      await manager.set('models.temperature', 0.5);

      const reset = await manager.reset();

      expect(reset.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
      expect(reset.models.temperature).toBe(DEFAULT_SETTINGS.models.temperature);
    });

    it('should reset version to current', async () => {
      await manager.set('general.theme', 'dark');
      const reset = await manager.reset();
      expect(reset.version).toBe(SETTINGS_VERSION);
    });

    it('should return deep copy after reset', async () => {
      const reset = await manager.reset();
      reset.general.theme = 'modified';

      const fresh = manager.get();
      expect(fresh.general.theme).toBe(DEFAULT_SETTINGS.general.theme);
    });
  });

  // ============================================================================
  // Path Tests
  // ============================================================================

  describe('getPath()', () => {
    it('should return the settings file path', () => {
      expect(manager.getPath()).toBe(settingsPath);
    });
  });

  // ============================================================================
  // Schema Tests
  // ============================================================================

  describe('getSchema()', () => {
    it('should return the full settings schema', () => {
      const schema = manager.getSchema();
      expect(Array.isArray(schema)).toBe(true);
      expect(schema.length).toBeGreaterThan(0);

      // Check for some expected keys
      const keys = schema.map((s) => s.key);
      expect(keys).toContain('general.theme');
      expect(keys).toContain('models.defaultProvider');
    });
  });
});
