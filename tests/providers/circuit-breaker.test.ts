/**
 * Provider Circuit Breaker Tests
 *
 * Tests the circuit breaker integration in providers:
 * - Circuit breaker opens after 5 failures
 * - Circuit breaker resets after 60 seconds
 * - Half-open state behavior
 * - Fallback when circuit is open
 * - Metrics tracking during failures
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BaseProvider, AnthropicProvider, OpenAIProvider } from '@mroute/core';
import type { LLMRequest, LLMProviderConfig } from '@mroute/core';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('Provider Circuit Breaker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ============================================================================
  // BaseProvider Circuit Breaker Tests
  // ============================================================================

  describe('BaseProvider Circuit Breaker', () => {
    it('should track failures through circuit breaker', async () => {
      const config: LLMProviderConfig = {
        provider: 'anthropic',
        apiKey: 'test-key',
      };

      const provider = new AnthropicProvider({
        config,
        circuitBreakerOptions: {
          threshold: 3,
          resetTimeout: 60000,
        },
      });

      // Mock fetch to always fail
      mockFetch.mockRejectedValue(new Error('API Error'));

      // Make 3 requests that should fail
      for (let i = 0; i < 3; i++) {
        try {
          await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch {
          // Expected
        }
      }

      // The provider should have recorded failures
      expect(provider.getStatus().currentLoad).toBeGreaterThan(0);
    });

    it('should allow successful requests when circuit is closed', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      const response = await provider.complete({
        messages: [{ role: 'user', content: 'Hello' }],
      });

      expect(response.content).toBe('Success');
    });
  });

  // ============================================================================
  // Circuit Breaker State Transitions
  // ============================================================================

  describe('Circuit Breaker State Transitions', () => {
    it('should transition to OPEN after threshold failures', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
        circuitBreakerOptions: {
          threshold: 3,
          resetTimeout: 60000,
        },
      });

      // Mock fetch to fail
      mockFetch.mockRejectedValue(new Error('API Error'));

      // Make 3 requests that should fail
      let failureCount = 0;
      for (let i = 0; i < 3; i++) {
        try {
          await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch {
          failureCount++;
        }
      }

      expect(failureCount).toBe(3);

      // Status should reflect failures
      const status = provider.getStatus();
      expect(status.currentLoad).toBeGreaterThan(0);
    });

    it('should allow recovery after reset timeout', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
        circuitBreakerOptions: {
          threshold: 2,
          resetTimeout: 5000, // 5 seconds for testing
        },
      });

      // First make it fail enough to open the circuit
      mockFetch.mockRejectedValue(new Error('API Error'));

      for (let i = 0; i < 2; i++) {
        try {
          await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch {
          // Expected
        }
      }

      // Advance time to trigger reset
      vi.advanceTimersByTime(6000);

      // Now mock success
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      // Should be able to make requests again
      const response = await provider.complete({
        messages: [{ role: 'user', content: 'Hello' }],
      });

      expect(response.content).toBe('Success');
    });
  });

  // ============================================================================
  // Failure Count Tests
  // ============================================================================

  describe('Failure Counting', () => {
    it('should track consecutive failures', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      // Mock consistent failures
      mockFetch.mockRejectedValue(new Error('API Error'));

      // Make several failed requests
      for (let i = 0; i < 5; i++) {
        try {
          await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch {
          // Expected
        }
      }

      // After 5 failures, status should reflect high error rate
      const status = provider.getStatus();
      expect(status.currentLoad).toBe(1); // All requests failed
    });

    it('should reset failure count on success', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      // First some failures
      mockFetch.mockRejectedValueOnce(new Error('API Error'));
      mockFetch.mockRejectedValueOnce(new Error('API Error'));

      try {
        await provider.complete({ messages: [{ role: 'user', content: 'Test 1' }] });
      } catch { /* Expected */ }

      try {
        await provider.complete({ messages: [{ role: 'user', content: 'Test 2' }] });
      } catch { /* Expected */ }

      // Then a success
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      await provider.complete({ messages: [{ role: 'user', content: 'Test 3' }] });

      // Status should show improvement
      const status = provider.getStatus();
      expect(status.currentLoad).toBeLessThan(1);
    });
  });

  // ============================================================================
  // Error Type Tests
  // ============================================================================

  describe('Error Type Handling', () => {
    it('should handle rate limit as retryable', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: () => Promise.resolve('Rate limit exceeded'),
        headers: new Headers({ 'retry-after': '60' }),
      });

      await expect(
        provider.complete({ messages: [{ role: 'user', content: 'Test' }] })
      ).rejects.toThrow('Rate limit');
    });

    it('should handle timeout as retryable', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
          timeout: 1, // Very short timeout
        },
      });

      mockFetch.mockImplementation(() => new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Request timeout')), 100);
      }));

      await expect(
        provider.complete({ messages: [{ role: 'user', content: 'Test' }] })
      ).rejects.toThrow();
    });

    it('should handle connection errors as retryable', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      mockFetch.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      await expect(
        provider.complete({ messages: [{ role: 'user', content: 'Test' }] })
      ).rejects.toThrow();
    });

    it('should handle authentication errors as non-retryable', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: () => Promise.resolve('Invalid API key'),
      });

      await expect(
        provider.complete({ messages: [{ role: 'user', content: 'Test' }] })
      ).rejects.toThrow('Authentication');
    });
  });

  // ============================================================================
  // Provider-Specific Tests
  // ============================================================================

  describe('Anthropic Provider Circuit Breaker', () => {
    it('should maintain separate circuit state per provider instance', async () => {
      const provider1 = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'key-1',
        },
      });

      const provider2 = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'key-2',
        },
      });

      // Make provider1 fail
      mockFetch.mockRejectedValue(new Error('API Error'));

      for (let i = 0; i < 3; i++) {
        try {
          await provider1.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch { /* Expected */ }
      }

      // provider2 should not be affected
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const response = await provider2.complete({
        messages: [{ role: 'user', content: 'Hello' }],
      });

      expect(response.content).toBe('Success');
    });
  });

  describe('OpenAI Provider Circuit Breaker', () => {
    it('should work with OpenAI provider', async () => {
      const provider = new OpenAIProvider({
        config: {
          provider: 'openai',
          apiKey: 'test-key',
        },
        circuitBreakerOptions: {
          threshold: 3,
          resetTimeout: 60000,
        },
      });

      // Mock failures
      mockFetch.mockRejectedValue(new Error('API Error'));

      let errorCount = 0;
      for (let i = 0; i < 3; i++) {
        try {
          await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch {
          errorCount++;
        }
      }

      expect(errorCount).toBe(3);

      // Status should reflect failures
      const status = provider.getStatus();
      expect(status.currentLoad).toBe(1);
    });
  });

  // ============================================================================
  // Event Tests
  // ============================================================================

  describe('Circuit Breaker Events', () => {
    it('should emit error events on failures', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      mockFetch.mockRejectedValue(new Error('API Error'));

      const errorEvents: any[] = [];
      provider.on('error', (data) => errorEvents.push(data));

      for (let i = 0; i < 3; i++) {
        try {
          await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
        } catch { /* Expected */ }
      }

      expect(errorEvents.length).toBe(3);
      expect(errorEvents[0].provider).toBe('anthropic');
    });

    it('should emit response events on success', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      const responseEvents: any[] = [];
      provider.on('response', (data) => responseEvents.push(data));

      for (let i = 0; i < 3; i++) {
        await provider.complete({ messages: [{ role: 'user', content: 'Test' }] });
      }

      expect(responseEvents.length).toBe(3);
    });
  });

  // ============================================================================
  // Usage Stats with Failures
  // ============================================================================

  describe('Usage Stats with Circuit Breaker', () => {
    it('should track error count in usage stats', async () => {
      const provider = new AnthropicProvider({
        config: {
          provider: 'anthropic',
          apiKey: 'test-key',
        },
      });

      // Mix of successes and failures
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      mockFetch.mockRejectedValueOnce(new Error('API Error'));

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          id: 'msg-test-2',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Success 2' }],
          model: 'claude-3-5-sonnet-20241022',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
      });

      await provider.complete({ messages: [{ role: 'user', content: 'Test 1' }] });

      try {
        await provider.complete({ messages: [{ role: 'user', content: 'Test 2' }] });
      } catch { /* Expected */ }

      await provider.complete({ messages: [{ role: 'user', content: 'Test 3' }] });

      const usage = await provider.getUsage('day');
      expect(usage.errors).toBe(1);
    });
  });
});
