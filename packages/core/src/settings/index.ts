/**
 * mRoute Settings Module
 * Centralized configuration management for CLI and Web
 */

// Re-export types with aliases to avoid conflicts with notifications/permissions modules
export type {
  Settings,
  SettingCategory,
  SettingSchema,
  SettingsStorage,
  SettingsChange,
  SettingsDiff,
  SettingsValidationError,
  SettingsValidationResult,
  SettingsSubscriber,
  GeneralSettings,
  ModelSettings,
  ProvidersSettings,
  ProviderApiConfig,
  PermissionSettings,
  MCPServerSetting,
  MCPSettings,
  SkillSettings,
  ShortcutBinding,
  ShortcutsSettings,
  NotificationSettings,
  // Aliased to avoid conflicts
  PermissionSettings as SettingsPermissionConfig,
} from './types.js';

export * from './defaults.js';
export {
  SettingsManager,
  getSettingsManager,
  setSettingsManager,
  loadSettings,
  saveSettings,
  getSettingsPath,
  getNestedValue,
  setNestedValue,
  validateSetting,
  validateSettings,
} from './manager.js';
