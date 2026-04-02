/**
 * Provider Connection Manager
 * Handles real connections to providers in both API and CLI modes
 * Uses CLIBinaryManager for CLI binary management
 */

import { MRoute, type LLMProvider, type LLMProviderConfig } from 'mroute';
import {
  getCLIBinaryManager,
  CLI_BINARY_REGISTRY,
  type BinaryStatus,
  type HealthCheckResult,
  type CLIBinaryInfo,
} from './cli-manager';

// Connection modes
export type ConnectionMode = 'api' | 'cli' | 'hybrid';

// Provider configuration with connection mode
export interface ProviderConnectionConfig {
  name: string;
  displayName: string;
  mode: ConnectionMode;
  enabled: boolean;

  // API mode configuration
  apiKey?: string;
  baseUrl?: string;
  model?: string;

  // CLI mode configuration
  cliCommand?: string;
  cliPath?: string;

  // Hybrid mode configuration
  customApiProvider?: string;
  customApiKey?: string;
  customBaseUrl?: string;
  customModel?: string;

  // Status tracking
  status: 'online' | 'offline' | 'unknown';
  latency?: number;
  lastChecked?: string;
  error?: string;

  // Capabilities
  capabilities: {
    supportsStreaming: boolean;
    supportsToolCalling: boolean;
    supportsVision: boolean;
    supportsAudio: boolean;
  };
}

// Model information from provider
export interface ProviderModel {
  id: string;
  modelId: string;
  provider: string;
  name: string;
  description: string;
  contextLength: number;
  maxOutputTokens: number;
  supportedFeatures: string[];
  pricing?: {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  };
}

// In-memory provider configuration storage
const providerConfigs = new Map<string, ProviderConnectionConfig>();

// Provider to CLI mapping
const PROVIDER_CLI_MAP: Record<string, string> = {
  anthropic: 'claude',
  openai: 'codex',
  ollama: 'ollama',
};

// CLI to provider mapping
const CLI_PROVIDER_MAP: Record<string, string> = {
  claude: 'anthropic',
  codex: 'openai',
  ollama: 'ollama',
};

// Default provider metadata
const DEFAULT_PROVIDERS: Record<string, Partial<ProviderConnectionConfig>> = {
  anthropic: {
    displayName: 'Anthropic (Claude)',
    capabilities: {
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: true,
      supportsAudio: false,
    },
  },
  openai: {
    displayName: 'OpenAI (GPT/Codex)',
    capabilities: {
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: true,
      supportsAudio: true,
    },
  },
  ollama: {
    displayName: 'Ollama (Local)',
    capabilities: {
      supportsStreaming: true,
      supportsToolCalling: false,
      supportsVision: false,
      supportsAudio: false,
    },
  },
  fireworks: {
    displayName: 'Fireworks AI',
    capabilities: {
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: false,
      supportsAudio: false,
    },
  },
  kimi: {
    displayName: 'Kimi (Moonshot)',
    capabilities: {
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: false,
      supportsAudio: false,
    },
  },
  custom: {
    displayName: 'Custom Provider',
    capabilities: {
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: false,
      supportsAudio: false,
    },
  },
};

/**
 * Get CLI binary manager instance
 */
function getBinaryManager() {
  return getCLIBinaryManager();
}

/**
 * Get provider configuration
 */
export function getProviderConfig(name: string): ProviderConnectionConfig | undefined {
  return providerConfigs.get(name);
}

/**
 * Set provider configuration
 */
export function setProviderConfig(name: string, config: ProviderConnectionConfig): void {
  providerConfigs.set(name, config);
}

/**
 * Get all provider configurations
 */
export function getAllProviderConfigs(): ProviderConnectionConfig[] {
  return Array.from(providerConfigs.values());
}

/**
 * Create an MRoute client for a provider
 */
