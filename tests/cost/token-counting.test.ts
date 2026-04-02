/**
 * Token Counting Tests
 * Tests for accurate token counting and estimation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Simple token estimation (4 chars per token approximation)
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// More accurate token counting based on word boundaries and special chars
function countTokens(text: string): number {
  if (!text) return 0;

  // Split on whitespace and punctuation
  const tokens = text
    .replace(/([.,!?;:])/g, ' $1 ')
    .split(/\s+/)
    .filter(t => t.length > 0);

  // Add extra tokens for long words (split into ~4 char chunks)
  let total = 0;
  for (const token of tokens) {
    if (token.length <= 4) {
      total += 1;
    } else {
      total += Math.ceil(token.length / 4);
    }
  }

  return total;
}

// Token counter for message arrays
function countMessageTokens(messages: Array<{ role: string; content: string }>): {
  total: number;
  byRole: Record<string, number>;
} {
  const byRole: Record<string, number> = {};
  let total = 0;

  for (const message of messages) {
    // Base tokens per message (role + formatting)
    const baseTokens = 4;
    const contentTokens = countTokens(message.content);
    const messageTokens = baseTokens + contentTokens;

    byRole[message.role] = (byRole[message.role] || 0) + messageTokens;
    total += messageTokens;
  }

  return { total, byRole };
}

describe('Token Counting', () => {
  describe('Basic Token Estimation', () => {
    it('should estimate empty string as 0 tokens', () => {
      expect(estimateTokens('')).toBe(0);
    });

    it('should estimate short text', () => {
      expect(estimateTokens('hello')).toBe(2); // ceil(5/4)
    });

    it('should estimate based on character count', () => {
      const text = 'a'.repeat(100);
      expect(estimateTokens(text)).toBe(25); // ceil(100/4)
    });

    it('should handle unicode characters', () => {
      const text = '你好世界'; // 4 unicode chars
      expect(estimateTokens(text)).toBe(1); // ceil(4/4)
    });
  });

  describe('Advanced Token Counting', () => {
    it('should count empty string as 0', () => {
      expect(countTokens('')).toBe(0);
    });

    it('should count single word', () => {
      // 'hello' -> 5 chars > 4, so ceil(5/4) = 2 tokens
      expect(countTokens('hello')).toBe(2);
    });

    it('should count multiple words', () => {
      // 'hello'(2) + 'world'(2) + 'test'(1) = 5 tokens
      expect(countTokens('hello world test')).toBe(5);
    });

    it('should split long words', () => {
      expect(countTokens('supercalifragilisticexpialidocious')).toBe(9); // ceil(34/4)
    });

    it('should handle punctuation as separate tokens', () => {
      // 'Hello'(2) + ','(1) + 'world'(2) + '!'(1) = 6 tokens
      const count = countTokens('Hello, world!');
      expect(count).toBe(6);
    });

    it('should handle multiple spaces', () => {
      // 'hello'(2) + 'world'(2) = 4 tokens
      expect(countTokens('hello    world')).toBe(4);
    });

    it('should handle newlines', () => {
      // 'hello'(2) + 'world'(2) + 'test'(1) = 5 tokens
      expect(countTokens('hello\nworld\ntest')).toBe(5);
    });

    it('should handle code with special characters', () => {
      const code = 'const x = 5;';
      expect(countTokens(code)).toBeGreaterThan(3);
    });
  });

  describe('Message Token Counting', () => {
    it('should count empty messages', () => {
      const result = countMessageTokens([]);
      expect(result.total).toBe(0);
      expect(result.byRole).toEqual({});
    });

    it('should count single message with base tokens', () => {
      const messages = [{ role: 'user', content: 'hi' }];
      const result = countMessageTokens(messages);
      expect(result.total).toBe(5); // 4 base + 1 content
      expect(result.byRole.user).toBe(5);
    });

    it('should count multiple messages by role', () => {
      const messages = [
        { role: 'user', content: 'hello' },
        { role: 'assistant', content: 'hi there' },
        { role: 'user', content: 'how are you?' },
      ];
      const result = countMessageTokens(messages);
      // user: 2 * 4 base + (2 + 4) content = 14
      // assistant: 4 base + 3 content (hi=2, there=1) = 7
      expect(result.byRole.user).toBe(14);
      expect(result.byRole.assistant).toBe(7);
    });

    it('should count system messages', () => {
      const messages = [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'hello' },
      ];
      const result = countMessageTokens(messages);
      // System message tokens: 4 base + content tokens
      expect(result.byRole.system).toBeGreaterThanOrEqual(9);
      expect(result.byRole.user).toBe(6); // 4 base + 2 content
    });

    it('should count tool messages', () => {
      const messages = [
        { role: 'user', content: 'get weather' },
        { role: 'assistant', content: 'weather tool called' },
        { role: 'tool', content: '{"temp": 72}' },
      ];
      const result = countMessageTokens(messages);
      expect(result.byRole.tool).toBeGreaterThan(0);
    });
  });

  describe('Context Window Estimation', () => {
    it('should estimate context for short conversation', () => {
      const messages = [
        { role: 'system', content: 'You are helpful.' },
        { role: 'user', content: 'What is 2+2?' },
        { role: 'assistant', content: '2+2 equals 4.' },
      ];
      const result = countMessageTokens(messages);
      expect(result.total).toBeLessThan(50);
    });

    it('should estimate context for long conversation', () => {
      const messages = Array(20).fill(null).map((_, i) => ({
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: 'This is a moderately long message with multiple words.',
      }));
      const result = countMessageTokens(messages);
      expect(result.total).toBeGreaterThan(100);
    });

    it('should handle very long content', () => {
      const longContent = 'word '.repeat(1000);
      const messages = [{ role: 'user', content: longContent }];
      const result = countMessageTokens(messages);
      expect(result.total).toBeGreaterThan(1000);
    });
  });

  describe('Token Counting for Code', () => {
    it('should count Python code tokens', () => {
      const code = `
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)
      `.trim();
      expect(countTokens(code)).toBeGreaterThan(10);
    });

    it('should count JavaScript code tokens', () => {
      const code = 'const sum = (a, b) => a + b;';
      expect(countTokens(code)).toBeGreaterThan(5);
    });

    it('should count JSON content', () => {
      const json = '{"name": "test", "value": 123, "items": [1, 2, 3]}';
      expect(countTokens(json)).toBeGreaterThan(10);
    });
  });

  describe('Multi-modal Content', () => {
    it('should estimate image token count', () => {
      // Approximate tokens for a standard image description
      const imageDescription = '[Image: 1024x768 screenshot]';
      expect(countTokens(imageDescription)).toBeGreaterThan(0);
    });

    it('should handle messages with image references', () => {
      const messages = [
        { role: 'user', content: 'What is in this image?' },
        { role: 'user', content: '[Image attached: diagram.png]' },
      ];
      const result = countMessageTokens(messages);
      expect(result.total).toBeGreaterThan(8);
    });
  });

  describe('Performance', () => {
    it('should count tokens efficiently for large texts', () => {
      // Use exact 4-char words so each word is 1 token
      const largeText = 'word'.repeat(10000);
      const start = performance.now();
      const count = countTokens(largeText);
      const duration = performance.now() - start;

      // 'word' is exactly 4 chars, so each word is 1 token
      expect(count).toBe(10000);
      expect(duration).toBeLessThan(100); // Should complete in under 100ms
    });
  });
});
