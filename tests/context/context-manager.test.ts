/**
 * Context Manager Tests
 * Comprehensive tests for ContextManager class covering:
 * - Context window tracking
 * - Message addition and token counting
 * - Stats tracking and history
 * - Auto-compaction thresholds
 * - Session lifecycle
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ContextManager, estimateTokenCount } from '../../packages/core/src/context-manager.js';
import type { ContextMessage, LLMContentPart } from '../../packages/core/src/types.js';

describe('ContextManager', () => {
  let manager: ContextManager;

  beforeEach(() => {
    manager = new ContextManager(128000);
  });

  describe('Initialization', () => {
    it('should initialize with default max tokens', () => {
      const context = manager.getContext();
      expect(context.maxTokens).toBe(128000);
      expect(context.totalTokens).toBe(0);
      expect(context.remainingTokens).toBe(128000);
      expect(context.usagePercent).toBe(0);
    });

    it('should initialize with custom max tokens', () => {
      const customManager = new ContextManager(64000);
      const context = customManager.getContext();
      expect(context.maxTokens).toBe(64000);
      expect(context.remainingTokens).toBe(64000);
    });

    it('should have unique context ID', () => {
      const manager1 = new ContextManager();
      const manager2 = new ContextManager();
      expect(manager1.getContext().id).not.toBe(manager2.getContext().id);
    });

    it('should track creation timestamp', () => {
      const before = new Date();
      const newManager = new ContextManager();
      const after = new Date();
      const context = newManager.getContext();

      expect(context.createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(context.createdAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe('Context Window Tracking', () => {
    it('should track total tokens correctly', () => {
      manager.addMessage({
        role: 'user',
        content: 'Hello, how are you?',
      });

      const context = manager.getContext();
      expect(context.totalTokens).toBeGreaterThan(0);
      expect(context.remainingTokens).toBe(context.maxTokens - context.totalTokens);
    });

    it('should calculate usage percentage', () => {
      manager.addMessage({
        role: 'user',
        content: 'This is a test message with some content',
      });

      const context = manager.getContext();
      const expectedPercent = (context.totalTokens / context.maxTokens) * 100;
      expect(context.usagePercent).toBeCloseTo(expectedPercent, 2);
    });

    it('should update timestamp on message addition', () => {
      const beforeAdd = manager.getContext().updatedAt;

      // Wait a tiny bit to ensure timestamp difference
      const startTime = Date.now();
      while (Date.now() - startTime < 10) {
        // Busy wait for 10ms
      }

      manager.addMessage({
        role: 'user',
        content: 'Test message',
      });

      const afterAdd = manager.getContext().updatedAt;
      expect(afterAdd.getTime()).toBeGreaterThan(beforeAdd.getTime());
    });

    it('should handle empty content', () => {
      const message = manager.addMessage({
        role: 'user',
        content: '',
      });

      expect(message.tokenCount).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Token Counting Accuracy', () => {
    it('should estimate simple text tokens', () => {
      const content = 'Hello world';
      const tokens = estimateTokenCount(content);
      expect(tokens).toBeGreaterThan(0);
      // ~1.3 tokens per word, 2 words = ~2.6, rounded up
      expect(tokens).toBeGreaterThanOrEqual(2);
    });

    it('should count code blocks as more tokens', () => {
      const plainText = 'This is a test with normal words';
      const codeBlock = '```\nfunction test() {\n  return true;\n}\n```';

      const plainTokens = estimateTokenCount(plainText);
      const codeTokens = estimateTokenCount(codeBlock);

      // Code blocks should add overhead
      expect(codeTokens).toBeGreaterThan(plainTokens);
    });

    it('should count inline code tokens', () => {
      const withoutCode = 'This is some text';
      const withCode = 'This is `some` text with `code`';

      const tokensWithout = estimateTokenCount(withoutCode);
      const tokensWith = estimateTokenCount(withCode);

      expect(tokensWith).toBeGreaterThan(tokensWithout);
    });

    it('should count URL tokens', () => {
      const withoutUrl = 'Visit our website';
      const withUrl = 'Visit https://example.com for more';

      const tokensWithout = estimateTokenCount(withoutUrl);
      const tokensWith = estimateTokenCount(withUrl);

      expect(tokensWith).toBeGreaterThan(tokensWithout);
    });

    it('should handle array content with images', () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Here is an image:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      const tokens = estimateTokenCount(content);
      // Should include base text tokens + 1000 for image
      expect(tokens).toBeGreaterThan(1000);
    });

    it('should handle multiple images', () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Images:' },
        { type: 'image', imageUrl: 'https://example.com/1.png' },
        { type: 'image', imageUrl: 'https://example.com/2.png' },
      ];

      const tokens = estimateTokenCount(content);
      // Should include 2000 for two images
      expect(tokens).toBeGreaterThanOrEqual(2000);
    });

    it('should handle long content', () => {
      const longContent = 'word '.repeat(1000);
      const tokens = estimateTokenCount(longContent);

      // ~1.3 tokens per word * 1000 words
      expect(tokens).toBeGreaterThan(1000);
    });
  });

  describe('Stats Tracking', () => {
    it('should track total message count', () => {
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi there!' });

      const stats = manager.getStats();
      expect(stats.totalMessages).toBe(2);
    });

    it('should track user vs assistant tokens', () => {
      manager.addMessage({ role: 'user', content: 'User message' });
      manager.addMessage({ role: 'assistant', content: 'Assistant response' });

      const stats = manager.getStats();
      expect(stats.userTokens).toBeGreaterThan(0);
      expect(stats.assistantTokens).toBeGreaterThan(0);
      expect(stats.totalTokens).toBe(stats.userTokens + stats.assistantTokens);
    });

    it('should track system tokens', () => {
      manager.addMessage({
        role: 'system',
        content: 'You are a helpful assistant',
      });

      const stats = manager.getStats();
      expect(stats.systemTokens).toBeGreaterThan(0);
    });

    it('should track image tokens', () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Here is an image:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      manager.addMessage({
        role: 'user',
        content,
      });

      const stats = manager.getStats();
      expect(stats.imageTokens).toBe(1000);
    });

    it('should track multiple image tokens', () => {
      const content: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/1.png' },
        { type: 'image', imageUrl: 'https://example.com/2.png' },
        { type: 'image', imageUrl: 'https://example.com/3.png' },
      ];

      manager.addMessage({
        role: 'user',
        content,
      });

      const stats = manager.getStats();
      expect(stats.imageTokens).toBe(3000);
    });

    it('should track tokens by model', () => {
      manager.addMessage({
        role: 'user',
        content: 'Message 1',
        metadata: { model: 'claude-3-5-sonnet', provider: 'anthropic' },
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Response',
        metadata: { model: 'claude-3-5-sonnet', provider: 'anthropic' },
      });

      const stats = manager.getStats();
      expect(stats.byModel['claude-3-5-sonnet']).toBeDefined();
      expect(stats.byModel['claude-3-5-sonnet']!.messages).toBe(2);
      expect(stats.byModel['claude-3-5-sonnet']!.tokens).toBeGreaterThan(0);
    });

    it('should track tokens by provider', () => {
      manager.addMessage({
        role: 'user',
        content: 'Message',
        metadata: { provider: 'openai', model: 'gpt-4' },
      });

      const stats = manager.getStats();
      expect(stats.byProvider['openai']).toBeDefined();
      expect(stats.byProvider['openai']!.messages).toBe(1);
    });

    it('should handle unknown provider/model', () => {
      manager.addMessage({
        role: 'user',
        content: 'Message without metadata',
      });

      const stats = manager.getStats();
      expect(stats.byProvider['unknown']).toBeDefined();
      expect(stats.byModel['unknown']).toBeDefined();
    });
  });

  describe('History Tracking', () => {
    it('should track history at intervals', () => {
      // Add 5 messages to trigger history entry
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message ${i}`,
        });
      }

      const stats = manager.getStats();
      expect(stats.history.length).toBeGreaterThanOrEqual(1);
    });

    it('should track token count in history', () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message ${i}`,
        });
      }

      const stats = manager.getStats();
      if (stats.history.length > 0) {
        expect(stats.history[0]!.totalTokens).toBeGreaterThan(0);
        expect(stats.history[0]!.messageCount).toBeGreaterThan(0);
      }
    });

    it('should track history timestamps', () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message ${i}`,
        });
      }

      const stats = manager.getStats();
      if (stats.history.length > 0) {
        expect(stats.history[0]!.timestamp).toBeInstanceOf(Date);
      }
    });
  });

  describe('Message Addition', () => {
    it('should add messages with generated IDs', () => {
      const message = manager.addMessage({
        role: 'user',
        content: 'Test',
      });

      expect(message.id).toBeDefined();
      expect(message.id.length).toBeGreaterThan(0);
    });

    it('should add messages with timestamps', () => {
      const beforeAdd = new Date();
      const message = manager.addMessage({
        role: 'user',
        content: 'Test',
      });
      const afterAdd = new Date();

      expect(message.timestamp.getTime()).toBeGreaterThanOrEqual(beforeAdd.getTime());
      expect(message.timestamp.getTime()).toBeLessThanOrEqual(afterAdd.getTime());
    });

    it('should calculate token count for message', () => {
      const message = manager.addMessage({
        role: 'user',
        content: 'Hello world',
      });

      expect(message.tokenCount).toBeGreaterThan(0);
    });

    it('should store metadata with messages', () => {
      const message = manager.addMessage({
        role: 'user',
        content: 'Test',
        metadata: {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet',
          customField: 'value',
        },
      });

      expect(message.metadata).toBeDefined();
      expect(message.metadata!.provider).toBe('anthropic');
      expect(message.metadata!.model).toBe('claude-3-5-sonnet');
    });
  });

  describe('Auto-Compaction Thresholds', () => {
    it('should detect when context should auto-compact at default threshold', () => {
      // Add many messages to approach threshold
      const longContent = 'word '.repeat(10000); // ~13000 tokens

      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: 'user',
          content: longContent,
        });
      }

      const context = manager.getContext();
      const shouldCompact = context.usagePercent >= 85;
      expect(shouldCompact).toBe(manager.shouldAutoCompact());
    });

    it('should detect at custom threshold', () => {
      const longContent = 'word '.repeat(5000);

      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: longContent,
        });
      }

      const context = manager.getContext();
      const customThreshold = context.usagePercent - 5;
      expect(manager.shouldAutoCompact(customThreshold)).toBe(true);
    });

    it('should not trigger below threshold', () => {
      manager.addMessage({
        role: 'user',
        content: 'Short message',
      });

      expect(manager.shouldAutoCompact()).toBe(false);
    });
  });

  describe('Recommended Strategy', () => {
    it('should recommend snip for low usage', () => {
      manager.addMessage({
        role: 'user',
        content: 'Short message',
      });

      expect(manager.getRecommendedStrategy()).toBe('snip');
    });

    it('should recommend reactive at 80% usage', () => {
      // Fill context to ~80%
      const maxTokens = 10000;
      const targetManager = new ContextManager(maxTokens);
      const content = 'word '.repeat(1500); // ~1950 tokens each

      for (let i = 0; i < 4; i++) {
        targetManager.addMessage({
          role: 'user',
          content,
        });
      }

      const strategy = targetManager.getRecommendedStrategy();
      expect(['reactive', 'microcompact', 'summary']).toContain(strategy);
    });

    it('should recommend microcompact at 90% usage', () => {
      const maxTokens = 10000;
      const targetManager = new ContextManager(maxTokens);
      const content = 'word '.repeat(2000); // ~2600 tokens each

      for (let i = 0; i < 4; i++) {
        targetManager.addMessage({
          role: 'user',
          content,
        });
      }

      const strategy = targetManager.getRecommendedStrategy();
      expect(['microcompact', 'summary']).toContain(strategy);
    });

    it('should recommend summary at 98% usage', () => {
      const maxTokens = 10000;
      const targetManager = new ContextManager(maxTokens);
      const content = 'word '.repeat(2500); // ~3250 tokens each

      for (let i = 0; i < 4; i++) {
        targetManager.addMessage({
          role: 'user',
          content,
        });
      }

      expect(targetManager.getRecommendedStrategy()).toBe('summary');
    });
  });

  describe('Context Clearing', () => {
    it('should clear all messages', () => {
      manager.addMessage({ role: 'user', content: 'Message 1' });
      manager.addMessage({ role: 'assistant', content: 'Response' });

      manager.clear();

      const context = manager.getContext();
      expect(context.messages.length).toBe(0);
      expect(context.totalTokens).toBe(0);
      expect(context.usagePercent).toBe(0);
    });

    it('should reset stats on clear', () => {
      manager.addMessage({ role: 'user', content: 'Message' });
      manager.clear();

      const stats = manager.getStats();
      expect(stats.totalMessages).toBe(0);
      expect(stats.totalTokens).toBe(0);
    });

    it('should reset history on clear', () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({ role: 'user', content: `Message ${i}` });
      }
      manager.clear();

      const stats = manager.getStats();
      expect(stats.history.length).toBe(0);
    });

    it('should reset remaining tokens on clear', () => {
      manager.addMessage({ role: 'user', content: 'Message using tokens' });
      const used = manager.getContext().totalTokens;

      manager.clear();

      const context = manager.getContext();
      expect(context.remainingTokens).toBe(context.maxTokens);
    });
  });

  describe('Max Tokens Setting', () => {
    it('should update max tokens', () => {
      manager.setMaxTokens(64000);
      expect(manager.getContext().maxTokens).toBe(64000);
    });

    it('should recalculate remaining tokens', () => {
      manager.addMessage({ role: 'user', content: 'Message using some tokens' });
      const usedTokens = manager.getContext().totalTokens;

      manager.setMaxTokens(64000);
      expect(manager.getContext().remainingTokens).toBe(64000 - usedTokens);
    });

    it('should recalculate usage percent', () => {
      manager.addMessage({ role: 'user', content: 'Message' });
      const originalPercent = manager.getContext().usagePercent;

      manager.setMaxTokens(64000);
      const newPercent = manager.getContext().usagePercent;

      // With smaller max, percent should increase
      expect(newPercent).toBeGreaterThanOrEqual(originalPercent);
    });
  });

  describe('Image Stripping', () => {
    it('should strip images from messages', () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Here is an image:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      manager.addMessage({ role: 'user', content });
      const beforeStats = manager.getStats();
      expect(beforeStats.imageTokens).toBe(1000);

      const stripped = manager.stripImages();
      expect(stripped).toBe(1);

      const afterStats = manager.getStats();
      expect(afterStats.imageTokens).toBe(0);
    });

    it('should replace images with placeholder text', () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Here is an image:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      const message = manager.addMessage({ role: 'user', content });
      manager.stripImages();

      const msgContent = manager.getContext().messages[0]!.content as LLMContentPart[];
      const placeholder = msgContent.find(p => p.type === 'text' && p.text?.includes('image removed'));
      expect(placeholder).toBeDefined();
    });

    it('should strip images from specific messages only', () => {
      const content1: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/1.png' },
      ];
      const content2: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/2.png' },
      ];

      const msg1 = manager.addMessage({ role: 'user', content: content1 });
      manager.addMessage({ role: 'user', content: content2 });

      manager.stripImages([msg1.id]);

      const messages = manager.getContext().messages;
      const msg1Content = messages[0]!.content as LLMContentPart[];
      const msg2Content = messages[1]!.content as LLMContentPart[];

      expect(msg1Content.some(p => p.type === 'image')).toBe(false);
      expect(msg2Content.some(p => p.type === 'image')).toBe(true);
    });

    it('should handle messages without images', () => {
      manager.addMessage({ role: 'user', content: 'Just text' });
      const stripped = manager.stripImages();
      expect(stripped).toBe(0);
    });
  });
});
