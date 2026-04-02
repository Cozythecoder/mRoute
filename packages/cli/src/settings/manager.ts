/**
 * mRoute Settings - Storage and Management
 */

import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import type {
  Settings,
  SettingsChange,
  SettingsDiff,
  SettingsValidationError,
  SettingsValidationResult,
  SettingSchema,
} from './types.js';
import { DEFAULT_SETTINGS, SETTINGS_VERSION, SETTINGS_SCHEMA } from './defaults.js';

// Settings file path
export function getSettingsPath(): string {
  // Check for MROUTE_SETTINGS env var first
  if (process.env.MROUTE_SETTINGS) {
    return process.env.MROUTE_SETTINGS;
  }
  // Default to ~/.config/mroute/settings.json (XDG) or ~/.mroute/settings.json
  const xdgConfig = process.env.XDG_CONFIG_HOME;
  if (xdgConfig) {
    return join(xdgConfig, 'mroute', 'settings.json');
  }
  return join(homedir(), '.mroute', 'settings.json');
}

// Ensure settings directory exists
async function ensureSettingsDir(path: string): Promise<void> {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true });
}

// Deep merge objects
function deepMerge<T>(target: T, source: Partial<T>): T {
  const result = { ...target };

  for (const key in source) {
    if (source[key] === undefined) continue;

    if (
      typeof source[key] === 'object' &&
      source[key] !== null &&
      !Array.isArray(source[key]) &&
      typeof result[key] === 'object' &&
      result[key] !== null &&
      !Array.isArray(result[key])
    ) {
      result[key] = deepMerge(result[key] as Record<string, unknown>, source[key] as Record<string, unknown>) as T[Extract<keyof T, string>];
    } else {
      result[key] = source[key] as T[Extract<keyof T, string>];
    }
  }

  return result;
}

// Get nested value by path
export function getNestedValue<T>(obj: T, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

// Set nested value by path
export function setNestedValue<T>(obj: T, path: string, value: unknown): T {
  const parts = path.split('.');
  const result = deepMerge(obj, {} as Partial<T>);
  let current: unknown = result;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    if (!(part in (current as Record<string, unknown>))) {
      (current as Record<string, unknown>)[part] = {};
    }
    current = (current as Record<string, unknown>)[part];
  }

  const lastPart = parts[parts.length - 1]!;
  (current as Record<string, unknown>)[lastPart] = value;

  return result;
}

// Validate a setting value against schema
export function validateSetting(
  key: string,
  value: unknown,
  schema?: SettingSchema
): SettingsValidationError | null {
  const settingSchema = schema || SETTINGS_SCHEMA.find(s => s.key === key);

  if (!settingSchema) {
    return { key, message: `Unknown setting: ${key}` };
  }

  // Required check
  if (settingSchema.required && (value === undefined || value === null || value === '')) {
    return { key, message: `${settingSchema.label} is required` };
  }

  // Type validation
  switch (settingSchema.type) {
    case 'string':
    case 'password':
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return { key, message: `${settingSchema.label} must be a string` };
      }
      if (typeof value === 'string' && settingSchema.validation) {
        if (settingSchema.validation.minLength !== undefined && value.length < settingSchema.validation.minLength) {
          return { key, message: `${settingSchema.label} must be at least ${settingSchema.validation.minLength} characters` };
        }
        if (settingSchema.validation.maxLength !== undefined && value.length > settingSchema.validation.maxLength) {
          return { key, message: `${settingSchema.label} must be at most ${settingSchema.validation.maxLength} characters` };
        }
        if (settingSchema.validation.pattern) {
          const regex = new RegExp(settingSchema.validation.pattern);
          if (!regex.test(value)) {
            return { key, message: settingSchema.validation.message || `${settingSchema.label} format is invalid` };
          }
        }
      }
      break;

    case 'number':
      if (value !== undefined && value !== null && typeof value !== 'number') {
        return { key, message: `${settingSchema.label} must be a number` };
      }
      if (typeof value === 'number') {
        if (settingSchema.min !== undefined && value < settingSchema.min) {
          return { key, message: `${settingSchema.label} must be at least ${settingSchema.min}` };
        }
        if (settingSchema.max !== undefined && value > settingSchema.max) {
          return { key, message: `${settingSchema.label} must be at most ${settingSchema.max}` };
        }
      }
      break;

    case 'boolean':
      if (value !== undefined && value !== null && typeof value !== 'boolean') {
        return { key, message: `${settingSchema.label} must be a boolean` };
      }
      break;

    case 'select':
      if (value !== undefined && value !== null && settingSchema.options) {
        const validOptions = settingSchema.options.map(o => o.value);
        if (!validOptions.includes(String(value))) {
          return { key, message: `${settingSchema.label} must be one of: ${validOptions.join(', ')}` };
        }
      }
      break;

    case 'array':
      if (value !== undefined && value !== null && !Array.isArray(value)) {
        return { key, message: `${settingSchema.label} must be an array` };
      }
      break;

    case 'object':
      if (value !== undefined && value !== null && (typeof value !== 'object' || Array.isArray(value))) {
        return { key, message: `${settingSchema.label} must be an object` };
      }
      break;
  }

  return null;
}

