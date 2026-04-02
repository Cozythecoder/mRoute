/**
 * mRoute Settings Module
 * Centralized configuration management for CLI and Web
 */

export * from './types.js';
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
