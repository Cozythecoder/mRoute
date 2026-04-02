/**
 * Hybrid Config Generator Agent
 * Generates CLI config files for hybrid mode routing through mRoute API
 */

import { EventEmitter } from 'events';
import { promises as fs } from 'fs';
import { dirname } from 'path';
import type { HybridConfig } from './types.js';
import { getConfigPath, getCLITool } from './registry.js';
import { CLIStateStore } from './store.js';

/**
 * Options for the HybridConfigAgent
 */
export interface HybridConfigAgentOptions {
  /** CLI tool name (e.g., 'claude', 'codex', 'kimi') */
  cli: string;
  /** Hybrid configuration to apply */
  config: HybridConfig;
  /** Whether to backup existing config before overwriting */
  backupExisting?: boolean;
  /** Progress callback for UI feedback */
  onProgress?: (step: string) => void;
  /** CLIStateStore instance for persistence */
  store?: CLIStateStore;
}

/**
 * Result of hybrid config generation
 */
export interface HybridConfigResult {
  /** Whether the operation succeeded */
  success: boolean;
  /** CLI tool name */
  cli: string;
  /** Path to the written config file */
  configPath: string;
  /** Path to the backup file (if created) */
  backupPath?: string;
  /** Error message (if failed) */
  error?: string;
}

/**
 * Hybrid Config Generator Agent
 *
 * Generates CLI-specific configuration files for hybrid mode usage.
 * Each CLI has a slightly different config format, and this agent handles
 * the conversion from the standard HybridConfig to CLI-specific formats.
 *
 * Features:
 * - Automatic config path resolution from registry
 * - Backup of existing configs before overwriting
 * - Directory creation if needed
 * - JSON validation after writing
 * - Persistence to CLIStateStore
 *
 * @example
 * ```ts
 * const agent = new HybridConfigAgent({
 *   cli: 'claude',
 *   config: {
 *     cli: 'claude',
 *     apiProvider: 'mroute',
 *     apiKey: 'sk-mroute-xxx',
 *     baseUrl: 'http://localhost:8787/v1',
 *     model: 'claude-3-5-sonnet-20241022'
 *   },
 *   backupExisting: true,
 *   onProgress: (step) => console.log(step)
 * });
 *
 * const result = await agent.execute();
 * if (result.success) {
 *   console.log(`Config written to ${result.configPath}`);
 * }
 * ```
 */
export class HybridConfigAgent extends EventEmitter {
  private options: HybridConfigAgentOptions;

  constructor(options: HybridConfigAgentOptions) {
    super();
    this.options = options;
  }