async function createMRouteClient(
  name: string,
  config: ProviderConnectionConfig
): Promise<MRoute> {
  const providerConfig: LLMProviderConfig = {
    provider: name as LLMProvider,
    apiKey: config.apiKey,
    apiUrl: config.baseUrl,
    model: config.model,
    enableStreaming: config.capabilities.supportsStreaming,
  };

  const client = new MRoute({
    provider: {
      providers: [providerConfig],
      defaultProvider: name as LLMProvider,
    },
  });

  await client.initialize();
  return client;
}

/**
 * Test API mode connection
 */
async function testAPIConnection(
  name: string,
  config: ProviderConnectionConfig
): Promise<{
  success: boolean;
  latency: number;
  models?: string[];
  error?: string;
}> {
  const startTime = Date.now();

  try {
    const client = await createMRouteClient(name, config);
    const manager = client.getManager();
    const provider = manager.getProvider(name as LLMProvider);

    if (!provider) {
      return {
        success: false,
        latency: Date.now() - startTime,
        error: 'Provider not found in MRoute',
      };
    }

    // Run health check
    const healthResult = await provider.healthCheck();
    const latency = Date.now() - startTime;

    if (!healthResult.healthy) {
      return {
        success: false,
        latency,
        error: healthResult.error || 'Health check failed',
      };
    }

    // Get models if available
    let models: string[] = [];
    try {
      models = await provider.listModels();
    } catch {
      // Ignore model list errors
    }

    return { success: true, latency, models };
  } catch (error) {
    return {
      success: false,
      latency: Date.now() - startTime,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test CLI mode connection
 */
async function testCLIConnection(
  name: string,
  config: ProviderConnectionConfig
): Promise<{
  success: boolean;
  latency: number;
  version?: string;
  models?: string[];
  error?: string;
}> {
  const startTime = Date.now();
  const cliName = PROVIDER_CLI_MAP[name];

  if (!cliName) {
    return {
      success: false,
      latency: 0,
      error: `CLI mode not supported for ${name}`,
    };
  }

  const binaryManager = getBinaryManager();

  // Check if CLI is installed
  if (!binaryManager.isInstalled(cliName)) {
    return {
      success: false,
      latency: 0,
      error: `${cliName} CLI not installed`,
    };
  }

  // Get version
  const version = await binaryManager.getInstalledVersion(cliName);

  // Run health check
  const health = await binaryManager.healthCheck(cliName);

  // Get models for Ollama
  let models: string[] = [];
  if (name === 'ollama' && health.binaryWorks) {
    try {
      const { exec } = await import('node:child_process');
      const { promisify } = await import('node:util');
      const execAsync = promisify(exec);
      const { stdout } = await execAsync('ollama list', { timeout: 10000 });
      models = stdout
        .split('\n')
        .slice(1)
        .filter((line) => line.trim())
        .map((line) => line.split(/\s+/)[0])
        .filter(Boolean);
    } catch {
      // Ignore errors
    }
  }

  const latency = Date.now() - startTime;

  return {
    success: health.healthy,
    latency,
    version,
    models,
    error: health.issues.length > 0 ? health.issues.join(', ') : undefined,
  };
}

/**
 * Test hybrid mode connection
 */
async function testHybridConnection(
  name: string,
  config: ProviderConnectionConfig
): Promise<{
  success: boolean;
  latency: number;
  version?: string;
  error?: string;
}> {
  const startTime = Date.now();
  const cliName = PROVIDER_CLI_MAP[name];

  if (!cliName) {
    return {
      success: false,
      latency: 0,
      error: `Hybrid mode not supported for ${name}`,
    };
  }

  const binaryManager = getBinaryManager();

  // Check CLI is installed
  if (!binaryManager.isInstalled(cliName)) {
    return {
      success: false,
      latency: 0,
      error: `${cliName} CLI not installed`,
    };
  }

  const version = await binaryManager.getInstalledVersion(cliName);

  // Test the custom API endpoint
  if (config.customApiProvider && config.customBaseUrl) {
    try {
      const testUrl = `${config.customBaseUrl}/models`;
      const response = await fetch(testUrl, {
        headers: config.customApiKey
          ? { Authorization: `Bearer ${config.customApiKey}` }
          : {},
        signal: AbortSignal.timeout(10000),
      });

      const latency = Date.now() - startTime;

      if (!response.ok) {
        return {
          success: false,
          latency,
          version,
          error: `API returned ${response.status}`,
        };
      }

      return {
        success: true,
        latency,
        version,
      };
    } catch (error) {
      return {
        success: false,
        latency: Date.now() - startTime,
        version,
        error: `API connection failed: ${error}`,
      };
    }
  }

  return {
    success: true,
    latency: Date.now() - startTime,
    version,
    error: 'No custom API configured, CLI only',
  };
}

/**
 * Test provider connection based on its mode
 */
export async function testProviderConnection(
  name: string
): Promise<{
  success: boolean;
  latency: number;
  models?: string[];
  version?: string;
  error?: string;
}> {
  const config = providerConfigs.get(name);
  if (!config) {
    // Try to test with environment variables
    return testEnvProvider(name);
  }

  switch (config.mode) {
    case 'api':
      return testAPIConnection(name, config);
    case 'cli':
      return testCLIConnection(name, config);
    case 'hybrid':
      return testHybridConnection(name, config);
    default:
      return { success: false, latency: 0, error: 'Unknown connection mode' };
  }
}

/**
 * Test provider using environment variables
 */
async function testEnvProvider(
  name: string
): Promise<{
  success: boolean;
  latency: number;
  models?: string[];
  error?: string;
}> {
  const startTime = Date.now();

  try {
    const client = new MRoute();
    await client.initialize();
    const manager = client.getManager();
    const provider = manager.getProvider(name as LLMProvider);

    if (!provider) {
      return {
        success: false,
        latency: Date.now() - startTime,
        error: `Provider ${name} not configured`,
      };
    }

    const healthResult = await provider.healthCheck();
    const latency = Date.now() - startTime;

    let models: string[] = [];
    if (healthResult.healthy) {
      try {
        models = await provider.listModels();
      } catch {
        // Ignore
      }
    }

    return {
      success: healthResult.healthy,
      latency,
      models,
      error: healthResult.error,
    };
  } catch (error) {
    return {
      success: false,
      latency: Date.now() - startTime,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Fetch models from a provider
 */
export async function fetchProviderModels(
  name: string
): Promise<{
  models: ProviderModel[];
  error?: string;
}> {
  const config = providerConfigs.get(name);
  const startTime = Date.now();

  try {
    let modelIds: string[] = [];
    let provider: { getModelInfo?: (id: string) => Promise<ProviderModel> } | null = null;

    if (!config || config.mode === 'api') {
      // Use MRoute for API mode
      const client = config
        ? await createMRouteClient(name, config)
        : new MRoute();

      if (!config) await client.initialize();
      const manager = client.getManager();
      const mrouteProvider = manager.getProvider(name as LLMProvider);

      if (!mrouteProvider) {
        return { models: [], error: 'Provider not found' };
      }

      modelIds = await mrouteProvider.listModels();
      provider = mrouteProvider as unknown as typeof provider;
    } else if (config.mode === 'cli' && name === 'ollama') {
      // Use ollama CLI for model listing
      try {
        const { exec } = await import('node:child_process');
        const { promisify } = await import('node:util');
        const execAsync = promisify(exec);
        const { stdout } = await execAsync('ollama list', { timeout: 10000 });
        modelIds = stdout
          .split('\n')
          .slice(1)
          .filter((line) => line.trim())
          .map((line) => line.split(/\s+/)[0])
          .filter(Boolean);
      } catch {
        // Fallback to empty
      }
    } else if (config.mode === 'hybrid' && config.customBaseUrl) {
      // Fetch from custom API
      try {
        const response = await fetch(`${config.customBaseUrl}/models`, {
          headers: config.customApiKey
            ? { Authorization: `Bearer ${config.customApiKey}` }
            : {},
          signal: AbortSignal.timeout(10000),
        });

        if (response.ok) {
          const data = await response.json();
          modelIds =
            data.data?.map((m: { id: string }) => m.id) ||
            data.models?.map((m: { id: string }) => m.id) ||
            data.map((m: { id: string }) => m.id) ||
            [];
        }
      } catch {
        // Fallback
      }
    }

    // Get detailed info for each model
    const models: ProviderModel[] = await Promise.all(
      modelIds.map(async (modelId) => {
        try {
          if (provider?.getModelInfo) {
            const info = await provider.getModelInfo(modelId);
            return {
              id: `${name}/${modelId}`,
              modelId,
              provider: name,
              name: info.name || modelId,
              description: info.description || '',
              contextLength: info.contextLength || 4096,
              maxOutputTokens: info.maxOutputTokens || 4096,
              supportedFeatures: info.supportedFeatures || [],
              pricing: info.pricing,
            };
          }
        } catch {
          // Fall through to basic info
        }

        return {
          id: `${name}/${modelId}`,
          modelId,
          provider: name,
          name: modelId,
          description: '',
          contextLength: 4096,
          maxOutputTokens: 4096,
          supportedFeatures: [],
        };
      })
    );

    return { models };
  } catch (error) {
    return {
      models: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Install CLI for a provider
 */
export async function installProviderCLI(
  providerName: string,
  onProgress?: (progress: number, message: string) => void
): Promise<{ success: boolean; version?: string; path?: string; error?: string }> {
  const cliName = PROVIDER_CLI_MAP[providerName];
  if (!cliName) {
    return { success: false, error: `No CLI available for ${providerName}` };
  }

  const binaryManager = getBinaryManager();

  try {
    const result = await binaryManager.install(cliName, {
      onProgress: onProgress
        ? (progress) => onProgress(progress.progress, progress.message)
        : undefined,
    });

    return {
      success: result.success,
      version: result.version,
      path: result.path,
      error: result.error,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Update CLI for a provider
 */
export async function updateProviderCLI(
  providerName: string,
  onProgress?: (progress: number, message: string) => void
): Promise<{ success: boolean; version?: string; error?: string }> {
  const cliName = PROVIDER_CLI_MAP[providerName];
  if (!cliName) {
    return { success: false, error: `No CLI available for ${providerName}` };
  }

  const binaryManager = getBinaryManager();

  try {
    const result = await binaryManager.update(
      cliName,
      onProgress ? (progress) => onProgress(progress.progress, progress.message) : undefined
    );

    return {
      success: result.success,
      version: result.version,
      error: result.error,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Check CLI update for a provider
 */
export async function checkProviderCLIUpdate(
  providerName: string
): Promise<{
  updateAvailable: boolean;
  currentVersion?: string;
  latestVersion?: string;
  error?: string;
}> {
  const cliName = PROVIDER_CLI_MAP[providerName];
  if (!cliName) {
    return { updateAvailable: false, error: `No CLI available for ${providerName}` };
  }

  const binaryManager = getBinaryManager();

  try {
    const status = await binaryManager.getStatus(cliName, true);
    return {
      updateAvailable: status.updateAvailable,
      currentVersion: status.version,
      latestVersion: status.latestVersion,
    };
  } catch (error) {
    return {
      updateAvailable: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Get provider status
 */
export async function getProviderStatus(
  name: string
): Promise<{
  name: string;
  displayName: string;
  configured: boolean;
  enabled: boolean;
  available: boolean;
  mode?: ConnectionMode;
  latency?: number;
  error?: string;
  capabilities: ProviderConnectionConfig['capabilities'];
}> {
  const config = providerConfigs.get(name);
  const defaults = DEFAULT_PROVIDERS[name];

  if (!config) {
    // Check if available via environment
    const envResult = await testEnvProvider(name);

    return {
      name,
      displayName: defaults?.displayName || name,
      configured: envResult.success,
      enabled: envResult.success,
      available: envResult.success,
      latency: envResult.latency,
      error: envResult.error,
      capabilities: defaults?.capabilities || {
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsVision: false,
        supportsAudio: false,
      },
    };
  }

  const testResult = await testProviderConnection(name);

  return {
    name,
    displayName: config.displayName,
    configured: true,
    enabled: config.enabled,
    available: testResult.success,
    mode: config.mode,
    latency: testResult.latency,
    error: testResult.error,
    capabilities: config.capabilities,
  };
}

/**
 * Get all provider statuses
 */
export async function getAllProviderStatuses(): Promise<
  Array<{
    name: string;
    displayName: string;
    configured: boolean;
    enabled: boolean;
    available: boolean;
    mode?: ConnectionMode;
    latency?: number;
    error?: string;
    capabilities: ProviderConnectionConfig['capabilities'];
  }>
> {
  const allProviders = Object.keys(DEFAULT_PROVIDERS);

  const results = await Promise.all(
    allProviders.map(async (name) => {
      return getProviderStatus(name);
    })
  );

  return results;
}

/**
 * Get all CLI statuses
 */
export async function getAllCLIStatuses(): Promise<
  Array<{
    name: string;
    installed: boolean;
    version?: string;
    path?: string;
    updateAvailable?: boolean;
    latestVersion?: string;
    healthy?: boolean;
  }>
> {
  const binaryManager = getBinaryManager();
  const statuses = await binaryManager.getAllStatuses(true);

  return statuses.map((status) => ({
    name: status.name,
    installed: status.installed,
    version: status.version,
    path: status.path,
    updateAvailable: status.updateAvailable,
    latestVersion: status.latestVersion,
    healthy: status.healthy,
  }));
}

/**
 * Create provider configuration from request
 */
export function createProviderConfig(
  name: string,
  body: {
    mode: ConnectionMode;
    enabled?: boolean;
    apiKey?: string;
    baseUrl?: string;
    model?: string;
    cliCommand?: string;
    customApiProvider?: string;
    customApiKey?: string;
    customBaseUrl?: string;
    customModel?: string;
  }
): ProviderConnectionConfig {
  const defaults = DEFAULT_PROVIDERS[name];

  return {
    name,
    displayName: defaults?.displayName || name,
    mode: body.mode,
    enabled: body.enabled !== false,
    apiKey: body.apiKey,
    baseUrl: body.baseUrl,
    model: body.model,
    cliCommand: body.cliCommand,
    customApiProvider: body.customApiProvider,
    customApiKey: body.customApiKey,
    customBaseUrl: body.customBaseUrl,
    customModel: body.customModel,
    status: 'unknown',
    capabilities: defaults?.capabilities || {
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: false,
      supportsAudio: false,
    },
  };
}

/**
 * Run CLI health check
 */
export async function runCLIHealthCheck(
  cliName: string
): Promise<{
  healthy: boolean;
  version?: string;
  issues: string[];
  recommendations: string[];
}> {
  const binaryManager = getBinaryManager();
  const result = await binaryManager.healthCheck(cliName);

  return {
    healthy: result.healthy,
    version: result.version,
    issues: result.issues,
    recommendations: result.recommendations,
  };
}

/**
 * Save hybrid configuration
 */
export async function saveHybridConfig(
  providerName: string,
  config: {
    apiProvider: string;
    apiKey: string;
    baseUrl: string;
    model: string;
  }
): Promise<{ success: boolean; path?: string; error?: string }> {
  // Store hybrid config in provider config
  const existing = getProviderConfig(providerName);
  if (existing) {
    existing.customApiProvider = config.apiProvider;
    existing.customApiKey = config.apiKey;
    existing.customBaseUrl = config.baseUrl;
    existing.customModel = config.model;
    setProviderConfig(providerName, existing);
  }

  return {
    success: true,
    path: `config://providers/${providerName}`,
  };
}

// Re-exports
export { CLI_BINARY_REGISTRY };
export type { BinaryStatus, HealthCheckResult, CLIBinaryInfo };
