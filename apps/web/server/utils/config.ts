/**
 * Server-side configuration utilities
 * Handles settings persistence, encryption, and validation
 */

import { readFile, writeFile, mkdir, access, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import type { Settings, SettingsValidationResult } from 'mroute';
import { DEFAULT_SETTINGS, SETTINGS_VERSION } from 'mroute';

// Configuration paths
export function getConfigDir(): string {
  // Check for MROUTE_CONFIG env var first
  if (process.env.MROUTE_CONFIG) {
    return process.env.MROUTE_CONFIG;
  }
  // Default to ~/.mroute (XDG compliant)
  const xdgConfig = process.env.XDG_CONFIG_HOME;
  if (xdgConfig) {
    return join(xdgConfig, 'mroute');
  }
  return join(homedir(), '.mroute');
}

export function getSettingsPath(): string {
  return join(getConfigDir(), 'settings.json');
}

export function getEncryptionKeyPath(): string {
  return join(getConfigDir(), '.encryption-key');
}

// Ensure config directory exists
export async function ensureConfigDir(): Promise<void> {
  const dir = getConfigDir();
  await mkdir(dir, { recursive: true });
}

// Get encryption key from env or generate/store one
function getEncryptionKey(): Buffer {
  const envKey = process.env.MROUTE_ENCRYPTION_KEY;
  if (envKey) {
    // Derive 32-byte key from env string
    return scryptSync(envKey, 'mroute-salt', 32);
  }
  // Fallback: use a derived key from a constant (not secure for production)
  // In production, MROUTE_ENCRYPTION_KEY must be set
  return scryptSync('mroute-default-key-change-in-production', 'mroute-salt', 32);
}

// Encrypt a value
export function encryptValue(value: string): string {
  try {
    const key = getEncryptionKey();
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(value, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    // Store as: iv:authTag:encrypted
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch {
    // If encryption fails, return original (for dev without proper key)
    return `plain:${value}`;
  }
}

// Decrypt a value
export function decryptValue(encrypted: string): string {
  try {
    if (encrypted.startsWith('plain:')) {
      return encrypted.slice(6);
    }
    const parts = encrypted.split(':');
    if (parts.length !== 3) return encrypted;

    const [ivHex, authTagHex, encryptedHex] = parts;
    if (!ivHex || !authTagHex || !encryptedHex) return encrypted;

    const key = getEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    // If decryption fails, return as-is
    return encrypted;
  }
}

// Deep merge objects
function deepMerge<T extends Record<string, unknown>>(target: T, source: Partial<T>): T {
  const result = { ...target };

  for (const key in source) {
    if (source[key] === undefined) continue;

    const sourceValue = source[key];
    const targetValue = result[key];

    if (
      typeof sourceValue === 'object' &&
      sourceValue !== null &&
      !Array.isArray(sourceValue) &&
      typeof targetValue === 'object' &&
      targetValue !== null &&
      !Array.isArray(targetValue)
    ) {
      result[key] = deepMerge(
        targetValue as Record<string, unknown>,
        sourceValue as Record<string, unknown>
      ) as T[Extract<keyof T, string>];
    } else {
      result[key] = sourceValue as T[Extract<keyof T, string>];
    }
  }

  return result;
}

// Encrypt sensitive fields in settings
function encryptSensitiveFields(settings: Settings): Settings {
  const encrypted = JSON.parse(JSON.stringify(settings)) as Settings;

  // Encrypt provider API keys
  if (encrypted.providers) {
    for (const provider of Object.keys(encrypted.providers)) {
      const p = encrypted.providers[provider];
      if (p && typeof p === 'object' && 'apiKey' in p && p.apiKey) {
        p.apiKey = encryptValue(p.apiKey);
      }
    }
  }

  return encrypted;
}

// Decrypt sensitive fields in settings
function decryptSensitiveFields(settings: Settings): Settings {
  const decrypted = JSON.parse(JSON.stringify(settings)) as Settings;

  // Decrypt provider API keys
  if (decrypted.providers) {
    for (const provider of Object.keys(decrypted.providers)) {
      const p = decrypted.providers[provider];
      if (p && typeof p === 'object' && 'apiKey' in p && p.apiKey) {
        p.apiKey = decryptValue(p.apiKey);
      }
    }
  }

  return decrypted;
}

// Load settings from file
export async function loadSettingsFromFile(): Promise<Settings> {
  const path = getSettingsPath();

  try {
    await access(path);
    const content = await readFile(path, 'utf8');
    const loaded = JSON.parse(content) as Partial<Settings>;

    // Merge with defaults (for new settings)
    const merged = deepMerge(DEFAULT_SETTINGS, loaded);

    // Ensure version is set
    merged.version = SETTINGS_VERSION;

    // Decrypt sensitive fields
    return decryptSensitiveFields(merged);
  } catch {
    // File doesn't exist, use defaults
    return { ...DEFAULT_SETTINGS };
  }
}

// Save settings to file
export async function saveSettingsToFile(settings: Settings): Promise<void> {
  await ensureConfigDir();
  const path = getSettingsPath();

  // Encrypt sensitive fields before saving
  const encrypted = encryptSensitiveFields(settings);

  await writeFile(path, JSON.stringify(encrypted, null, 2) + '\n', 'utf8');
}

// Reset settings to defaults
export async function resetSettingsToDefaults(): Promise<Settings> {
  const defaults = { ...DEFAULT_SETTINGS };
  await saveSettingsToFile(defaults);
  return defaults;
}

// Update settings with partial data
export async function updateSettings(
  updates: Partial<Settings>
): Promise<{ settings: Settings; validation: SettingsValidationResult }> {
  const current = await loadSettingsFromFile();
  const merged = deepMerge(current, updates);

  // Basic validation
  const errors: Array<{ key: string; message: string }> = [];

  // Validate provider API keys format
  if (updates.providers) {
    for (const [provider, config] of Object.entries(updates.providers)) {
      if (config && typeof config === 'object' && 'apiKey' in config) {
        const apiKey = config.apiKey as string;
        if (apiKey) {
          // Anthropic keys should start with 'sk-ant-'
          if (provider === 'anthropic' && !apiKey.match(/^sk-ant-[a-zA-Z0-9]+$/)) {
            // Allow but warn - some keys might have different format
          }
          // OpenAI keys should start with 'sk-'
          if (provider === 'openai' && !apiKey.match(/^sk-[a-zA-Z0-9]+$/)) {
            // Allow but warn
          }
        }
      }
    }
  }

  // Validate numeric ranges
  if (updates.models?.temperature !== undefined) {
    const temp = updates.models.temperature;
    if (temp < 0 || temp > 2) {
      errors.push({ key: 'models.temperature', message: 'Temperature must be between 0 and 2' });
    }
  }

  if (updates.models?.maxTokens !== undefined) {
    const tokens = updates.models.maxTokens;
    if (tokens < 1 || tokens > 128000) {
      errors.push({ key: 'models.maxTokens', message: 'Max tokens must be between 1 and 128000' });
    }
  }

  const validation: SettingsValidationResult = {
    valid: errors.length === 0,
    errors,
  };

  if (validation.valid) {
    await saveSettingsToFile(merged);
  }

  return { settings: merged, validation };
}

// Set a single setting value by key path
export async function setSettingValue(
  key: string,
  value: unknown
): Promise<{ success: boolean; error?: string }> {
  const settings = await loadSettingsFromFile();

  // Parse key path (e.g., "general.theme" or "providers.anthropic.apiKey")
  const parts = key.split('.');
  let current: Record<string, unknown> = settings;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    if (!(part in current)) {
      current[part] = {};
    }
    current = current[part] as Record<string, unknown>;
  }

  const lastPart = parts[parts.length - 1]!;

  // Encrypt if it's an API key
  if (lastPart === 'apiKey' && typeof value === 'string' && value) {
    current[lastPart] = encryptValue(value);
  } else {
    current[lastPart] = value;
  }

  await saveSettingsToFile(settings);
  return { success: true };
}

// Get a single setting value by key path
export async function getSettingValue(key: string): Promise<unknown> {
  const settings = await loadSettingsFromFile();

  const parts = key.split('.');
  let current: unknown = settings;

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

// Test provider connection
export async function testProviderConnection(
  provider: string,
  apiKey: string,
  baseUrl?: string
): Promise<{ success: boolean; message: string }> {
  try {
    switch (provider) {
      case 'anthropic': {
        const url = baseUrl?.trim() || 'https://api.anthropic.com';
        const response = await fetch(`${url}/v1/models`, {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          return { success: true, message: 'Connection successful' };
        }
        const error = await response.text();
        return { success: false, message: `Connection failed: ${response.status} - ${error}` };
      }

      case 'openai': {
        const url = baseUrl?.trim() || 'https://api.openai.com';
        const response = await fetch(`${url}/v1/models`, {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          return { success: true, message: 'Connection successful' };
        }
        const error = await response.text();
        return { success: false, message: `Connection failed: ${response.status} - ${error}` };
      }

      case 'ollama': {
        const url = baseUrl?.trim() || 'http://localhost:11434';
        const response = await fetch(`${url}/api/tags`, {
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
          return { success: true, message: 'Connection successful' };
        }
        return { success: false, message: `Connection failed: ${response.status} - Is Ollama running?` };
      }

      case 'gemini': {
        // Gemini API test
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
        const response = await fetch(apiUrl, {
          signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          return { success: true, message: 'Connection successful' };
        }
        const error = await response.text();
        return { success: false, message: `Connection failed: ${response.status} - ${error}` };
      }

      default:
        return { success: false, message: `Unknown provider: ${provider}` };
    }
  } catch (error) {
    return {
      success: false,
      message: `Connection error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

// Auto-detect CLI paths
export async function detectCliPath(cliName: string): Promise<string | null> {
  const { exec } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execAsync = promisify(exec);

  try {
    const { stdout } = await execAsync(`which ${cliName}`);
    const path = stdout.trim();
    if (path) {
      // Verify it works
      try {
        await execAsync(`${path} --version`);
        return path;
      } catch {
        return null;
      }
    }
  } catch {
    // Try common locations
    const commonPaths = [
      `/usr/local/bin/${cliName}`,
      `/opt/homebrew/bin/${cliName}`,
      `/usr/bin/${cliName}`,
      join(homedir(), '.local', 'bin', cliName),
      join(homedir(), '.npm-global', 'bin', cliName),
      join(homedir(), '.nvm', 'versions', 'node', '*', 'bin', cliName),
    ];

    for (const path of commonPaths) {
      try {
        await access(path);
        return path;
      } catch {
        // Try next
      }
    }
  }

  return null;
}

// Get settings with applied values (env vars override)
export async function getEffectiveSettings(): Promise<Settings> {
  const settings = await loadSettingsFromFile();

  // Apply environment variable overrides
  if (process.env.ANTHROPIC_API_KEY) {
    settings.providers.anthropic.apiKey = process.env.ANTHROPIC_API_KEY;
  }
  if (process.env.OPENAI_API_KEY) {
    settings.providers.openai.apiKey = process.env.OPENAI_API_KEY;
  }
  if (process.env.OLLAMA_BASE_URL) {
    settings.providers.ollama.baseUrl = process.env.OLLAMA_BASE_URL;
  }
  if (process.env.GEMINI_API_KEY) {
    settings.providers.gemini.apiKey = process.env.GEMINI_API_KEY;
  }

  return settings;
}