  /**
   * Execute the config generation process
   *
   * Steps:
   * 1. Validate CLI exists in registry
   * 2. Get config path from registry
   * 3. Check if config already exists
   * 4. Optionally backup existing config
   * 5. Generate CLI-specific config format
   * 6. Write to config file
   * 7. Store in CLIStateStore
   * 8. Verify and return result
   */
  async execute(): Promise<HybridConfigResult> {
    const { cli, config, backupExisting, onProgress, store } = this.options;

    try {
      this.emit('progress', { step: 'validate', message: `Validating ${cli} CLI...` });
      onProgress?.('Validating CLI tool...');

      // Step 1: Validate CLI exists in registry
      const tool = getCLITool(cli);
      if (!tool) {
        const error = `CLI '${cli}' not found in registry`;
        this.emit('error', { step: 'validate', error });
        return { success: false, cli, configPath: '', error };
      }

      // Check if hybrid mode is supported
      if (!tool.supportsModes.includes('hybrid')) {
        const error = `CLI '${cli}' does not support hybrid mode`;
        this.emit('error', { step: 'validate', error });
        return { success: false, cli, configPath: '', error };
      }

      // Step 2: Get config path from registry
      this.emit('progress', { step: 'resolve', message: 'Resolving config path...' });
      onProgress?.('Resolving config path...');

      const configPath = this.getConfigPath();
      if (!configPath) {
        const error = `No config path defined for CLI '${cli}'`;
        this.emit('error', { step: 'resolve', error });
        return { success: false, cli, configPath: '', error };
      }

      // Step 3: Check if config already exists
      this.emit('progress', { step: 'check', message: 'Checking existing config...' });
      onProgress?.('Checking existing config...');

      let backupPath: string | undefined;
      try {
        await fs.access(configPath);
        // Config exists
        this.emit('progress', { step: 'exists', message: 'Existing config found' });

        // Step 4: Optionally backup existing config
        if (backupExisting) {
          this.emit('progress', { step: 'backup', message: 'Creating backup...' });
          onProgress?.('Creating backup of existing config...');
          backupPath = await this.backupExisting(configPath);
        }
      } catch {
        // Config doesn't exist, which is fine
        this.emit('progress', { step: 'new', message: 'Creating new config file' });
      }

      // Step 5: Generate CLI-specific config format
      this.emit('progress', { step: 'generate', message: 'Generating config...' });
      onProgress?.('Generating CLI-specific config...');

      const cliConfig = this.generateConfig();

      // Step 6: Write to config file
      this.emit('progress', { step: 'write', message: 'Writing config file...' });
      onProgress?.('Writing config file...');

      await this.writeConfig(configPath, cliConfig);

      // Step 7: Verify the config was written correctly
      this.emit('progress', { step: 'verify', message: 'Verifying config...' });
      onProgress?.('Verifying configuration...');

      const verified = await this.verifyConfig(configPath);
      if (!verified) {
        const error = 'Config verification failed - invalid JSON written';
        this.emit('error', { step: 'verify', error });
        return { success: false, cli, configPath, backupPath, error };
      }

      // Step 8: Store in CLIStateStore if provided
      if (store) {
        this.emit('progress', { step: 'store', message: 'Storing configuration...' });
        onProgress?.('Storing configuration state...');
        await store.setHybridConfig(cli, config);
      }

      this.emit('complete', { configPath, backupPath });
      onProgress?.('Configuration complete!');

      return {
        success: true,
        cli,
        configPath,
        backupPath,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.emit('error', { step: 'execute', error: errorMessage });
      return {
        success: false,
        cli,
        configPath: this.getConfigPath() || '',
        error: errorMessage,
      };
    }
  }

  /**
   * Get the config path for the CLI from registry
   * Expands ~ to home directory
   */
  private getConfigPath(): string | undefined {
    return getConfigPath(this.options.cli);
  }

  /**
   * Generate CLI-specific configuration object
   * Routes to the appropriate generator based on CLI name
   */
  private generateConfig(): object {
    const { cli, config } = this.options;

    switch (cli.toLowerCase()) {
      case 'claude':
        return generateClaudeConfig(config);
      case 'codex':
        return generateCodexConfig(config);
      case 'kimi':
        return generateKimiConfig(config);
      case 'minimax':
        return generateMinimaxConfig(config);
      case 'gemini':
        return generateGeminiConfig(config);
      default:
        // Generic fallback - use a common format
        return generateGenericConfig(config);
    }
  }

  /**
   * Backup an existing config file
   * Renames to config.json.backup.{timestamp}
   *
   * @param configPath - Path to existing config
   * @returns Path to the backup file
   */
  private async backupExisting(configPath: string): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `${configPath}.backup.${timestamp}`;

    await fs.copyFile(configPath, backupPath);
    this.emit('backup', { original: configPath, backup: backupPath });

    return backupPath;
  }

  /**
   * Write configuration to file
   * Creates parent directories if they don't exist
   *
   * @param configPath - Target file path
   * @param config - Configuration object to write
   */
  private async writeConfig(configPath: string, config: object): Promise<void> {
    // Create parent directories if they don't exist
    const parentDir = dirname(configPath);
    await fs.mkdir(parentDir, { recursive: true });

    // Write config with pretty printing for readability
    const configJson = JSON.stringify(config, null, 2);
    await fs.writeFile(configPath, configJson, 'utf-8');

    this.emit('write', { path: configPath });
  }

