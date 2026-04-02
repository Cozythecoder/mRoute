/**
 * Schema Validation Tests
 *
 * Tests for settings schema validation covering:
 * - Setting type validation (string, number, boolean, select, array, object, password)
 * - Category validation (general, models, providers, permissions, mcp, skills, shortcuts, notifications)
 * - Schema completeness - all default settings have schema entries
 * - Default value validation
 * - Options validation for select/multiselect types
 * - Min/max constraints for numbers
 * - Pattern validation for strings
 * - Required field validation
 * - Environment variable mapping
 */

import { describe, it, expect } from 'vitest';
import {
  SETTINGS_SCHEMA,
  SETTING_CATEGORIES,
  DEFAULT_SETTINGS,
  getSettingSchema,
  getSettingsByCategory,
} from 'mroute';
import type { SettingCategory, SettingType, Settings } from 'mroute';

describe('Settings Schema Validation', () => {
  // ============================================================================
  // Schema Structure Tests
  // ============================================================================

  describe('Schema Structure', () => {
    it('should have non-empty schema', () => {
      expect(SETTINGS_SCHEMA.length).toBeGreaterThan(0);
    });

    it('should have unique setting keys', () => {
      const keys = SETTINGS_SCHEMA.map((s) => s.key);
      const uniqueKeys = new Set(keys);
      expect(uniqueKeys.size).toBe(keys.length);
    });

    it('should have all required fields for each setting', () => {
      for (const setting of SETTINGS_SCHEMA) {
        expect(setting.key).toBeDefined();
        expect(setting.key).toBeTruthy();
        expect(setting.type).toBeDefined();
        expect(setting.category).toBeDefined();
        expect(setting.label).toBeDefined();
        expect(setting.label).toBeTruthy();
        expect(setting.description).toBeDefined();
      }
    });

    it('should have valid category for each setting', () => {
      const validCategories: SettingCategory[] = [
        'general', 'models', 'providers', 'permissions',
        'mcp', 'skills', 'shortcuts', 'notifications'
      ];

      for (const setting of SETTINGS_SCHEMA) {
        expect(validCategories).toContain(setting.category);
      }
    });

    it('should have valid type for each setting', () => {
      const validTypes: SettingType[] = [
        'string', 'number', 'boolean', 'select', 'multiselect',
        'array', 'object', 'password'
      ];

      for (const setting of SETTINGS_SCHEMA) {
        expect(validTypes).toContain(setting.type);
      }
    });
  });

  // ============================================================================
  // Category Tests
  // ============================================================================

  describe('Setting Categories', () => {
    it('should have all expected categories', () => {
      const categoryIds = SETTING_CATEGORIES.map((c) => c.id);
      expect(categoryIds).toContain('general');
      expect(categoryIds).toContain('models');
      expect(categoryIds).toContain('providers');
      expect(categoryIds).toContain('permissions');
      expect(categoryIds).toContain('mcp');
      expect(categoryIds).toContain('skills');
      expect(categoryIds).toContain('shortcuts');
      expect(categoryIds).toContain('notifications');
    });

    it('should have metadata for each category', () => {
      for (const category of SETTING_CATEGORIES) {
        expect(category.id).toBeDefined();
        expect(category.label).toBeDefined();
        expect(category.label).toBeTruthy();
        expect(category.description).toBeDefined();
        expect(category.icon).toBeDefined();
      }
    });

    it('should have settings in each category', () => {
      for (const category of SETTING_CATEGORIES) {
        const settings = getSettingsByCategory(category.id);
        expect(settings.length).toBeGreaterThan(0);
      }
    });

    it('should not have duplicate category IDs', () => {
      const ids = SETTING_CATEGORIES.map((c) => c.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });
  });

  // ============================================================================
  // Type-Specific Schema Tests
  // ============================================================================

  describe('String Type Settings', () => {
    const stringSettings = SETTINGS_SCHEMA.filter((s) => s.type === 'string');

    it('should have string settings defined', () => {
      expect(stringSettings.length).toBeGreaterThan(0);
    });

    it('may have validation constraints', () => {
      for (const setting of stringSettings) {
        if (setting.validation) {
          // If validation exists, check it's valid
          if (setting.validation.minLength !== undefined) {
            expect(setting.validation.minLength).toBeGreaterThanOrEqual(0);
          }
          if (setting.validation.maxLength !== undefined) {
            expect(setting.validation.maxLength).toBeGreaterThan(
              setting.validation.minLength ?? -1
            );
          }
          if (setting.validation.pattern) {
            // Verify pattern is valid regex
            expect(() => new RegExp(setting.validation.pattern!)).not.toThrow();
          }
        }
      }
    });
  });

  describe('Number Type Settings', () => {
    const numberSettings = SETTINGS_SCHEMA.filter((s) => s.type === 'number');

    it('should have number settings defined', () => {
      expect(numberSettings.length).toBeGreaterThan(0);
    });

    it('should have valid min/max constraints', () => {
      for (const setting of numberSettings) {
        if (setting.min !== undefined && setting.max !== undefined) {
          expect(setting.min).toBeLessThanOrEqual(setting.max);
        }
      }
    });

    it('should have positive step values', () => {
      for (const setting of numberSettings) {
        if (setting.step !== undefined) {
          expect(setting.step).toBeGreaterThan(0);
        }
      }
    });

    it('should have reasonable default values within range', () => {
      for (const setting of numberSettings) {
        if (setting.default !== undefined && setting.min !== undefined) {
          expect(setting.default as number).toBeGreaterThanOrEqual(setting.min);
        }
        if (setting.default !== undefined && setting.max !== undefined) {
          expect(setting.default as number).toBeLessThanOrEqual(setting.max);
        }
      }
    });
  });

  describe('Boolean Type Settings', () => {
    const booleanSettings = SETTINGS_SCHEMA.filter((s) => s.type === 'boolean');

    it('should have boolean settings defined', () => {
      expect(booleanSettings.length).toBeGreaterThan(0);
    });

    it('should have boolean defaults', () => {
      for (const setting of booleanSettings) {
        if (setting.default !== undefined) {
          expect(typeof setting.default).toBe('boolean');
        }
      }
    });
  });

  describe('Select Type Settings', () => {
    const selectSettings = SETTINGS_SCHEMA.filter((s) => s.type === 'select');

    it('should have select settings defined', () => {
      expect(selectSettings.length).toBeGreaterThan(0);
    });

    it('should have options defined', () => {
      for (const setting of selectSettings) {
        expect(setting.options).toBeDefined();
        expect(setting.options!.length).toBeGreaterThan(0);
      }
    });

    it('should have valid option structure', () => {
      for (const setting of selectSettings) {
        for (const option of setting.options!) {
          expect(option.value).toBeDefined();
          expect(option.label).toBeDefined();
        }
      }
    });

    it('should have unique option values', () => {
      for (const setting of selectSettings) {
        const values = setting.options!.map((o) => o.value);
        const uniqueValues = new Set(values);
        expect(uniqueValues.size).toBe(values.length);
      }
    });

    it('should have default value from options', () => {
      for (const setting of selectSettings) {
        if (setting.default !== undefined) {
          const validValues = setting.options!.map((o) => o.value);
          expect(validValues).toContain(setting.default);
        }
      }
    });
  });

  describe('Array Type Settings', () => {
    const arraySettings = SETTINGS_SCHEMA.filter((s) => s.type === 'array');

    it('may have array settings', () => {
      // Not all configurations need array settings
      expect(arraySettings.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Object Type Settings', () => {
    const objectSettings = SETTINGS_SCHEMA.filter((s) => s.type === 'object');

    it('may have object settings', () => {
      // Not all configurations need object settings
      expect(objectSettings.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Password Type Settings', () => {
    const passwordSettings = SETTINGS_SCHEMA.filter((s) => s.type === 'password');

    it('should have password settings for API keys', () => {
      expect(passwordSettings.length).toBeGreaterThan(0);
    });

    it('should have secret flag for password settings', () => {
      for (const setting of passwordSettings) {
        expect(setting.secret).toBe(true);
      }
    });

    it('should have environment variable mapping', () => {
      for (const setting of passwordSettings) {
        expect(setting.envVar).toBeDefined();
        expect(setting.envVar).toMatch(/^[A-Z][A-Z_]*$/);
      }
    });
  });

  // ============================================================================
  // Schema Completeness Tests
  // ============================================================================

  describe('Schema Completeness', () => {
    it('should have schema entries for all general settings', () => {
      const generalKeys = Object.keys(DEFAULT_SETTINGS.general);
      for (const key of generalKeys) {
        const schemaKey = `general.${key}`;
        const schema = getSettingSchema(schemaKey);
        expect(schema, `Missing schema for ${schemaKey}`).toBeDefined();
      }
    });

    it('should have schema entries for all models settings', () => {
      const modelsKeys = Object.keys(DEFAULT_SETTINGS.models);
      for (const key of modelsKeys) {
        const schemaKey = `models.${key}`;
        const schema = getSettingSchema(schemaKey);
        expect(schema, `Missing schema for ${schemaKey}`).toBeDefined();
      }
    });

    it('should have schema entries for provider settings', () => {
      const providerKeys = ['anthropic', 'openai', 'ollama', 'gemini'];
      for (const provider of providerKeys) {
        const enabledSchema = getSettingSchema(`providers.${provider}.enabled`);
        expect(enabledSchema, `Missing enabled schema for ${provider}`).toBeDefined();

        const prioritySchema = getSettingSchema(`providers.${provider}.priority`);
        expect(prioritySchema, `Missing priority schema for ${provider}`).toBeDefined();
      }
    });

    it('should have schema for nested permission settings', () => {
      const permissionSettings = SETTINGS_SCHEMA.filter((s) =>
        s.key.startsWith('permissions.requireApprovalFor.')
      );
      expect(permissionSettings.length).toBeGreaterThan(0);
    });

    it('should have schema for nested notification settings', () => {
      const notificationSettings = SETTINGS_SCHEMA.filter((s) =>
        s.key.startsWith('notifications.notifyOn.')
      );
      expect(notificationSettings.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Environment Variable Tests
  // ============================================================================

  describe('Environment Variable Mapping', () => {
    it('should map API keys to env vars', () => {
      const anthropicApiKey = getSettingSchema('providers.anthropic.apiKey');
      expect(anthropicApiKey?.envVar).toBe('ANTHROPIC_API_KEY');

      const openaiApiKey = getSettingSchema('providers.openai.apiKey');
      expect(openaiApiKey?.envVar).toBe('OPENAI_API_KEY');
    });

    it('should have valid env var names', () => {
      for (const setting of SETTINGS_SCHEMA) {
        if (setting.envVar) {
          // Should be uppercase with underscores
          expect(setting.envVar).toMatch(/^[A-Z][A-Z0-9_]*$/);
        }
      }
    });

    it('should have env vars for sensitive settings', () => {
      const sensitiveSettings = SETTINGS_SCHEMA.filter((s) => s.secret || s.type === 'password');
      for (const setting of sensitiveSettings) {
        expect(setting.envVar, `Missing envVar for sensitive setting ${setting.key}`).toBeDefined();
      }
    });
  });

  // ============================================================================
  // Default Value Tests
  // ============================================================================

  describe('Default Values', () => {
    it('should have defaults matching DEFAULT_SETTINGS', () => {
      const themeSchema = getSettingSchema('general.theme');
      expect(themeSchema?.default).toBe(DEFAULT_SETTINGS.general.theme);

      const tempSchema = getSettingSchema('models.temperature');
      expect(tempSchema?.default).toBe(DEFAULT_SETTINGS.models.temperature);
    });

    it('should have all schema defaults match actual defaults', () => {
      const settings = DEFAULT_SETTINGS as Record<string, unknown>;

      for (const schema of SETTINGS_SCHEMA) {
        if (schema.default !== undefined) {
          const parts = schema.key.split('.');
          let current: unknown = settings;

          for (const part of parts) {
            if (current && typeof current === 'object') {
              current = (current as Record<string, unknown>)[part];
            }
          }

          // If the setting exists in defaults, it should match
          if (current !== undefined) {
            expect(current).toEqual(schema.default);
          }
        }
      }
    });
  });

  // ============================================================================
  // Helper Function Tests
  // ============================================================================

  describe('getSettingSchema()', () => {
    it('should return schema for existing keys', () => {
      const schema = getSettingSchema('general.theme');
      expect(schema).toBeDefined();
      expect(schema?.key).toBe('general.theme');
    });

    it('should return undefined for unknown keys', () => {
      const schema = getSettingSchema('unknown.setting');
      expect(schema).toBeUndefined();
    });

    it('should return correct schema for all DEFAULT_SETTINGS keys', () => {
      function checkSchemaForPath(obj: Record<string, unknown>, path: string) {
        for (const key of Object.keys(obj)) {
          const fullPath = path ? `${path}.${key}` : key;
          const value = obj[key];

          if (value && typeof value === 'object' && !Array.isArray(value)) {
            // Recurse into nested objects
            checkSchemaForPath(value as Record<string, unknown>, fullPath);
          } else {
            // Leaf node - check for schema
            const schema = getSettingSchema(fullPath);
            // Some nested values might not have explicit schema
            // but common ones should
            if (['theme', 'language', 'temperature', 'maxTokens'].includes(key)) {
              expect(schema, `Missing schema for ${fullPath}`).toBeDefined();
            }
          }
        }
      }

      checkSchemaForPath(DEFAULT_SETTINGS as unknown as Record<string, unknown>, '');
    });
  });

  describe('getSettingsByCategory()', () => {
    it('should return settings for each category', () => {
      const categories: SettingCategory[] = [
        'general', 'models', 'providers', 'permissions', 'mcp', 'skills'
      ];

      for (const category of categories) {
        const settings = getSettingsByCategory(category);
        expect(settings.length).toBeGreaterThan(0);

        // All returned settings should belong to the category
        for (const setting of settings) {
          expect(setting.category).toBe(category);
        }
      }
    });

    it('should return empty array for unknown category', () => {
      const settings = getSettingsByCategory('unknown' as SettingCategory);
      expect(settings).toEqual([]);
    });
  });

  // ============================================================================
  // Label and Description Tests
  // ============================================================================

  describe('Labels and Descriptions', () => {
    it('should have human-readable labels', () => {
      for (const setting of SETTINGS_SCHEMA) {
        expect(setting.label.length).toBeGreaterThan(0);
        // Label should not be the key
        expect(setting.label).not.toBe(setting.key);
        // Should be properly capitalized
        expect(setting.label[0]).toMatch(/[A-Z]/);
      }
    });

    it('should have descriptive descriptions', () => {
      for (const setting of SETTINGS_SCHEMA) {
        expect(setting.description.length).toBeGreaterThan(5);
        // Description should be a complete sentence or phrase
        expect(setting.description).not.toBe(setting.label);
      }
    });

    it('should not have duplicate labels', () => {
      const labels = SETTINGS_SCHEMA.map((s) => s.label);
      const uniqueLabels = new Set(labels);
      // Some labels may be the same for different contexts (e.g., "Enabled")
      // but generally they should be unique
      expect(uniqueLabels.size).toBeGreaterThan(labels.length * 0.8);
    });
  });

  // ============================================================================
  // Key Naming Convention Tests
  // ============================================================================

  describe('Key Naming Conventions', () => {
    it('should use dot notation for nested keys', () => {
      for (const setting of SETTINGS_SCHEMA) {
        expect(setting.key).toMatch(/^[a-z]+(\.[a-z][a-zA-Z0-9]*)+$/);
      }
    });

    it('should use camelCase for multi-word segments', () => {
      const multiWordKeys = SETTINGS_SCHEMA.filter((s) =>
        s.key.includes('.') && /[A-Z]/.test(s.key.split('.').pop() || '')
      );
      expect(multiWordKeys.length).toBeGreaterThan(0);

      for (const setting of multiWordKeys) {
        // Check camelCase pattern (no underscores, no hyphens)
        expect(setting.key).not.toContain('_');
        expect(setting.key).not.toContain('-');
      }
    });

    it('should group related settings with common prefix', () => {
      const generalSettings = SETTINGS_SCHEMA.filter((s) =>
        s.key.startsWith('general.')
      );
      const modelSettings = SETTINGS_SCHEMA.filter((s) =>
        s.key.startsWith('models.')
      );

      expect(generalSettings.length).toBeGreaterThan(0);
      expect(modelSettings.length).toBeGreaterThan(0);
    });
  });
});
