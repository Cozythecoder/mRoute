/**
 * mRoute CLI - Enhanced Providers Command
 * Full provider management including configuration, testing, and model listing
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { input, password, select, confirm } from '../prompt.js';

interface ProviderInfo {
  name: string;
  displayName: string;
  models: string[];
  requiresKey: boolean;
  requiresUrl: boolean;
  envVar: string;
  enabled: boolean;
  available: boolean;
  capabilities: {
    streaming: boolean;
    toolCalling: boolean;
    vision: boolean;
    audio: boolean;
  };
}

interface ProviderConfig {
  apiKey?: string;
  apiUrl?: string;
  model?: string;
  options?: Record<string, unknown>;
  capabilities?: ProviderInfo['capabilities'];
}

// Provider definitions
const PROVIDERS: ProviderInfo[] = [
  {
    name: 'anthropic',
    displayName: 'Anthropic (Claude)',
    models: ['claude-3-5-sonnet-20241022', 'claude-3-opus-20240229', 'claude-3-haiku-20240307'],
    requiresKey: true,
    requiresUrl: false,
    envVar: 'ANTHROPIC_API_KEY',
    enabled: true,
    available: !!process.env.ANTHROPIC_API_KEY,
    capabilities: { streaming: true, toolCalling: true, vision: true, audio: false },
  },
  {
    name: 'openai',
    displayName: 'OpenAI (GPT)',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
    requiresKey: true,
    requiresUrl: false,
    envVar: 'OPENAI_API_KEY',
    enabled: true,
    available: !!process.env.OPENAI_API_KEY,
    capabilities: { streaming: true, toolCalling: true, vision: true, audio: true },
  },
  {
    name: 'ollama',
    displayName: 'Ollama (Local)',
    models: ['llama3.2', 'llama3.1', 'mistral', 'codellama', 'phi-4'],
    requiresKey: false,
    requiresUrl: true,
    envVar: 'OLLAMA_BASE_URL',
    enabled: true,
    available: !!process.env.OLLAMA_BASE_URL,
    capabilities: { streaming: true, toolCalling: false, vision: false, audio: false },
  },
  {
    name: 'bedrock',
    displayName: 'AWS Bedrock',
    models: [
      'anthropic.claude-3-5-sonnet-20241022-v2:0',
      'anthropic.claude-3-opus-20240229-v1:0',
      'anthropic.claude-3-haiku-20240307-v1:0',
      'meta.llama3-70b-instruct-v1:0',
      'meta.llama3-8b-instruct-v1:0',
    ],
    requiresKey: false,
    requiresUrl: false,
    envVar: 'AWS_ACCESS_KEY_ID',
    enabled: false,
    available: !!(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY),
    capabilities: { streaming: true, toolCalling: true, vision: true, audio: false },
  },
  {
    name: 'vertex',
    displayName: 'Google Vertex AI',
    models: ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash'],
    requiresKey: false,
    requiresUrl: false,
    envVar: 'GOOGLE_CLOUD_PROJECT',
    enabled: false,
    available: !!process.env.GOOGLE_CLOUD_PROJECT,
    capabilities: { streaming: true, toolCalling: true, vision: true, audio: true },
  },
  {
    name: 'custom',
    displayName: 'Custom Provider',
    models: ['custom-model'],
    requiresKey: true,
    requiresUrl: true,
    envVar: 'CUSTOM_API_KEY',
    enabled: false,
    available: false,
    capabilities: { streaming: true, toolCalling: true, vision: false, audio: false },
  },
];

// Configuration storage (in-memory, could be persisted)
const providerConfigs = new Map<string, ProviderConfig>();

// =============================================================================
// List Providers
// =============================================================================

async function listProvidersAction(ctx: CommandContext): Promise<CommandResult> {
  const providers = getProviderStatuses();

  if (ctx.flags.json) {
    return { success: true, data: providers };
  }

  output.writeln();
  output.writeln(output.bold('Configured Providers:'));
  output.writeln();

  output.printTable({
    columns: [
      { key: 'name', header: 'Provider' },
      { key: 'status', header: 'Status' },
      { key: 'capabilities', header: 'Capabilities' },
      { key: 'env', header: 'Environment' },
    ],
    data: providers.map(p => ({
      name: p.displayName,
      status: formatStatus(p),
      capabilities: formatCapabilities(p.capabilities),
      env: output.dim(p.envVar),
    })),
  });

  const available = providers.filter(p => p.available).length;
  output.writeln();
  output.printInfo(`${available}/${providers.length} providers available`);
  output.printInfo(`Run ${output.highlight('mroute providers test <name>')} to test connectivity`);
  output.printInfo(`Run ${output.highlight('mroute providers models <name>')} to list models`);

  return { success: true };
}

// =============================================================================
// Test Provider
// =============================================================================

async function testProviderAction(ctx: CommandContext): Promise<CommandResult> {
  const providerName = ctx.args[0];

  if (!providerName) {
    output.printError('Provider name required');
    output.printInfo('Usage: mroute providers test <provider-name>');
    return { success: false, exitCode: 1 };
  }

  const provider = PROVIDERS.find(p => p.name === providerName);

  if (!provider) {
    output.printError(`Unknown provider: ${providerName}`);
    output.printInfo(`Available: ${PROVIDERS.map(p => p.name).join(', ')}`);
    return { success: false, exitCode: 1 };
  }

  // Check if provider is configured
  if (!provider.available) {
    output.printWarning(`${provider.displayName} is not configured`);
    if (provider.requiresKey) {
      output.printInfo(`Set ${output.highlight(provider.envVar)} environment variable`);
    }
    if (provider.requiresUrl) {
      output.printInfo(`Set ${output.highlight(provider.envVar)} environment variable`);
    }
    return { success: false, exitCode: 1 };
  }

  // Run test
  const startTime = Date.now();
  output.writeln();
  output.writeln(`Testing ${output.bold(provider.displayName)}...`);

  try {
    // Dynamic import to avoid loading heavy deps if not needed
    const { MRoute } = await import('mroute');

    const client = new MRoute();
    await client.initialize();

    const manager = client.getManager();
    const p = manager.getProvider(providerName as any);

    if (!p) {
      output.printError(`${provider.displayName} not found in provider manager`);
      return { success: false, exitCode: 1 };
    }

    output.writeln(output.dim('Performing health check...'));
    const health = await p.healthCheck();
    const latency = Date.now() - startTime;

    if (health.healthy) {
      output.printSuccess(`Connection successful (${latency}ms)`);
      const status = p.getStatus();
      output.printInfo(`Status: ${status.available ? 'Available' : 'Unavailable'}`);
      output.printInfo(`Active requests: ${status.activeRequests}`);
      return { success: true, data: { latency, status } };
    } else {
      output.printError(`Health check failed: ${health.error || 'Unknown error'}`);
      return { success: false, exitCode: 1 };
    }
  } catch (error) {
    output.printError(`Test failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// List Models
// =============================================================================

async function modelsAction(ctx: CommandContext): Promise<CommandResult> {
  const providerName = ctx.args[0];

  if (!providerName) {
    output.printError('Provider name required');
    output.printInfo('Usage: mroute providers models <provider-name>');
    return { success: false, exitCode: 1 };
  }

  const provider = PROVIDERS.find(p => p.name === providerName);

  if (!provider) {
    output.printError(`Unknown provider: ${providerName}`);
    return { success: false, exitCode: 1 };
  }

  try {
    const { MRoute } = await import('mroute');
    const client = new MRoute();
    await client.initialize();

    const manager = client.getManager();
    const p = manager.getProvider(providerName as any);

    if (!p) {
      output.printWarning(`${provider.displayName} is not available`);
      return { success: false, exitCode: 1 };
    }

    output.writeln();
    output.writeln(output.bold(`${provider.displayName} Models:`));
    output.writeln();

    const models = await p.listModels();

    if (ctx.flags.json) {
      const detailedModels = await Promise.all(
        models.map(async (m) => {
          try {
            return await p.getModelInfo(m);
          } catch {
            return { model: m, name: m, description: '', contextLength: 4096, maxOutputTokens: 4096, supportedFeatures: [] };
          }
        })
      );
      return { success: true, data: detailedModels };
    }

    // Interactive selection if not --json
    if (ctx.interactive && !ctx.flags.json) {
      const options = models.map(m => ({ value: m, label: m }));
      const selected = await select({ message: 'Select a model:', options });

      if (selected) {
        const info = await p.getModelInfo(selected);
        output.writeln();
        output.writeln(output.bold('Model Information:'));
        output.writeln(`  Name: ${info.name}`);
        output.writeln(`  Context: ${info.contextLength.toLocaleString()} tokens`);
        output.writeln(`  Features: ${info.supportedFeatures.join(', ')}`);
        if (info.pricing) {
          output.writeln(`  Pricing: $${info.pricing.promptCostPer1k}/1K prompt, $${info.pricing.completionCostPer1k}/1K completion`);
        }
      }
    } else {
      // Simple list output
      for (const model of models) {
        output.writeln(`  ${output.highlight(model)}`);
      }
      output.writeln();
      output.printInfo(`${models.length} models available`);
    }

    return { success: true };
  } catch (error) {
    output.printError(`Failed to list models: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Configure Provider
// =============================================================================

async function configureAction(ctx: CommandContext): Promise<CommandResult> {
  const providerName = ctx.args[0];

  if (!providerName) {
    // Interactive configuration
    return await interactiveConfigure(ctx);
  }

  const provider = PROVIDERS.find(p => p.name === providerName);
  if (!provider) {
    output.printError(`Unknown provider: ${providerName}`);
    return { success: false, exitCode: 1 };
  }

  return await configureProvider(provider, ctx);
}

async function interactiveConfigure(ctx: CommandContext): Promise<CommandResult> {
  const available = PROVIDERS.filter(p => !p.available);

  if (available.length === 0) {
    output.printSuccess('All providers are already configured!');
    return { success: true };
  }

  const options = available.map(p => ({
    value: p.name,
    label: `${p.displayName} (${p.envVar})`,
  }));

  const selected = await select({ message: 'Select a provider to configure:', options });

  if (!selected) {
    return { success: false, exitCode: 1 };
  }

  const provider = PROVIDERS.find(p => p.name === selected)!;
  return await configureProvider(provider, ctx);
}

async function configureProvider(provider: ProviderInfo, ctx: CommandContext): Promise<CommandResult> {
  output.writeln();
  output.writeln(output.bold(`Configure ${provider.displayName}`));
  output.writeln();

  const config: ProviderConfig = {};

  // Get API key if needed
  if (provider.requiresKey && !process.env[provider.envVar]) {
    const key = await password({ message: `Enter ${provider.envVar}:` });
    if (key) {
      config.apiKey = key;
    }
  }

  // Get API URL if needed
  if (provider.requiresUrl && !process.env[provider.envVar]) {
    const url = await input({ message: `Enter ${provider.envVar}:`, default: provider.name === 'ollama' ? 'http://localhost:11434' : undefined });
    if (url) {
      config.apiUrl = url;
    }
  }

  // Provider-specific configuration
  if (provider.name === 'bedrock') {
    output.writeln();
    output.writeln(output.bold('AWS Credentials:'));

    const accessKeyId = await input({ message: 'AWS Access Key ID:', default: process.env.AWS_ACCESS_KEY_ID });
    const secretAccessKey = await password({ message: 'AWS Secret Access Key:' });
    const region = await input({ message: 'AWS Region:', default: process.env.AWS_REGION || 'us-east-1' });

    config.options = {
      accessKeyId,
      secretAccessKey,
      region,
      ...(process.env.AWS_SESSION_TOKEN && { sessionToken: process.env.AWS_SESSION_TOKEN }),
    };
  }

  if (provider.name === 'vertex') {
    output.writeln();
    output.writeln(output.bold('Google Cloud Configuration:'));

    const projectId = await input({ message: 'Project ID:', default: process.env.GOOGLE_CLOUD_PROJECT });
    const location = await input({ message: 'Location:', default: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1' });

    config.options = {
      projectId,
      location,
    };
  }

  // Store configuration
  providerConfigs.set(provider.name, config);

  output.writeln();
  output.printSuccess(`${provider.displayName} configured`);

  // Test the configuration
  if (await confirm({ message: 'Test the configuration now?', default: true })) {
    return await testProviderAction({ ...ctx, args: [provider.name] });
  }

  return { success: true };
}

// =============================================================================
// Add Provider
// =============================================================================

async function addAction(ctx: CommandContext): Promise<CommandResult> {
  output.writeln();
  output.writeln(output.bold('Add New Provider'));
  output.writeln();

  const type = await select({ message: 'Provider type:', options: [
    { value: 'anthropic', label: 'Anthropic (Claude)' },
    { value: 'openai', label: 'OpenAI (GPT)' },
    { value: 'ollama', label: 'Ollama (Local)' },
    { value: 'bedrock', label: 'AWS Bedrock' },
    { value: 'vertex', label: 'Google Vertex AI' },
    { value: 'custom', label: 'Custom Provider' },
  ]});

  if (!type) {
    return { success: false, exitCode: 1 };
  }

  const provider = PROVIDERS.find(p => p.name === type);
  if (!provider) {
    return await addCustomProvider(ctx);
  }

  return await configureProvider(provider, ctx);
}

async function addCustomProvider(ctx: CommandContext): Promise<CommandResult> {
  output.writeln();
  output.writeln(output.bold('Add Custom Provider'));
  output.writeln();

  const name = await input({ message: 'Provider name (lowercase, no spaces):' });
  if (!name) {
    output.printError('Provider name is required');
    return { success: false, exitCode: 1 };
  }

  const displayName = await input({ message: 'Display name:', default: name });
  const apiUrl = await input({ message: 'API URL:' });

  const authType = await select({ message: 'Authentication:', options: [
    { value: 'apiKey', label: 'API Key' },
    { value: 'bearer', label: 'Bearer Token' },
    { value: 'header', label: 'Custom Header' },
    { value: 'none', label: 'No Authentication' },
  ]});

  const apiKey = authType && authType !== 'none' ? await password({ message: 'API Key/Token:' }) : undefined;

  const capabilities = {
    streaming: await confirm({ message: 'Supports streaming?', default: true }),
    toolCalling: await confirm({ message: 'Supports tool calling?', default: false }),
    vision: await confirm({ message: 'Supports vision?', default: false }),
    audio: await confirm({ message: 'Supports audio?', default: false }),
  };

  // Store custom provider
  const customProvider: ProviderInfo = {
    name,
    displayName: displayName || name,
    models: ['custom-model'],
    requiresKey: !!apiKey,
    requiresUrl: true,
    envVar: `${name.toUpperCase()}_API_KEY`,
    enabled: true,
    available: true,
    capabilities,
  };

  PROVIDERS.push(customProvider);
  providerConfigs.set(name, { apiUrl, apiKey, capabilities });

  output.printSuccess(`Custom provider ${displayName || name} added`);

  if (await confirm({ message: 'Test the provider now?', default: true })) {
    return await testProviderAction({ ...ctx, args: [name] });
  }

  return { success: true };
}

// =============================================================================
// Remove Provider
// =============================================================================

async function removeAction(ctx: CommandContext): Promise<CommandResult> {
  const providerName = ctx.args[0];

  if (!providerName) {
    output.printError('Provider name required');
    output.printInfo('Usage: mroute providers remove <provider-name>');
    return { success: false, exitCode: 1 };
  }

  const provider = PROVIDERS.find(p => p.name === providerName);

  if (!provider) {
    output.printError(`Unknown provider: ${providerName}`);
    return { success: false, exitCode: 1 };
  }

  // Check if it's a built-in provider
  if (['anthropic', 'openai', 'ollama', 'bedrock', 'vertex'].includes(providerName)) {
    output.printWarning(`${provider.displayName} is a built-in provider`);
    output.printInfo(`To disable it, unset the ${provider.envVar} environment variable`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.yes || await confirm({ message: `Remove ${provider.displayName}?`, default: false })) {
    // Remove from configs
    providerConfigs.delete(providerName);

    // Remove from PROVIDERS array
    const index = PROVIDERS.findIndex(p => p.name === providerName);
    if (index > -1) {
      PROVIDERS.splice(index, 1);
    }

    output.printSuccess(`${provider.displayName} removed`);
    return { success: true };
  }

  return { success: false };
}

// =============================================================================
// Main Providers Action
// =============================================================================

async function providersAction(ctx: CommandContext): Promise<CommandResult> {
  const providers = getProviderStatuses();
  const available = providers.filter(p => p.available).length;

  output.writeln();
  output.printInfo(`${available}/${providers.length} providers available`);
  output.writeln();

  const configured = providers.filter(p => p.available);
  if (configured.length > 0) {
    output.writeln(output.bold('Available providers:'));
    for (const p of configured) {
      output.writeln(`  ${output.success('●')} ${p.displayName}`);
    }
  }

  const unconfigured = providers.filter(p => !p.available);
  if (unconfigured.length > 0) {
    output.writeln();
    output.writeln(output.bold('Unconfigured providers:'));
    for (const p of unconfigured) {
      output.writeln(`  ${output.dim('○')} ${p.displayName} ${output.dim(`(${p.envVar})`)}`);
    }
  }

  output.writeln();
  output.printInfo(`Run ${output.highlight('mroute providers list')} for full details`);
  output.printInfo(`Run ${output.highlight('mroute providers --help')} for available commands`);

  return { success: true };
}

// =============================================================================
// Helpers
// =============================================================================

function getProviderStatuses(): ProviderInfo[] {
  return PROVIDERS.map(p => {
    const config = providerConfigs.get(p.name);
    const isAvailable = p.available || !!(config?.apiKey || config?.apiUrl);

    return {
      ...p,
      available: isAvailable,
    };
  });
}

function formatStatus(p: ProviderInfo): string {
  if (p.available) return output.success('available');
  if (p.requiresKey) return output.warning('needs key');
  return output.dim('unavailable');
}

function formatCapabilities(caps: ProviderInfo['capabilities']): string {
  const features: string[] = [];
  if (caps.streaming) features.push('S');
  if (caps.toolCalling) features.push('T');
  if (caps.vision) features.push('V');
  if (caps.audio) features.push('A');
  return features.length > 0 ? output.dim(features.join('')) : output.dim('-');
}

// =============================================================================
// Command Definition
// =============================================================================

export const providersCommand: Command = {
  name: 'providers',
  description: 'Manage LLM providers',
  category: 'config',
  aliases: ['provider'],
  options: [
    { name: 'json', description: 'Output in JSON format', type: 'boolean' },
    { name: 'yes', description: 'Auto-confirm prompts', type: 'boolean', short: 'y' },
  ],
  subcommands: [
    {
      name: 'list',
      description: 'List all providers',
      aliases: ['ls'],
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: listProvidersAction,
    },
    {
      name: 'test',
      description: 'Test provider connectivity',
      action: testProviderAction,
    },
    {
      name: 'models',
      description: 'List provider models',
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: modelsAction,
    },
    {
      name: 'configure',
      description: 'Configure a provider',
      aliases: ['config'],
      action: configureAction,
    },
    {
      name: 'add',
      description: 'Add a new provider',
      action: addAction,
    },
    {
      name: 'remove',
      description: 'Remove a provider',
      aliases: ['rm', 'delete'],
      options: [
        { name: 'yes', description: 'Auto-confirm', type: 'boolean', short: 'y' },
      ],
      action: removeAction,
    },
  ],
  examples: [
    { command: 'mroute providers', description: 'Show provider overview' },
    { command: 'mroute providers list', description: 'List all providers' },
    { command: 'mroute providers test anthropic', description: 'Test Anthropic connection' },
    { command: 'mroute providers models openai', description: 'List OpenAI models' },
    { command: 'mroute providers configure', description: 'Interactive configuration' },
    { command: 'mroute providers add', description: 'Add a new provider' },
    { command: 'mroute providers remove custom --yes', description: 'Remove custom provider' },
  ],
  action: providersAction,
};
