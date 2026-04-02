/**
 * Ollama Provider Tests
 *
 * Comprehensive tests for the Ollama local LLM provider implementation:
 * - Provider initialization with URL validation
 * - Health check (connection to local Ollama instance)
 * - Model listing from local API
 * - Chat completion with local models
 * - Streaming completion with NDJSON handling
 * - Error handling (connection errors, missing models)
 * - Model pulling and availability checks
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OllamaProvider } from '@mroute/core';
import type { LLMRequest, LLMTool } from '@mroute/core';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('OllamaProvider', () => {
  let provider: OllamaProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = new OllamaProvider({
      config: {
        provider: 'ollama',
        apiUrl: 'http://localhost:11434',
        model: 'llama3.2',
      },
    });
  });

  // ============================================================================
  // Initialization Tests
  // ============================================================================

  describe('Initialization', () => {
    it('should initialize with default localhost URL', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          models: [
            { name: 'llama3.2', model: 'llama3.2:latest' },
            { name: 'mistral', model: 'mistral:latest' },
          ],
        }),
      });

      await expect(provider.initialize()).resolves.not.toThrow();
    });

    it('should initialize with custom URL', async () => {
      const customProvider = new OllamaProvider({
        config: {
          provider: 'ollama',
          apiUrl: 'http://192.168.1.100:11434',
          model: 'llama3.2',
        },
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          models: [{ name: 'llama3.2', model: 'llama3.2:latest' }],
        }),
      });

      await customProvider.initialize();

      // Verify the custom URL is used
      expect(mockFetch).toHaveBeenCalled();
      const callArgs = mockFetch.mock.calls[0];
      expect(callArgs[0]).toContain('192.168.1.100:11434');
    });

    it('should warn if Ollama is not running', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Connection refused'));

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await provider.initialize();

      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(consoleWarnSpy.mock.calls[0][0]).toContain('Could not connect to Ollama');

      consoleWarnSpy.mockRestore();
    });
  });

  // ============================================================================
  // Health Check Tests
  // ============================================================================

  describe('Health Check', () => {
    it('should return healthy status when API is reachable', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          models: [{ name: 'llama3.2', model: 'llama3.2:latest' }],
        }),
      });

      const health = await provider.healthCheck();

      expect(health.healthy).toBe(true);
      expect(health.latency).toBeGreaterThan(0);
      expect(health.timestamp).toBeInstanceOf(Date);
    });

    it('should return unhealthy status when API is unreachable', async () => {
      mockFetch.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      const health = await provider.healthCheck();

      expect(health.healthy).toBe(false);
      expect(health.error).toContain('ECONNREFUSED');
    });

    it('should return unhealthy on non-200 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: () => Promise.resolve('Not found'),
      });

      const health = await provider.healthCheck();

      expect(health.healthy).toBe(false);
    });
  });

  // ============================================================================
  // Model Listing Tests
  // ============================================================================

  describe('Model Listing', () => {
    it('should return models from Ollama API', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          models: [
            { name: 'llama3.2', model: 'llama3.2:latest', size: 2000000000 },
            { name: 'llama3.1', model: 'llama3.1:latest', size: 4000000000 },
            { name: 'mistral', model: 'mistral:latest', size: 4000000000 },
            { name: 'codellama', model: 'codellama:latest', size: 3000000000 },
          ],
        }),
      });

      const models = await provider.listModels();

      expect(models).toContain('llama3.2');
      expect(models).toContain('llama3.1');
      expect(models).toContain('mistral');
      expect(models).toContain('codellama');
    });

    it('should fall back to supported models when API fails', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Connection refused'));

      const models = await provider.listModels();

      expect(models).toContain('llama3.2');
      expect(models).toContain('llama3.1');
      expect(models).toContain('mistral');
      expect(models).toContain('codellama');
    });

    it('should return model info for supported model', async () => {
      const info = await provider.getModelInfo('llama3.2');

      expect(info.model).toBe('llama3.2');
      expect(info.name).toBe('Llama 3.2');
      expect(info.description).toBe("Meta's latest lightweight Llama model");
      expect(info.contextLength).toBe(128000);
      expect(info.maxOutputTokens).toBe(4096);
      expect(info.supportedFeatures).toContain('streaming');
      expect(info.pricing).toBeDefined();
      expect(info.pricing?.promptCostPer1k).toBe(0);
      expect(info.pricing?.completionCostPer1k).toBe(0);
    });

    it('should return default info for unknown model', async () => {
      const info = await provider.getModelInfo('unknown-model');

      expect(info.model).toBe('unknown-model');
      expect(info.name).toBe('unknown-model');
      expect(info.description).toBe('Ollama model');
    });

    it('should support phi-4 model', async () => {
      const info = await provider.getModelInfo('phi-4');

      expect(info.name).toBe('Phi-4');
      expect(info.description).toBe("Microsoft's Phi-4 model");
      expect(info.contextLength).toBe(16384);
    });

    it('should support deepseek-coder model', async () => {
      const info = await provider.getModelInfo('deepseek-coder');

      expect(info.name).toBe('DeepSeek Coder');
      expect(info.description).toBe("DeepSeek's code model");
    });
  });

  // ============================================================================
  // Chat Completion Tests
  // ============================================================================

  describe('Chat Completion', () => {
    it('should complete simple chat request', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: {
            role: 'assistant',
            content: 'Hello! I am a local LLM running on Ollama.',
          },
          done: true,
          total_duration: 1500000000,
          load_duration: 500000000,
          prompt_eval_count: 10,
          prompt_eval_duration: 100000000,
          eval_count: 20,
          eval_duration: 900000000,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await provider.complete(request);

      expect(response.id).toContain('ollama-');
      expect(response.provider).toBe('ollama');
      expect(response.model).toBe('llama3.2');
      expect(response.content).toBe('Hello! I am a local LLM running on Ollama.');
      expect(response.usage.promptTokens).toBe(10);
      expect(response.usage.completionTokens).toBe(20);
      expect(response.usage.totalTokens).toBe(30);
      expect(response.finishReason).toBe('stop');
    });

    it('should use provided model', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'mistral',
          created_at: new Date().toISOString(),
          message: {
            role: 'assistant',
            content: 'Response from Mistral',
          },
          done: true,
          prompt_eval_count: 5,
          eval_count: 10,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        model: 'mistral',
      };

      const response = await provider.complete(request);

      expect(response.model).toBe('mistral');

      // Verify the request used the correct model
      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.model).toBe('mistral');
    });

    it('should calculate costs as zero (local model)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: {
            role: 'assistant',
            content: 'Local response',
          },
          done: true,
          prompt_eval_count: 1000,
          eval_count: 500,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Test' }],
      };

      const response = await provider.complete(request);

      expect(response.cost).toBeDefined();
      expect(response.cost?.promptCost).toBe(0);
      expect(response.cost?.completionCost).toBe(0);
      expect(response.cost?.totalCost).toBe(0);
    });

    it('should extract latency from duration metrics', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: {
            role: 'assistant',
            content: 'Response',
          },
          done: true,
          total_duration: 2000000000, // 2 seconds in nanoseconds
          prompt_eval_count: 10,
          eval_count: 20,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await provider.complete(request);

      // Latency should be total_duration / 1_000_000 (convert ns to ms)
      expect(response.latency).toBe(2000);
    });

    it('should handle temperature parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: 'Response' },
          done: true,
          prompt_eval_count: 10,
          eval_count: 5,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        temperature: 0.7,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.options.temperature).toBe(0.7);
    });

    it('should handle maxTokens as num_predict', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: 'Response' },
          done: true,
          prompt_eval_count: 10,
          eval_count: 5,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        maxTokens: 200,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.options.num_predict).toBe(200);
    });

    it('should handle stop sequences', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: 'Response' },
          done: true,
          prompt_eval_count: 10,
          eval_count: 5,
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stopSequences: ['STOP', 'END'],
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.options.stop).toEqual(['STOP', 'END']);
    });

    it('should handle tools parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [
              {
                function: {
                  name: 'get_weather',
                  arguments: { location: 'Paris' },
                },
              },
            ],
          },
          done: true,
          prompt_eval_count: 50,
          eval_count: 30,
        }),
      });

      const tools: LLMTool[] = [
        {
          type: 'function',
          function: {
            name: 'get_weather',
            description: 'Get weather for a location',
            parameters: {
              type: 'object',
              properties: {
                location: { type: 'string' },
              },
            },
          },
        },
      ];

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'What is the weather?' }],
        tools,
      };

      const response = await provider.complete(request);

      expect(response.toolCalls).toBeDefined();
      expect(response.toolCalls).toHaveLength(1);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.tools).toHaveLength(1);
      expect(requestBody.tools[0].function.name).toBe('get_weather');
    });

    it('should estimate tokens when eval counts are missing', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: 'This is a response with some text.' },
          done: true,
          // No prompt_eval_count or eval_count
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello world this is a test' }],
      };

      const response = await provider.complete(request);

      // Should have estimated tokens based on character count
      expect(response.usage.promptTokens).toBeGreaterThan(0);
      expect(response.usage.completionTokens).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Streaming Tests
  // ============================================================================

  describe('Streaming Completion', () => {
    it('should stream content chunks', async () => {
      const mockReader = {
        read: vi.fn()
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('{"model":"llama3.2","created_at":"2024-01-01T00:00:00Z","message":{"role":"assistant","content":"Hello"},"done":false}\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('{"model":"llama3.2","created_at":"2024-01-01T00:00:00Z","message":{"role":"assistant","content":" there"},"done":false}\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('{"model":"llama3.2","created_at":"2024-01-01T00:00:00Z","message":{"role":"assistant","content":"!"},"done":true,"prompt_eval_count":10,"eval_count":3}\n') })
          .mockResolvedValueOnce({ done: true }),
        releaseLock: vi.fn(),
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: {
          getReader: () => mockReader,
        },
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stream: true,
      };

      const events: any[] = [];
      for await (const event of provider.streamComplete(request)) {
        events.push(event);
      }

      const contentEvents = events.filter((e) => e.type === 'content');
      expect(contentEvents.length).toBeGreaterThan(0);
      expect(events[events.length - 1].type).toBe('done');
    });

    it('should stream tool call events', async () => {
      const mockReader = {
        read: vi.fn()
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('{"model":"llama3.2","created_at":"2024-01-01T00:00:00Z","message":{"role":"assistant","content":"","tool_calls":[{"function":{"name":"get_weather","arguments":{"location":"Paris"}}}]},"done":false}\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('{"model":"llama3.2","created_at":"2024-01-01T00:00:00Z","message":{"role":"assistant","content":""},"done":true,"prompt_eval_count":20,"eval_count":15}\n') })
          .mockResolvedValueOnce({ done: true }),
        releaseLock: vi.fn(),
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: {
          getReader: () => mockReader,
        },
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'What is the weather?' }],
        stream: true,
      };

      const events: any[] = [];
      for await (const event of provider.streamComplete(request)) {
        events.push(event);
      }

      const toolCallEvents = events.filter((e) => e.type === 'tool_call');
      expect(toolCallEvents.length).toBeGreaterThan(0);
      expect(toolCallEvents[0].delta.toolCall.function.name).toBe('get_weather');
    });

    it('should handle streaming errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: () => Promise.resolve('Model not found'),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stream: true,
      };

      const events: any[] = [];
      for await (const event of provider.streamComplete(request)) {
        events.push(event);
      }

      expect(events.some((e) => e.type === 'error')).toBe(true);
    });

    it('should handle empty response body in streaming', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: null,
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stream: true,
      };

      await expect(async () => {
        for await (const event of provider.streamComplete(request)) {
          // consume
        }
      }).rejects.toThrow('No response body');
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    it('should throw error on non-200 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: () => Promise.resolve('Model not found'),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(provider.complete(request)).rejects.toThrow('Ollama API error');
    });

    it('should handle connection errors', async () => {
      mockFetch.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(provider.complete(request)).rejects.toThrow();
    });
  });

  // ============================================================================
  // Capabilities Tests
  // ============================================================================

  describe('Capabilities', () => {
    it('should have correct capabilities', () => {
      expect(provider.capabilities.supportsStreaming).toBe(true);
      expect(provider.capabilities.supportsToolCalling).toBe(true);
      expect(provider.capabilities.supportsSystemMessages).toBe(true);
      expect(provider.capabilities.supportsVision).toBe(false);
      expect(provider.capabilities.supportsAudio).toBe(false);
    });

    it('should support common Ollama models', () => {
      const models = provider.capabilities.supportedModels;
      expect(models).toContain('llama3.2');
      expect(models).toContain('llama3.1');
      expect(models).toContain('mistral');
      expect(models).toContain('codellama');
      expect(models).toContain('phi-4');
      expect(models).toContain('deepseek-coder');
    });

    it('should have correct context lengths', () => {
      expect(provider.capabilities.maxContextLength['llama3.2']).toBe(128000);
      expect(provider.capabilities.maxContextLength['llama3.1']).toBe(128000);
      expect(provider.capabilities.maxContextLength['mistral']).toBe(32768);
      expect(provider.capabilities.maxContextLength['llama3']).toBe(8192);
    });

    it('should have zero pricing (local/free)', () => {
      expect(provider.capabilities.pricing['llama3.2'].promptCostPer1k).toBe(0);
      expect(provider.capabilities.pricing['llama3.2'].completionCostPer1k).toBe(0);
    });

    it('should validate supported models', () => {
      expect(provider.validateModel('llama3.2')).toBe(true);
      expect(provider.validateModel('mistral')).toBe(true);
      expect(provider.validateModel('unsupported-model')).toBe(false);
    });
  });

  // ============================================================================
  // Model Management Tests
  // ============================================================================

  describe('Model Management', () => {
    it('should pull a model', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ status: 'success' }),
      });

      await expect(provider.pullModel('llama3.2')).resolves.not.toThrow();

      const fetchCall = mockFetch.mock.calls[0];
      expect(fetchCall[0]).toContain('/api/pull');
      expect(fetchCall[1].body).toContain('llama3.2');
    });

    it('should throw when pull fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Failed to pull model'),
      });

      await expect(provider.pullModel('llama3.2')).rejects.toThrow('Failed to pull model');
    });

    it('should check if model is available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          models: [
            { name: 'llama3.2', model: 'llama3.2:latest' },
            { name: 'mistral', model: 'mistral:latest' },
          ],
        }),
      });

      const isAvailable = await provider.isModelAvailable('llama3.2');
      expect(isAvailable).toBe(true);

      const isNotAvailable = await provider.isModelAvailable('nonexistent');
      expect(isNotAvailable).toBe(false);
    });
  });

  // ============================================================================
  // Cost Estimation Tests
  // ============================================================================

  describe('Cost Estimation', () => {
    it('should estimate zero cost (local model)', async () => {
      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello, this is a test.' }],
        model: 'llama3.2',
        maxTokens: 100,
      };

      const estimate = await provider.estimateCost(request);

      expect(estimate.estimatedPromptTokens).toBeGreaterThan(0);
      expect(estimate.estimatedCompletionTokens).toBe(100);
      expect(estimate.estimatedCost.total).toBe(0);
      expect(estimate.estimatedCost.currency).toBe('USD');
    });
  });

  // ============================================================================
  // Status Tests
  // ============================================================================

  describe('Status', () => {
    it('should return available status when healthy', () => {
      const status = provider.getStatus();

      expect(status.available).toBe(true);
      expect(status.currentLoad).toBe(0);
      expect(status.activeRequests).toBe(0);
    });
  });

  // ============================================================================
  // Event Emitter Tests
  // ============================================================================

  describe('Event Emitter', () => {
    it('should emit response event on successful completion', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          model: 'llama3.2',
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: 'Response' },
          done: true,
          prompt_eval_count: 10,
          eval_count: 5,
        }),
      });

      const responseEvents: any[] = [];
      provider.on('response', (data) => responseEvents.push(data));

      await provider.complete({ messages: [{ role: 'user', content: 'Hello' }] });

      expect(responseEvents.length).toBeGreaterThan(0);
      expect(responseEvents[0].provider).toBe('ollama');
    });

    it('should emit error event on failed completion', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Server error'),
      });

      const errorEvents: any[] = [];
      provider.on('error', (data) => errorEvents.push(data));

      try {
        await provider.complete({ messages: [{ role: 'user', content: 'Hello' }] });
      } catch {
        // Expected
      }

      expect(errorEvents.length).toBeGreaterThan(0);
      expect(errorEvents[0].provider).toBe('ollama');
    });
  });
});