  /**
   * Verify that the config file was written correctly
   * Checks that file exists and contains valid JSON
   *
   * @param configPath - Path to verify
   * @returns True if valid, false otherwise
   */
  private async verifyConfig(configPath: string): Promise<boolean> {
    try {
      const content = await fs.readFile(configPath, 'utf-8');
      const parsed = JSON.parse(content);
      return typeof parsed === 'object' && parsed !== null;
    } catch {
      return false;
    }
  }
}

/**
 * Factory function to generate hybrid configuration
 *
 * Convenience function that creates a HybridConfigAgent and executes it.
 *
 * @param options - HybridConfigAgentOptions
 * @returns HybridConfigResult
 *
 * @example
 * ```ts
 * const result = await generateHybridConfig({
 *   cli: 'claude',
 *   config: {
 *     cli: 'claude',
 *     apiProvider: 'mroute',
 *     apiKey: 'sk-mroute-xxx',
 *     baseUrl: 'http://localhost:8787/v1'
 *   }
 * });
 * ```
 */
export async function generateHybridConfig(
  options: HybridConfigAgentOptions
): Promise<HybridConfigResult> {
  const agent = new HybridConfigAgent(options);
  return agent.execute();
}

// ============================================
// CLI-Specific Config Generators
// ============================================

/**
 * Generate config for Claude CLI
 *
 * Claude CLI config format:
 * {
 *   apiProvider: string,
 *   apiKey: string,
 *   baseUrl: string,
 *   model: string,
 *   customHeaders?: Record<string, string>
 * }
 */
export function generateClaudeConfig(config: HybridConfig): object {
  const result: Record<string, unknown> = {
    apiProvider: config.apiProvider || 'mroute',
  };

  if (config.apiKey) {
    result.apiKey = config.apiKey;
  }

  if (config.baseUrl) {
    result.baseUrl = config.baseUrl;
  }

  if (config.model) {
    result.model = config.model;
  }

  if (config.customHeaders && Object.keys(config.customHeaders).length > 0) {
    result.customHeaders = config.customHeaders;
  }

  return result;
}

/**
 * Generate config for OpenAI Codex CLI
 *
 * Codex CLI config format:
 * {
 *   apiProvider: string,
 *   apiKey: string,
 *   baseUrl: string,
 *   model: string,
 *   customHeaders?: Record<string, string>
 * }
 */
export function generateCodexConfig(config: HybridConfig): object {
  const result: Record<string, unknown> = {
    apiProvider: config.apiProvider || 'mroute',
  };

  if (config.apiKey) {
    result.apiKey = config.apiKey;
  }

  if (config.baseUrl) {
    result.baseUrl = config.baseUrl;
  }

  if (config.model) {
    result.model = config.model;
  }

  if (config.customHeaders && Object.keys(config.customHeaders).length > 0) {
    result.customHeaders = config.customHeaders;
  }

  return result;
}

/**
 * Generate config for Kimi (Moonshot) CLI
 *
 * Kimi CLI config format:
 * {
 *   apiKey: string,
 *   baseUrl: string,
 *   model: string,
 *   customHeaders?: Record<string, string>
 * }
 *
 * Note: Kimi uses apiKey/baseUrl directly rather than apiProvider
 */
export function generateKimiConfig(config: HybridConfig): object {
  const result: Record<string, unknown> = {};

  if (config.apiKey) {
    result.apiKey = config.apiKey;
  }

  if (config.baseUrl) {
    result.baseUrl = config.baseUrl;
  }

  if (config.model) {
    result.model = config.model;
  }

  if (config.customHeaders && Object.keys(config.customHeaders).length > 0) {
    result.customHeaders = config.customHeaders;
  }

  return result;
}

