/**
 * Anthropic Provider Tests
 *
 * Comprehensive tests for the Anthropic Claude provider implementation:
 * - Provider initialization with API key validation
 * - Health check (success/failure scenarios)
 * - Model listing
 * - Chat completion with mocked API responses
 * - Streaming completion
 * - Error handling (rate limits, auth errors, API errors)
 * - Token usage and cost tracking
 * - Tool calling
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnthropicProvider } from '@mroute/core';
import type { LLMRequest, LLMMessage, LLMTool } from '@mroute/core';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('AnthropicProvider', () => {
  let provider: AnthropicProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = new AnthropicProvider({
      config: {
        provider: 'anthropic',
        apiKey: 'test-api-key',
        model: 'claude-3-5-sonnet-20241022',
      },
    });
  });

  // ============================================================================
  // Initialization Tests
  // ============================================================================

  describe('Initialization', () => {
    it('should initialize with valid API key', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-123',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Hi' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      });

      await expect(provider.initialize()).resolves.not.toThrow();
    });

    it('should throw AuthenticationError without API key', async () => {
      const providerWithoutKey = new AnthropicProvider({
        config: {
          provider: 'anthropic',
        },
      });

      await expect(providerWithoutKey.initialize()).rejects.toThrow('API key is required');
    });

    it('should use custom API URL when provided', async () => {
      const customProvider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
          apiUrl: 'https://custom.anthropic.com/v1',
        },
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-123',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Hi' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      });

      await customProvider.initialize();

      // The provider should have made a request to the custom URL
      expect(mockFetch).toHaveBeenCalled();
      const callArgs = mockFetch.mock.calls[0];
      expect(callArgs[0]).toContain('custom.anthropic.com');
    });

    it('should set correct headers', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-123',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Hi' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      });

      await provider.initialize();

      // Make a request to verify headers
      await provider.complete({ messages: [{ role: 'user', content: 'Hi' }] });

      const fetchCall = mockFetch.mock.calls[mockFetch.mock.calls.length - 1];
      expect(fetchCall[1].headers).toMatchObject({
        'x-api-key': 'test-api-key',
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      });
    });
  });

  // ============================================================================
  // Health Check Tests
  // ============================================================================

  describe('Health Check', () => {
    it('should return healthy status on successful API call', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-123',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Hi' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      });

      const health = await provider.healthCheck();

      expect(health.healthy).toBe(true);
      expect(health.latency).toBeGreaterThan(0);
      expect(health.timestamp).toBeInstanceOf(Date);
    });

    it('should return unhealthy status on failed API call', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Connection refused'));

      const health = await provider.healthCheck();

      expect(health.healthy).toBe(false);
      expect(health.error).toContain('Connection refused');
      expect(health.latency).toBeGreaterThan(0);
    });

    it('should return unhealthy on 4xx response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Unauthorized'),
      });

      const health = await provider.healthCheck();

      expect(health.healthy).toBe(false);
    });
  });

  // ============================================================================
  // Model Listing Tests
  // ============================================================================

  describe('Model Listing', () => {
    it('should return supported models list', async () => {
      const models = await provider.listModels();

      expect(models).toContain('claude-3-5-sonnet-20241022');
      expect(models).toContain('claude-3-opus-20240229');
      expect(models).toContain('claude-3-haiku-20240307');
    });

    it('should return model info for supported model', async () => {
      const info = await provider.getModelInfo('claude-3-5-sonnet-20241022');

      expect(info.model).toBe('claude-3-5-sonnet-20241022');
      expect(info.name).toBe('Claude 3.5 Sonnet');
      expect(info.contextLength).toBe(200000);
      expect(info.maxOutputTokens).toBe(8192);
      expect(info.supportedFeatures).toContain('streaming');
      expect(info.supportedFeatures).toContain('tool-calling');
      expect(info.supportedFeatures).toContain('vision');
      expect(info.pricing).toBeDefined();
      expect(info.pricing?.promptCostPer1k).toBe(0.003);
      expect(info.pricing?.completionCostPer1k).toBe(0.015);
    });

    it('should return default info for unknown model', async () => {
      const info = await provider.getModelInfo('unknown-model');

      expect(info.model).toBe('unknown-model');
      expect(info.name).toBe('unknown-model');
      expect(info.description).toBe('Claude model');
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
          id: 'msg-test-123',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Hello! How can I help you?' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 20 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await provider.complete(request);

      expect(response.id).toBe('msg-test-123');
      expect(response.provider).toBe('anthropic');
      expect(response.model).toBe('claude-3-5-sonnet-20241022');
      expect(response.content).toBe('Hello! How can I help you?');
      expect(response.usage.promptTokens).toBe(10);
      expect(response.usage.completionTokens).toBe(20);
      expect(response.usage.totalTokens).toBe(30);
    });

    it('should handle system messages', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test-456',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Understood. I will be helpful.' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 15, output_tokens: 25 },
        }),
      });

      const request: LLMRequest = {
        messages: [
          { role: 'system', content: 'You are a helpful assistant.' },
          { role: 'user', content: 'Please help me.' },
        ],
      };

      const response = await provider.complete(request);

      expect(response.content).toBe('Understood. I will be helpful.');

      // Verify the request structure
      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.system).toBe('You are a helpful assistant.');
      expect(requestBody.messages).toHaveLength(1);
      expect(requestBody.messages[0].role).toBe('user');
    });

    it('should calculate costs correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test-789',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Test response' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 1000, output_tokens: 500 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Test' }],
        model: 'claude-3-5-sonnet-20241022',
      };

      const response = await provider.complete(request);

      // Claude 3.5 Sonnet pricing: $0.003/1K input, $0.015/1K output
      expect(response.cost).toBeDefined();
      expect(response.cost?.promptCost).toBe(0.003); // 1000 * 0.003 / 1000
      expect(response.cost?.completionCost).toBe(0.0075); // 500 * 0.015 / 1000
      expect(response.cost?.totalCost).toBe(0.0105); // 0.003 + 0.0075
      expect(response.cost?.currency).toBe('USD');
    });

    it('should handle max_tokens parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Short response' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        maxTokens: 100,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.max_tokens).toBe(100);
    });

    it('should handle temperature parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Response' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        temperature: 0.5,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.temperature).toBe(0.5);
    });

    it('should handle tool calls in response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-tool-123',
          type: 'message',
          role: 'assistant',
          content: [
            { type: 'text', text: 'I will search for that.' },
            {
              type: 'tool_use',
              id: 'toolu-123',
              name: 'web_search',
              input: { query: 'test search' },
            },
          ],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'tool_use',
          usage: { input_tokens: 50, output_tokens: 30 },
        }),
      });

      const tools: LLMTool[] = [
        {
          type: 'function',
          function: {
            name: 'web_search',
            description: 'Search the web',
            parameters: {
              type: 'object',
              properties: { query: { type: 'string' } },
            },
          },
        },
      ];

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Search for test' }],
        tools,
      };

      const response = await provider.complete(request);

      expect(response.toolCalls).toBeDefined();
      expect(response.toolCalls).toHaveLength(1);
      expect(response.toolCalls![0].id).toBe('toolu-123');
      expect(response.toolCalls![0].function.name).toBe('web_search');
      expect(response.finishReason).toBe('tool_calls');
    });

    it('should handle stop_sequence finish reason', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Response' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'stop_sequence',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await provider.complete(request);

      expect(response.finishReason).toBe('stop');
    });

    it('should handle max_tokens finish reason', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Partial response...' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'max_tokens',
          usage: { input_tokens: 10, output_tokens: 4096 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await provider.complete(request);

      expect(response.finishReason).toBe('length');
    });
  });

  // ============================================================================
  // Streaming Tests
  // ============================================================================

  describe('Streaming Completion', () => {
    it('should stream content chunks', async () => {
      const mockReader = {
        read: vi.fn()
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"type":"content_block_delta","delta":{"text":"Hello"}}\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"type":"content_block_delta","delta":{"text":" world"}}\n') })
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

      // Should receive content events and done event
      const contentEvents = events.filter((e) => e.type === 'content');
      expect(contentEvents.length).toBeGreaterThan(0);
      expect(events[events.length - 1].type).toBe('done');
    });

    it('should handle streaming errors', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: () => Promise.resolve('Rate limit exceeded'),
        headers: new Headers({ 'retry-after': '60' }),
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

    it('should handle empty response body', async () => {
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
    it('should throw RateLimitError on 429 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: () => Promise.resolve('Rate limit exceeded'),
        headers: new Headers({ 'retry-after': '60' }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(provider.complete(request)).rejects.toThrow('Rate limit');
    });

    it('should throw AuthenticationError on 401 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Invalid API key'),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(provider.complete(request)).rejects.toThrow('Authentication');
    });

    it('should throw LLMProviderError on 5xx response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal server error'),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(provider.complete(request)).rejects.toThrow('API error');
    });

    it('should handle timeout with AbortController', async () => {
      // Create a delayed response
      mockFetch.mockImplementationOnce(() => new Promise((_, reject) => {
        setTimeout(() => reject(new Error('The operation was aborted')), 50);
      }));

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      // Test with a very short timeout
      const providerWithTimeout = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
          timeout: 10, // 10ms timeout
        },
      });

      await expect(providerWithTimeout.complete(request)).rejects.toThrow();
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
      expect(provider.capabilities.supportsVision).toBe(true);
      expect(provider.capabilities.supportsAudio).toBe(false);
    });

    it('should support all Claude 3 models', () => {
      const models = provider.capabilities.supportedModels;
      expect(models).toContain('claude-3-5-sonnet-20241022');
      expect(models).toContain('claude-3-5-sonnet-latest');
      expect(models).toContain('claude-3-opus-20240229');
      expect(models).toContain('claude-3-sonnet-20240229');
      expect(models).toContain('claude-3-haiku-20240307');
    });

    it('should have correct context lengths', () => {
      expect(provider.capabilities.maxContextLength['claude-3-5-sonnet-20241022']).toBe(200000);
      expect(provider.capabilities.maxContextLength['claude-3-opus-20240229']).toBe(200000);
    });

    it('should validate supported models', () => {
      expect(provider.validateModel('claude-3-5-sonnet-20241022')).toBe(true);
      expect(provider.validateModel('unsupported-model')).toBe(false);
    });
  });

  // ============================================================================
  // Cost Estimation Tests
  // ============================================================================

  describe('Cost Estimation', () => {
    it('should estimate cost for request', async () => {
      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello, this is a test message with about twenty tokens.' }],
        model: 'claude-3-5-sonnet-20241022',
        maxTokens: 100,
      };

      const estimate = await provider.estimateCost(request);

      expect(estimate.estimatedPromptTokens).toBeGreaterThan(0);
      expect(estimate.estimatedCompletionTokens).toBe(100);
      expect(estimate.estimatedTotalTokens).toBe(estimate.estimatedPromptTokens + 100);
      expect(estimate.estimatedCost.total).toBeGreaterThan(0);
      expect(estimate.confidence).toBeGreaterThan(0);
    });

    it('should return zero cost for unknown model', async () => {
      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        model: 'unknown-model',
      };

      const estimate = await provider.estimateCost(request);

      expect(estimate.estimatedCost.total).toBe(0);
      expect(estimate.confidence).toBe(0);
    });
  });

  // ============================================================================
  // Usage Stats Tests
  // ============================================================================

  describe('Usage Stats', () => {
    it('should track usage over time', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Response' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      // Make a few requests
      await provider.complete({ messages: [{ role: 'user', content: 'Hello 1' }] });
      await provider.complete({ messages: [{ role: 'user', content: 'Hello 2' }] });

      const usage = await provider.getUsage('day');

      expect(usage.requests).toBeGreaterThan(0);
      expect(usage.tokens.total).toBeGreaterThan(0);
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
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Response' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const responseEvents: any[] = [];
      provider.on('response', (data) => responseEvents.push(data));

      await provider.complete({ messages: [{ role: 'user', content: 'Hello' }] });

      expect(responseEvents.length).toBeGreaterThan(0);
      expect(responseEvents[0].provider).toBe('anthropic');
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
      expect(errorEvents[0].provider).toBe('anthropic');
    });
  });
});