// Validate all settings
export function validateSettings(settings: Partial<Settings>): SettingsValidationResult {
  const errors: SettingsValidationError[] = [];

  for (const schema of SETTINGS_SCHEMA) {
    const value = getNestedValue(settings, schema.key);
    const error = validateSetting(schema.key, value, schema);
    if (error) {
      errors.push(error);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// Settings Manager Class
export class SettingsManager {
  private settings: Settings = DEFAULT_SETTINGS;
  private path: string;
  private autoSave = false;
  private saveTimeout: NodeJS.Timeout | null = null;
  private subscribers: Array<(settings: Settings, changes: SettingsChange[]) => void> = [];

  constructor(path?: string, autoSave = false) {
    this.path = path || getSettingsPath();
    this.autoSave = autoSave;
  }

  // Load settings from file
  async load(): Promise<Settings> {
    try {
      await access(this.path);
      const content = await readFile(this.path, 'utf8');
      const loaded = JSON.parse(content) as Partial<Settings>;

      // Merge with defaults (for new settings)
      this.settings = deepMerge(DEFAULT_SETTINGS, loaded);

      // Ensure version is set
      this.settings.version = SETTINGS_VERSION;

      return this.settings;
    } catch {
      // File doesn't exist, use defaults
      this.settings = { ...DEFAULT_SETTINGS };
      return this.settings;
    }
  }

  // Save settings to file
  async save(): Promise<void> {
    await ensureSettingsDir(this.path);
    await writeFile(this.path, JSON.stringify(this.settings, null, 2) + '\n', 'utf8');
  }

  // Get current settings
  get(): Settings {
    return { ...this.settings };
  }

  // Get specific setting by key
  getByKey(key: string): unknown {
    return getNestedValue(this.settings, key);
  }

  // Update settings
  async update(updates: Partial<Settings>): Promise<SettingsValidationResult> {
    const changes: SettingsChange[] = [];
    const newSettings = deepMerge(this.settings, updates);

    // Validate
    const validation = validateSettings(newSettings);
    if (!validation.valid) {
      return validation;
    }

    // Track changes
    for (const key of this.getAllSettingKeys()) {
      const oldValue = getNestedValue(this.settings, key);
      const newValue = getNestedValue(newSettings, key);
      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        changes.push({
          key,
          oldValue,
          newValue,
          timestamp: Date.now(),
        });
      }
    }

    this.settings = newSettings;

    // Notify subscribers
    for (const subscriber of this.subscribers) {
      subscriber(this.get(), changes);
    }

    // Auto-save
    if (this.autoSave) {
      this.debouncedSave();
    }

    return { valid: true, errors: [] };
  }

  // Set single setting value
  async set(key: string, value: unknown): Promise<SettingsValidationResult> {
    const schema = SETTINGS_SCHEMA.find(s => s.key === key);
    const error = validateSetting(key, value, schema);

    if (error) {
      return { valid: false, errors: [error] };
    }

    const oldValue = this.getByKey(key);
    this.settings = setNestedValue(this.settings, key, value);

    const changes: SettingsChange[] = [{
      key,
      oldValue,
      newValue: value,
      timestamp: Date.now(),
    }];

    // Notify subscribers
    for (const subscriber of this.subscribers) {
      subscriber(this.get(), changes);
    }

    if (this.autoSave) {
      await this.save();
    }

    return { valid: true, errors: [] };
  }

  // Reset to defaults
  async reset(): Promise<Settings> {
    this.settings = { ...DEFAULT_SETTINGS };

    if (this.autoSave) {
      await this.save();
    }

    return this.get();
  }

  // Calculate diff between current and proposed settings
  diff(proposed: Partial<Settings>): SettingsDiff {
    const changes: SettingsChange[] = [];
    const merged = deepMerge(this.settings, proposed);

    for (const key of this.getAllSettingKeys()) {
      const current = getNestedValue(this.settings, key);
      const proposed = getNestedValue(merged, key);
      if (JSON.stringify(current) !== JSON.stringify(proposed)) {
        changes.push({
          key,
          oldValue: current,
          newValue: proposed,
          timestamp: Date.now(),
        });
      }
    }

    return {
      changes,
      hasChanges: changes.length > 0,
    };
  }

  // Subscribe to changes
  subscribe(callback: (settings: Settings, changes: SettingsChange[]) => void): () => void {
    this.subscribers.push(callback);
    return () => {
      const index = this.subscribers.indexOf(callback);
      if (index > -1) {
        this.subscribers.splice(index, 1);
      }
    };
  }

  // Get schema for all settings
  getSchema() {
    return SETTINGS_SCHEMA;
  }

  // Get setting keys
  private getAllSettingKeys(): string[] {
    return SETTINGS_SCHEMA.map(s => s.key);
  }

  // Debounced save
  private debouncedSave(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    this.saveTimeout = setTimeout(() => {
      this.save().catch(console.error);
    }, 1000);
  }

  // Get settings path
  getPath(): string {
    return this.path;
  }
}

// Singleton instance
let globalSettingsManager: SettingsManager | null = null;

export function getSettingsManager(autoSave = false): SettingsManager {
  if (!globalSettingsManager) {
    globalSettingsManager = new SettingsManager(undefined, autoSave);
  }
  return globalSettingsManager;
}

export function setSettingsManager(manager: SettingsManager): void {
  globalSettingsManager = manager;
}

// Utility functions
export async function loadSettings(): Promise<Settings> {
  return getSettingsManager().load();
}

export async function saveSettings(settings: Settings): Promise<void> {
  const manager = getSettingsManager();
  await manager.update(settings);
  await manager.save();
}

export { DEFAULT_SETTINGS, SETTINGS_VERSION, SETTINGS_SCHEMA };
export * from './types.js';
