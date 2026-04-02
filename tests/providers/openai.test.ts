/**
 * OpenAI Provider Tests
 *
 * Comprehensive tests for the OpenAI GPT provider implementation:
 * - Provider initialization with API key validation
 * - Health check (success/failure scenarios)
 * - Model listing with dynamic fetch
 * - Chat completion with mocked API responses
 * - Streaming completion with SSE handling
 * - Tool calling support
 * - Error handling (rate limits, auth errors, API errors)
 * - Token usage and cost tracking
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OpenAIProvider } from '@mroute/core';
import type { LLMRequest, LLMTool } from '@mroute/core';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('OpenAIProvider', () => {
  let provider: OpenAIProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = new OpenAIProvider({
      config: {
        provider: 'openai',
        apiKey: 'test-api-key',
        model: 'gpt-4o',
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
          id: 'chatcmpl-123',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Hi' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
      });

      await expect(provider.initialize()).resolves.not.toThrow();
    });

    it('should throw AuthenticationError without API key', async () => {
      const providerWithoutKey = new OpenAIProvider({
        config: {
          provider: 'openai',
        },
      });

      await expect(providerWithoutKey.initialize()).rejects.toThrow('API key is required');
    });

    it('should use custom API URL when provided', async () => {
      const customProvider = new OpenAIProvider({
        config: {
          provider: 'openai',
          apiKey: 'test-key',
          apiUrl: 'https://custom.openai.com/v1',
        },
      });

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-123',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Hi' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
      });

      await customProvider.initialize();

      expect(mockFetch).toHaveBeenCalled();
      const callArgs = mockFetch.mock.calls[0];
      expect(callArgs[0]).toContain('custom.openai.com');
    });

    it('should set correct Authorization header', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-123',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Hi' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
      });

      await provider.initialize();
      await provider.complete({ messages: [{ role: 'user', content: 'Hi' }] });

      const fetchCall = mockFetch.mock.calls[mockFetch.mock.calls.length - 1];
      expect(fetchCall[1].headers).toMatchObject({
        'Authorization': 'Bearer test-api-key',
        'Content-Type': 'application/json',
      });
    });
  });

  // ============================================================================
  // Health Check Tests
  // ============================================================================

  describe('Health Check', () => {
    it('should return healthy status on successful models API call', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          object: 'list',
          data: [{ id: 'gpt-4o' }, { id: 'gpt-4o-mini' }],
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

    it('should return unhealthy on 401 response', async () => {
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
    it('should return models from API when available', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          object: 'list',
          data: [
            { id: 'gpt-4o' },
            { id: 'gpt-4o-mini' },
            { id: 'gpt-4-turbo' },
            { id: 'gpt-4' },
            { id: 'gpt-3.5-turbo' },
            { id: 'o1-preview' },
            { id: 'o1-mini' },
            { id: 'some-embedding-model' }, // Should be filtered out
          ],
        }),
      });

      const models = await provider.listModels();

      expect(models).toContain('gpt-4o');
      expect(models).toContain('gpt-4o-mini');
      expect(models).toContain('o1-preview');
      expect(models).not.toContain('some-embedding-model');
    });

    it('should fall back to supported models when API fails', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal error'),
      });

      const models = await provider.listModels();

      expect(models).toContain('gpt-4o');
      expect(models).toContain('gpt-4o-mini');
      expect(models).toContain('gpt-3.5-turbo');
    });

    it('should return model info for supported model', async () => {
      const info = await provider.getModelInfo('gpt-4o');

      expect(info.model).toBe('gpt-4o');
      expect(info.name).toBe('GPT-4o');
      expect(info.description).toBe("OpenAI's most capable multimodal model");
      expect(info.contextLength).toBe(128000);
      expect(info.maxOutputTokens).toBe(16384);
      expect(info.supportedFeatures).toContain('streaming');
      expect(info.supportedFeatures).toContain('tool-calling');
      expect(info.supportedFeatures).toContain('vision');
      expect(info.pricing).toBeDefined();
      expect(info.pricing?.promptCostPer1k).toBe(0.0025);
      expect(info.pricing?.completionCostPer1k).toBe(0.01);
    });

    it('should return default info for unknown model', async () => {
      const info = await provider.getModelInfo('unknown-model');

      expect(info.model).toBe('unknown-model');
      expect(info.name).toBe('unknown-model');
      expect(info.description).toBe('OpenAI model');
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
          id: 'chatcmpl-test-123',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: 'Hello! How can I help you today?',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await provider.complete(request);

      expect(response.id).toBe('chatcmpl-test-123');
      expect(response.provider).toBe('openai');
      expect(response.model).toBe('gpt-4o');
      expect(response.content).toBe('Hello! How can I help you today?');
      expect(response.usage.promptTokens).toBe(10);
      expect(response.usage.completionTokens).toBe(20);
      expect(response.usage.totalTokens).toBe(30);
      expect(response.finishReason).toBe('stop');
    });

    it('should handle system messages', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: 'I am ready to help.',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 15, completion_tokens: 25, total_tokens: 40 },
        }),
      });

      const request: LLMRequest = {
        messages: [
          { role: 'system', content: 'You are a helpful assistant.' },
          { role: 'user', content: 'Please help me.' },
        ],
      };

      const response = await provider.complete(request);

      expect(response.content).toBe('I am ready to help.');

      // Verify the request structure
      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.messages).toHaveLength(2);
      expect(requestBody.messages[0].role).toBe('system');
      expect(requestBody.messages[1].role).toBe('user');
    });

    it('should handle assistant messages with tool calls', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'call-123',
                  type: 'function',
                  function: {
                    name: 'get_weather',
                    arguments: '{"location": "San Francisco"}',
                  },
                },
              ],
            },
            finish_reason: 'tool_calls',
          }],
          usage: { prompt_tokens: 50, completion_tokens: 30, total_tokens: 80 },
        }),
      });

      const request: LLMRequest = {
        messages: [
          {
            role: 'assistant',
            content: '',
            toolCalls: [
              {
                id: 'call-123',
                type: 'function',
                function: { name: 'get_weather', arguments: '{"location": "San Francisco"}' },
              },
            ],
          },
          { role: 'user', content: 'What is the weather?' },
        ],
      };

      const response = await provider.complete(request);

      expect(response.toolCalls).toBeDefined();
      expect(response.toolCalls).toHaveLength(1);
      expect(response.finishReason).toBe('tool_calls');
    });

    it('should handle tool response messages', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: 'The weather in San Francisco is 65°F and sunny.',
            },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 60, completion_tokens: 20, total_tokens: 80 },
        }),
      });

      const request: LLMRequest = {
        messages: [
          { role: 'user', content: 'What is the weather?' },
          {
            role: 'tool',
            content: '{"temperature": 65, "condition": "sunny"}',
            toolCallId: 'call-123',
          },
        ],
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.messages[1].role).toBe('tool');
      expect(requestBody.messages[1].tool_call_id).toBe('call-123');
    });

    it('should calculate costs correctly for GPT-4o', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Test response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Test' }],
        model: 'gpt-4o',
      };

      const response = await provider.complete(request);

      // GPT-4o pricing: $0.0025/1K input, $0.01/1K output
      expect(response.cost).toBeDefined();
      expect(response.cost?.promptCost).toBe(0.0025); // 1000 * 0.0025 / 1000
      expect(response.cost?.completionCost).toBe(0.005); // 500 * 0.01 / 1000
      expect(response.cost?.totalCost).toBe(0.0075);
      expect(response.cost?.currency).toBe('USD');
    });

    it('should calculate costs correctly for GPT-4o-mini', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o-mini',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Test response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Test' }],
        model: 'gpt-4o-mini',
      };

      const response = await provider.complete(request);

      // GPT-4o-mini pricing: $0.00015/1K input, $0.0006/1K output
      expect(response.cost).toBeDefined();
      expect(response.cost?.promptCost).toBe(0.00015);
      expect(response.cost?.completionCost).toBe(0.0003);
      expect(response.cost?.totalCost).toBe(0.00045);
    });

    it('should handle max_tokens parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Short response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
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
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        temperature: 0.7,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.temperature).toBe(0.7);
    });

    it('should handle frequency_penalty parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        frequencyPenalty: 0.5,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.frequency_penalty).toBe(0.5);
    });

    it('should handle presence_penalty parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        presencePenalty: 0.3,
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.presence_penalty).toBe(0.3);
    });

    it('should handle stop_sequences parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stopSequences: ['END', 'STOP'],
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.stop).toEqual(['END', 'STOP']);
    });

    it('should handle tools parameter', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: null,
              tool_calls: [
                {
                  id: 'call-123',
                  type: 'function',
                  function: {
                    name: 'get_weather',
                    arguments: '{"location": "Paris"}',
                  },
                },
              ],
            },
            finish_reason: 'tool_calls',
          }],
          usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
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
        messages: [{ role: 'user', content: 'What is the weather in Paris?' }],
        tools,
        toolChoice: 'auto',
      };

      await provider.complete(request);

      const fetchCall = mockFetch.mock.calls[0];
      const requestBody = JSON.parse(fetchCall[1].body);
      expect(requestBody.tools).toHaveLength(1);
      expect(requestBody.tools[0].function.name).toBe('get_weather');
      expect(requestBody.tool_choice).toBe('auto');
    });
  });

  // ============================================================================
  // Streaming Tests
  // ============================================================================

  describe('Streaming Completion', () => {
    it('should stream content chunks', async () => {
      const mockReader = {
        read: vi.fn()
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{"role":"assistant","content":"Hello"},"finish_reason":null}]}\n\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{"content":" world"},"finish_reason":null}]}\n\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: [DONE]\n\n') })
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
      expect(events.some((e) => e.type === 'done')).toBe(true);
    });

    it('should stream tool call deltas', async () => {
      const mockReader = {
        read: vi.fn()
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{"role":"assistant"},"finish_reason":null}]}\n\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-123","type":"function","function":{"name":"get_weather","arguments":""}}]},"finish_reason":null}]}\n\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"loc"}}]},"finish_reason":null}]}\n\n') })
          .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1234567890,"model":"gpt-4o","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"ation\\": \\"Paris\\"}"}}]},"finish_reason":"tool_calls"}]}\n\n') })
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

    it('should handle content_filter finish reason', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: '' },
            finish_reason: 'content_filter',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 0, total_tokens: 10 },
        }),
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Inappropriate content' }],
      };

      const response = await provider.complete(request);

      expect(response.finishReason).toBe('content_filter');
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

    it('should support all GPT models', () => {
      const models = provider.capabilities.supportedModels;
      expect(models).toContain('gpt-4o');
      expect(models).toContain('gpt-4o-mini');
      expect(models).toContain('gpt-4-turbo');
      expect(models).toContain('gpt-4');
      expect(models).toContain('gpt-3.5-turbo');
      expect(models).toContain('o1-preview');
      expect(models).toContain('o1-mini');
      expect(models).toContain('o3-mini');
    });

    it('should have correct context lengths', () => {
      expect(provider.capabilities.maxContextLength['gpt-4o']).toBe(128000);
      expect(provider.capabilities.maxContextLength['gpt-4o-mini']).toBe(128000);
      expect(provider.capabilities.maxContextLength['gpt-3.5-turbo']).toBe(16385);
    });

    it('should have correct max output tokens', () => {
      expect(provider.capabilities.maxOutputTokens['gpt-4o']).toBe(16384);
      expect(provider.capabilities.maxOutputTokens['o1-preview']).toBe(32768);
      expect(provider.capabilities.maxOutputTokens['o1-mini']).toBe(65536);
    });

    it('should validate supported models', () => {
      expect(provider.validateModel('gpt-4o')).toBe(true);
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
        model: 'gpt-4o',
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
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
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
          id: 'chatcmpl-test',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: 'Response' },
            finish_reason: 'stop',
          }],
          usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
        }),
      });

      const responseEvents: any[] = [];
      provider.on('response', (data) => responseEvents.push(data));

      await provider.complete({ messages: [{ role: 'user', content: 'Hello' }] });

      expect(responseEvents.length).toBeGreaterThan(0);
      expect(responseEvents[0].provider).toBe('openai');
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
      expect(errorEvents[0].provider).toBe('openai');
    });
  });
});
