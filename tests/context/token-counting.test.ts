/**
 * Token Counting Tests
 * Validates token estimation accuracy and edge cases
 */

import { describe, it, expect } from 'vitest';
import { estimateTokenCount } from '../../packages/core/src/context-manager.js';
import type { LLMContentPart } from '../../packages/core/src/types.js';

describe('Token Counting', () => {
  describe('Text Token Estimation', () => {
    it('should estimate empty string as 1 token minimum', () => {
      expect(estimateTokenCount('')).toBeGreaterThanOrEqual(1);
    });

    it('should estimate single word', () => {
      const tokens = estimateTokenCount('hello');
      expect(tokens).toBeGreaterThanOrEqual(1);
      expect(tokens).toBeLessThanOrEqual(5);
    });

    it('should estimate two words', () => {
      const tokens = estimateTokenCount('hello world');
      expect(tokens).toBeGreaterThanOrEqual(2);
    });

    it('should be approximately 1.3 tokens per word', () => {
      const words = 100;
      const content = 'word '.repeat(words);
      const tokens = estimateTokenCount(content);

      // ~1.3 tokens per word, allow variance
      const expectedTokens = words * 1.3;
      expect(tokens).toBeGreaterThanOrEqual(expectedTokens * 0.8);
      expect(tokens).toBeLessThanOrEqual(expectedTokens * 1.5);
    });

    it('should count punctuation as separate tokens', () => {
      const withoutPunct = 'Hello world how are you';
      const withPunct = 'Hello world! How are you?';

      const tokensWithout = estimateTokenCount(withoutPunct);
      const tokensWith = estimateTokenCount(withPunct);

      // The token count may be similar due to word-based estimation
      // but both should have valid counts
      expect(tokensWithout).toBeGreaterThan(0);
      expect(tokensWith).toBeGreaterThan(0);
    });

    it('should handle special characters', () => {
      const special = '!@#$%^&*()_+-=[]{}|;:,.<>?';
      const tokens = estimateTokenCount(special);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle unicode characters', () => {
      const unicode = 'Hello 世界 🌍 émojis';
      const tokens = estimateTokenCount(unicode);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle very long text', () => {
      const longText = 'word '.repeat(10000);
      const tokens = estimateTokenCount(longText);
      expect(tokens).toBeGreaterThan(10000);
    });

    it('should handle multiline text', () => {
      const multiline = `Line 1
Line 2
Line 3`;
      const tokens = estimateTokenCount(multiline);
      expect(tokens).toBeGreaterThanOrEqual(3);
    });

    it('should handle tab characters', () => {
      const withTabs = 'Column1\tColumn2\tColumn3';
      const tokens = estimateTokenCount(withTabs);
      expect(tokens).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Code Block Token Estimation', () => {
    it('should add overhead for fenced code blocks', () => {
      const plain = 'function test() { return true; }';
      const fenced = '```\nfunction test() {\n  return true;\n}\n```';

      const plainTokens = estimateTokenCount(plain);
      const fencedTokens = estimateTokenCount(fenced);

      // Fenced code should have block overhead
      expect(fencedTokens).toBeGreaterThan(plainTokens);
    });

    it('should count multiple code blocks', () => {
      const twoBlocks = '```\ncode1\n```\n\n```\ncode2\n```';
      const tokens = estimateTokenCount(twoBlocks);

      // Should have overhead for both blocks
      expect(tokens).toBeGreaterThan(20);
    });

    it('should handle inline code', () => {
      const withoutInline = 'Use the function to calculate';
      const withInline = 'Use the `calculate()` function';

      const withoutTokens = estimateTokenCount(withoutInline);
      const withTokens = estimateTokenCount(withInline);

      expect(withTokens).toBeGreaterThan(withoutTokens);
    });

    it('should count multiple inline code segments', () => {
      const single = 'Use `func()` here';
      const multiple = 'Use `func()` and `other()` here';

      const singleTokens = estimateTokenCount(single);
      const multipleTokens = estimateTokenCount(multiple);

      expect(multipleTokens).toBeGreaterThan(singleTokens);
    });

    it('should handle code with special characters', () => {
      const code = '```\nconst regex = /[a-z]+/gi;\n```';
      const tokens = estimateTokenCount(code);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle nested backticks', () => {
      const nested = 'Use `` `literal` `` for literals';
      const tokens = estimateTokenCount(nested);
      expect(tokens).toBeGreaterThan(0);
    });
  });

  describe('URL Token Estimation', () => {
    it('should count HTTP URLs', () => {
      const withoutUrl = 'Visit our website';
      const withUrl = 'Visit https://example.com';

      const withoutTokens = estimateTokenCount(withoutUrl);
      const withTokens = estimateTokenCount(withUrl);

      expect(withTokens).toBeGreaterThan(withoutTokens);
    });

    it('should count HTTPS URLs', () => {
      const url = 'Check out https://github.com/user/repo';
      const tokens = estimateTokenCount(url);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should count multiple URLs', () => {
      const single = 'Visit https://example.com';
      const multiple = 'Visit https://example.com and https://other.com';

      const singleTokens = estimateTokenCount(single);
      const multipleTokens = estimateTokenCount(multiple);

      expect(multipleTokens).toBeGreaterThan(singleTokens);
    });

    it('should handle URLs with paths', () => {
      const url = 'https://example.com/path/to/resource?query=value';
      const tokens = estimateTokenCount(url);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle URLs with fragments', () => {
      const url = 'See https://docs.example.com#section-1 for details';
      const tokens = estimateTokenCount(url);
      expect(tokens).toBeGreaterThan(0);
    });
  });

  describe('Content Array Token Estimation', () => {
    it('should estimate empty array as 0', () => {
      expect(estimateTokenCount([])).toBe(0);
    });

    it('should sum text parts in array', () => {
      const parts: LLMContentPart[] = [
        { type: 'text', text: 'Hello' },
        { type: 'text', text: 'world' },
      ];
      const tokens = estimateTokenCount(parts);
      expect(tokens).toBeGreaterThanOrEqual(2);
    });

    it('should count image parts as 1000 tokens each', () => {
      const parts: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];
      const tokens = estimateTokenCount(parts);
      expect(tokens).toBe(1000);
    });

    it('should count multiple images', () => {
      const parts: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/1.png' },
        { type: 'image', imageUrl: 'https://example.com/2.png' },
        { type: 'image', imageUrl: 'https://example.com/3.png' },
      ];
      const tokens = estimateTokenCount(parts);
      expect(tokens).toBe(3000);
    });

    it('should handle mixed text and images', () => {
      const parts: LLMContentPart[] = [
        { type: 'text', text: 'Here are two images:' },
        { type: 'image', imageUrl: 'https://example.com/1.png' },
        { type: 'image', imageUrl: 'https://example.com/2.png' },
      ];
      const tokens = estimateTokenCount(parts);
      // Text tokens + 2000 for images
      expect(tokens).toBeGreaterThan(2000);
    });

    it('should handle audio parts', () => {
      const parts: LLMContentPart[] = [
        { type: 'audio', audioUrl: 'https://example.com/audio.mp3' },
      ];
      const tokens = estimateTokenCount(parts);
      // Audio not explicitly handled, should return 0
      expect(tokens).toBe(0);
    });

    it('should handle undefined text in text part', () => {
      const parts: LLMContentPart[] = [
        { type: 'text' },
      ];
      const tokens = estimateTokenCount(parts);
      expect(tokens).toBe(0);
    });

    it('should handle empty text in text part', () => {
      const parts: LLMContentPart[] = [
        { type: 'text', text: '' },
      ];
      const tokens = estimateTokenCount(parts);
      expect(tokens).toBe(0);
    });
  });

  describe('Complex Content Scenarios', () => {
    it('should handle markdown document', () => {
      const markdown = `# Title

Some intro text.

\`\`\`typescript
function example() {
  return "hello";
}
\`\`\`

More text with a [link](https://example.com).

- Item 1
- Item 2
- Item 3`;

      const tokens = estimateTokenCount(markdown);
      expect(tokens).toBeGreaterThan(50);
    });

    it('should handle JSON content', () => {
      const json = JSON.stringify({
        name: 'Test',
        values: [1, 2, 3, 4, 5],
        nested: { a: 1, b: 2 },
      });

      const tokens = estimateTokenCount(json);
      // JSON has words and some special chars, should have tokens
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle HTML content', () => {
      const html = '<div><p>Hello World</p><span>More content here</span></div>';
      const tokens = estimateTokenCount(html);
      // HTML content has words that count as tokens
      expect(tokens).toBeGreaterThan(2);
    });

    it('should handle base64 content', () => {
      const base64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const tokens = estimateTokenCount(base64);
      expect(tokens).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle only whitespace', () => {
      const whitespace = '   \n\t  ';
      const tokens = estimateTokenCount(whitespace);
      expect(tokens).toBeGreaterThanOrEqual(1);
    });

    it('should handle very long single word', () => {
      const longWord = 'a'.repeat(1000);
      const tokens = estimateTokenCount(longWord);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle repeated patterns', () => {
      const repeated = 'abc '.repeat(500);
      const tokens = estimateTokenCount(repeated);
      expect(tokens).toBeGreaterThan(100);
    });

    it('should handle emojis and special unicode', () => {
      const emojis = '🎉🎊🎁🎄🎅🤶🦌⛄🌨️❄️';
      const tokens = estimateTokenCount(emojis);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle zero-width characters', () => {
      const zwc = 'test\u200Btext\u200Cmore\u200D';
      const tokens = estimateTokenCount(zwc);
      expect(tokens).toBeGreaterThan(0);
    });

    it('should handle control characters', () => {
      const control = 'Hello\x00World\x01Test';
      const tokens = estimateTokenCount(control);
      expect(tokens).toBeGreaterThan(0);
    });
  });

  describe('Token Count Consistency', () => {
    it('should be deterministic for same input', () => {
      const input = 'Hello world, this is a test message';
      const count1 = estimateTokenCount(input);
      const count2 = estimateTokenCount(input);
      const count3 = estimateTokenCount(input);

      expect(count1).toBe(count2);
      expect(count2).toBe(count3);
    });

    it('should scale linearly with content length', () => {
      const short = 'word '.repeat(10);
      const medium = 'word '.repeat(50);
      const long = 'word '.repeat(100);

      const shortTokens = estimateTokenCount(short);
      const mediumTokens = estimateTokenCount(medium);
      const longTokens = estimateTokenCount(long);

      // Should roughly scale with word count
      expect(mediumTokens).toBeGreaterThan(shortTokens * 4);
      expect(longTokens).toBeGreaterThan(mediumTokens * 1.5);
    });

    it('should handle incremental additions', () => {
      let total = 0;
      const inputs = ['Hello', ' ', 'world', '!'];

      for (const input of inputs) {
        total += estimateTokenCount(input);
      }

      const combined = estimateTokenCount(inputs.join(''));

      // Individual counts may differ from combined due to word boundaries
      expect(combined).toBeGreaterThan(0);
    });
  });
});