/**
 * Generate config for MiniMax CLI
 *
 * MiniMax CLI config format:
 * {
 *   apiKey: string,
 *   baseUrl: string,
 *   model: string,
 *   customHeaders?: Record<string, string>
 * }
 *
 * Note: MiniMax uses apiKey/baseUrl directly rather than apiProvider
 */
export function generateMinimaxConfig(config: HybridConfig): object {
  const result: Record<string, unknown> = {};

  if (config.apiKey) {
    result.apiKey = config.apiKey;
  }

  if (config.baseUrl) {
    result.baseUrl = config.baseUrl;
  }

  if (config.model) {
    result.model = config.model;
  }

  if (config.customHeaders && Object.keys(config.customHeaders).length > 0) {
    result.customHeaders = config.customHeaders;
  }

  return result;
}

/**
 * Generate config for Google Gemini CLI
 *
 * Gemini CLI config format:
 * {
 *   apiKey: string,
 *   model: string
 * }
 *
 * Note: Gemini doesn't support custom baseUrl in standard config
 */
export function generateGeminiConfig(config: HybridConfig): object {
  const result: Record<string, unknown> = {};

  if (config.apiKey) {
    result.apiKey = config.apiKey;
  }

  if (config.model) {
    result.model = config.model;
  }

  // Gemini doesn't support custom baseUrl in standard config
  // but we include customHeaders if provided
  if (config.customHeaders && Object.keys(config.customHeaders).length > 0) {
    result.customHeaders = config.customHeaders;
  }

  return result;
}

/**
 * Generate generic config for unknown CLIs
 * Uses a common format that works with most OpenAI-compatible endpoints
 */
export function generateGenericConfig(config: HybridConfig): object {
  const result: Record<string, unknown> = {};

  if (config.apiProvider) {
    result.apiProvider = config.apiProvider;
  }

  if (config.apiKey) {
    result.apiKey = config.apiKey;
  }

  if (config.baseUrl) {
    result.baseUrl = config.baseUrl;
  }

  if (config.model) {
    result.model = config.model;
  }

  if (config.customHeaders && Object.keys(config.customHeaders).length > 0) {
    result.customHeaders = config.customHeaders;
  }

  return result;
}

// ============================================
// Utility Functions
// ============================================

/**
 * Check if a CLI supports hybrid mode configuration
 *
 * @param cli - CLI name to check
 * @returns True if hybrid mode is supported
 */
export function supportsHybridConfig(cli: string): boolean {
  const tool = getCLITool(cli);
  if (!tool) return false;
  return tool.supportsModes.includes('hybrid');
}

/**
 * Get the appropriate config generator for a CLI
 *
 * @param cli - CLI name
 * @returns Config generator function or generic fallback
 */
export function getConfigGenerator(
  cli: string
): (config: HybridConfig) => object {
  switch (cli.toLowerCase()) {
    case 'claude':
      return generateClaudeConfig;
    case 'codex':
      return generateCodexConfig;
    case 'kimi':
      return generateKimiConfig;
    case 'minimax':
      return generateMinimaxConfig;
    case 'gemini':
      return generateGeminiConfig;
    default:
      return generateGenericConfig;
  }
}

/**
 * Generate config without writing to file
 * Useful for previewing or dry-run operations
 *
 * @param cli - CLI name
 * @param config - Hybrid configuration
 * @returns Generated config object
 */
export function previewHybridConfig(cli: string, config: HybridConfig): object {
  const generator = getConfigGenerator(cli);
  return generator(config);
}

/**
 * Get the expected config file path for a CLI
 *
 * @param cli - CLI name
 * @returns Resolved config path or undefined
 */
export function getCLIConfigPath(cli: string): string | undefined {
  return getConfigPath(cli);
}

// Default export
export default HybridConfigAgent;
