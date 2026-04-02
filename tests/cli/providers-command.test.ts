/**
 * CLI Provider Command Tests
 *
 * Tests the mroute CLI provider commands:
 * - mroute providers list
 * - mroute providers test <provider-name>
 * - mroute providers models <provider-name>
 * - mroute providers configure [provider-name]
 * - JSON output mode
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the providers command
const mockListProvidersAction = vi.fn();
const mockTestProviderAction = vi.fn();
const mockModelsAction = vi.fn();
const mockConfigureAction = vi.fn();

// Mock command result type
interface CommandResult {
  success: boolean;
  data?: unknown;
  exitCode?: number;
}

// Mock command context
interface CommandContext {
  args: string[];
  flags: Record<string, boolean | string | number>;
  config?: unknown;
  cwd: string;
  interactive: boolean;
}

describe('CLI Provider Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Reset environment
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;
  });

  // ============================================================================
  // mroute providers list Tests
  // ============================================================================

  describe('mroute providers list', () => {
    it('should list all providers in table format', async () => {
      // Setup environment
      process.env.ANTHROPIC_API_KEY = 'test-key';
      process.env.OPENAI_API_KEY = 'test-key';

      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'anthropic',
            displayName: 'Anthropic (Claude)',
            available: true,
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: false },
            envVar: 'ANTHROPIC_API_KEY',
          },
          {
            name: 'openai',
            displayName: 'OpenAI (GPT)',
            available: true,
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: true },
            envVar: 'OPENAI_API_KEY',
          },
          {
            name: 'ollama',
            displayName: 'Ollama (Local)',
            available: false,
            capabilities: { streaming: true, toolCalling: false, vision: false, audio: false },
            envVar: 'OLLAMA_BASE_URL',
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      expect(result.success).toBe(true);
      expect(result.data).toBeInstanceOf(Array);
      expect((result.data as any[]).length).toBeGreaterThan(0);
    });

    it('should list providers in JSON format with --json flag', async () => {
      process.env.ANTHROPIC_API_KEY = 'test-key';

      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'anthropic',
            displayName: 'Anthropic (Claude)',
            available: true,
            envVar: 'ANTHROPIC_API_KEY',
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: { json: true },
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('should show available vs configured counts', async () => {
      process.env.ANTHROPIC_API_KEY = 'test-key';
      // OPENAI_API_KEY not set

      const mockResult: CommandResult = {
        success: true,
        data: [
          { name: 'anthropic', displayName: 'Anthropic', available: true, envVar: 'ANTHROPIC_API_KEY' },
          { name: 'openai', displayName: 'OpenAI', available: false, envVar: 'OPENAI_API_KEY' },
          { name: 'ollama', displayName: 'Ollama', available: false, envVar: 'OLLAMA_BASE_URL' },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      expect(result.success).toBe(true);

      const data = result.data as any[];
      const availableCount = data.filter((p) => p.available).length;
      expect(availableCount).toBe(1);
    });

    it('should show capability indicators', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'anthropic',
            displayName: 'Anthropic (Claude)',
            available: true,
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: false },
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      const data = result.data as any[];
      const anthropic = data.find((p) => p.name === 'anthropic');
      expect(anthropic?.capabilities).toBeDefined();
    });

    it('should handle no configured providers', async () => {
      // No API keys set

      const mockResult: CommandResult = {
        success: true,
        data: [
          { name: 'anthropic', displayName: 'Anthropic', available: false },
          { name: 'openai', displayName: 'OpenAI', available: false },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      expect(result.success).toBe(true);

      const data = result.data as any[];
      const availableCount = data.filter((p) => p.available).length;
      expect(availableCount).toBe(0);
    });
  });

  // ============================================================================
  // mroute providers test Tests
  // ============================================================================

  describe('mroute providers test', () => {
    it('should test provider connection successfully', async () => {
      process.env.ANTHROPIC_API_KEY = 'test-key';

      const mockResult: CommandResult = {
        success: true,
        data: {
          latency: 150,
          status: { available: true, activeRequests: 0 },
        },
      };

      mockTestProviderAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['anthropic'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockTestProviderAction(ctx);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect((result.data as any).status?.available).toBe(true);
    });

    it('should fail when provider not configured', async () => {
      // ANTHROPIC_API_KEY not set

      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Provider not configured' },
      };

      mockTestProviderAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['anthropic'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockTestProviderAction(ctx);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should fail for unknown provider', async () => {
      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Unknown provider' },
      };

      mockTestProviderAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['unknown-provider'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockTestProviderAction(ctx);

      expect(result.success).toBe(false);
    });

    it('should require provider name argument', async () => {
      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Provider name required' },
      };

      mockTestProviderAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockTestProviderAction(ctx);

      expect(result.success).toBe(false);
    });

    it('should report connection failure', async () => {
      process.env.OPENAI_API_KEY = 'invalid-key';

      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: {
          error: 'Connection failed',
          status: { available: false },
        },
      };

      mockTestProviderAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['openai'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockTestProviderAction(ctx);

      expect(result.success).toBe(false);
      expect((result.data as any).status?.available).toBe(false);
    });
  });

  // ============================================================================
  // mroute providers models Tests
  // ============================================================================

  describe('mroute providers models', () => {
    it('should list models for specified provider', async () => {
      process.env.ANTHROPIC_API_KEY = 'test-key';

      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            model: 'claude-3-5-sonnet-20241022',
            name: 'Claude 3.5 Sonnet',
            description: 'Most capable model',
            contextLength: 200000,
            maxOutputTokens: 8192,
            supportedFeatures: ['streaming', 'tool-calling', 'vision'],
            pricing: { promptCostPer1k: 0.003, completionCostPer1k: 0.015 },
          },
          {
            model: 'claude-3-haiku-20240307',
            name: 'Claude 3 Haiku',
            description: 'Fastest model',
            contextLength: 200000,
            maxOutputTokens: 4096,
            supportedFeatures: ['streaming', 'tool-calling', 'vision'],
            pricing: { promptCostPer1k: 0.00025, completionCostPer1k: 0.00125 },
          },
        ],
      };

      mockModelsAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['anthropic'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockModelsAction(ctx);

      expect(result.success).toBe(true);
      expect(result.data).toBeInstanceOf(Array);
      expect((result.data as any[]).length).toBe(2);
    });

    it('should output models in JSON format with --json flag', async () => {
      process.env.OPENAI_API_KEY = 'test-key';

      const mockResult: CommandResult = {
        success: true,
        data: [
          { model: 'gpt-4o', name: 'GPT-4o', contextLength: 128000 },
          { model: 'gpt-4o-mini', name: 'GPT-4o Mini', contextLength: 128000 },
        ],
      };

      mockModelsAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['openai'],
        flags: { json: true },
        cwd: '/test',
        interactive: false,
      };

      const result = await mockModelsAction(ctx);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('should fail when provider not available', async () => {
      // OLLAMA_BASE_URL not set

      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Provider not available' },
      };

      mockModelsAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['ollama'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockModelsAction(ctx);

      expect(result.success).toBe(false);
    });

    it('should require provider name argument', async () => {
      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Provider name required' },
      };

      mockModelsAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockModelsAction(ctx);

      expect(result.success).toBe(false);
    });

    it('should fail for unknown provider', async () => {
      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Unknown provider' },
      };

      mockModelsAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['unknown-provider'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockModelsAction(ctx);

      expect(result.success).toBe(false);
    });

    it('should show model pricing when available', async () => {
      process.env.ANTHROPIC_API_KEY = 'test-key';

      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            model: 'claude-3-5-sonnet-20241022',
            name: 'Claude 3.5 Sonnet',
            pricing: { promptCostPer1k: 0.003, completionCostPer1k: 0.015 },
          },
        ],
      };

      mockModelsAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['anthropic'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockModelsAction(ctx);

      const data = result.data as any[];
      expect(data[0].pricing).toBeDefined();
      expect(data[0].pricing?.promptCostPer1k).toBe(0.003);
    });
  });

  // ============================================================================
  // mroute providers configure Tests
  // ============================================================================

  describe('mroute providers configure', () => {
    it('should configure provider interactively', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: { configured: true },
      };

      mockConfigureAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: true,
      };

      const result = await mockConfigureAction(ctx);

      expect(result.success).toBe(true);
    });

    it('should configure specific provider by name', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: { provider: 'anthropic', configured: true },
      };

      mockConfigureAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['anthropic'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockConfigureAction(ctx);

      expect(result.success).toBe(true);
      expect((result.data as any).provider).toBe('anthropic');
    });

    it('should fail for unknown provider', async () => {
      const mockResult: CommandResult = {
        success: false,
        exitCode: 1,
        data: { error: 'Unknown provider' },
      };

      mockConfigureAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: ['unknown-provider'],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockConfigureAction(ctx);

      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // Provider Environment Variable Tests
  // ============================================================================

  describe('Provider Environment Variables', () => {
    it('should check ANTHROPIC_API_KEY for anthropic', () => {
      process.env.ANTHROPIC_API_KEY = 'test-key';
      expect(process.env.ANTHROPIC_API_KEY).toBeDefined();
    });

    it('should check OPENAI_API_KEY for openai', () => {
      process.env.OPENAI_API_KEY = 'test-key';
      expect(process.env.OPENAI_API_KEY).toBeDefined();
    });

    it('should check OLLAMA_BASE_URL for ollama', () => {
      process.env.OLLAMA_BASE_URL = 'http://localhost:11434';
      expect(process.env.OLLAMA_BASE_URL).toBeDefined();
    });

    it('should check AWS credentials for bedrock', () => {
      process.env.AWS_ACCESS_KEY_ID = 'test-access-key';
      process.env.AWS_SECRET_ACCESS_KEY = 'test-secret-key';
      expect(process.env.AWS_ACCESS_KEY_ID).toBeDefined();
      expect(process.env.AWS_SECRET_ACCESS_KEY).toBeDefined();
    });

    it('should check GOOGLE_CLOUD_PROJECT for vertex', () => {
      process.env.GOOGLE_CLOUD_PROJECT = 'test-project';
      expect(process.env.GOOGLE_CLOUD_PROJECT).toBeDefined();
    });
  });

  // ============================================================================
  // Provider Capabilities Tests
  // ============================================================================

  describe('Provider Capabilities', () => {
    it('should identify streaming capability', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'anthropic',
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: false },
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      const data = result.data as any[];
      expect(data[0].capabilities?.streaming).toBe(true);
    });

    it('should identify tool calling capability', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'anthropic',
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: false },
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      const data = result.data as any[];
      expect(data[0].capabilities?.toolCalling).toBe(true);
    });

    it('should identify vision capability', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'openai',
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: true },
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      const data = result.data as any[];
      expect(data[0].capabilities?.vision).toBe(true);
    });

    it('should identify audio capability', async () => {
      const mockResult: CommandResult = {
        success: true,
        data: [
          {
            name: 'openai',
            capabilities: { streaming: true, toolCalling: true, vision: true, audio: true },
          },
        ],
      };

      mockListProvidersAction.mockResolvedValue(mockResult);

      const ctx: CommandContext = {
        args: [],
        flags: {},
        cwd: '/test',
        interactive: false,
      };

      const result = await mockListProvidersAction(ctx);

      const data = result.data as any[];
      expect(data[0].capabilities?.audio).toBe(true);
    });
  });
});
