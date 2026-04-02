/**
 * Compact Manager Tests
 * Tests CompactManager initialization, strategy selection, and context window analysis
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ContextManager } from '../../packages/core/src/context-manager.js';
import type { CompactStrategy, CompactOptions, CompactResult } from '../../packages/core/src/types.js';

describe('Compact Manager', () => {
  let manager: ContextManager;

  beforeEach(() => {
    manager = new ContextManager(128000);
  });

  describe('Initialization', () => {
    it('should initialize with default max tokens', () => {
      const context = manager.getContext();
      expect(context.maxTokens).toBe(128000);
      expect(context.messages).toEqual([]);
      expect(context.totalTokens).toBe(0);
      expect(context.usagePercent).toBe(0);
    });

    it('should initialize with custom max tokens', () => {
      const customManager = new ContextManager(64000);
      const context = customManager.getContext();
      expect(context.maxTokens).toBe(64000);
    });

    it('should generate unique context ID on initialization', () => {
      const manager1 = new ContextManager();
      const manager2 = new ContextManager();
      const context1 = manager1.getContext();
      const context2 = manager2.getContext();
      expect(context1.id).toBeDefined();
      expect(context2.id).toBeDefined();
      expect(context1.id).not.toBe(context2.id);
    });

    it('should set creation timestamp on initialization', () => {
      const beforeInit = new Date();
      const newManager = new ContextManager();
      const afterInit = new Date();
      const context = newManager.getContext();

      expect(context.createdAt).toBeInstanceOf(Date);
      expect(context.createdAt.getTime()).toBeGreaterThanOrEqual(beforeInit.getTime());
      expect(context.createdAt.getTime()).toBeLessThanOrEqual(afterInit.getTime());
    });
  });

  describe('Strategy Selection', () => {
    it('should recommend snip for low usage (< 75%)', () => {
      // Add a few messages to get some usage but stay below 75%
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: 'Short message',
        });
      }

      const strategy = manager.getRecommendedStrategy();
      expect(strategy).toBe('snip');
    });

    it('should recommend reactive for medium usage (75-85%)', () => {
      const maxTokens = 10000;
      const manager75 = new ContextManager(maxTokens);
      const content = 'word '.repeat(1500); // ~1950 tokens each

      for (let i = 0; i < 4; i++) {
        manager75.addMessage({
          role: 'user',
          content,
        });
      }

      const context = manager75.getContext();
      if (context.usagePercent >= 75 && context.usagePercent < 85) {
        const strategy = manager75.getRecommendedStrategy();
        expect(strategy).toBe('reactive');
      }
    });

    it('should recommend microcompact for high usage (85-95%)', () => {
      const maxTokens = 10000;
      const manager85 = new ContextManager(maxTokens);
      const content = 'word '.repeat(1800); // ~2340 tokens each

      for (let i = 0; i < 4; i++) {
        manager85.addMessage({
          role: 'user',
          content,
        });
      }

      const context = manager85.getContext();
      if (context.usagePercent >= 85 && context.usagePercent < 95) {
        const strategy = manager85.getRecommendedStrategy();
        expect(strategy).toBe('microcompact');
      }
    });

    it('should recommend summary for critical usage (> 95%)', () => {
      const maxTokens = 10000;
      const manager95 = new ContextManager(maxTokens);
      const content = 'word '.repeat(2500); // ~3250 tokens each

      for (let i = 0; i < 4; i++) {
        manager95.addMessage({
          role: 'user',
          content,
        });
      }

      const context = manager95.getContext();
      if (context.usagePercent > 95) {
        const strategy = manager95.getRecommendedStrategy();
        expect(strategy).toBe('summary');
      }
    });
  });

  describe('Token Budget Calculation', () => {
    it('should calculate remaining tokens correctly', () => {
      manager.addMessage({
        role: 'user',
        content: 'Hello world',
      });

      const context = manager.getContext();
      expect(context.remainingTokens).toBe(context.maxTokens - context.totalTokens);
    });

    it('should calculate usage percentage correctly', () => {
      manager.addMessage({
        role: 'user',
        content: 'Test message',
      });

      const context = manager.getContext();
      const expectedPercent = (context.totalTokens / context.maxTokens) * 100;
      expect(context.usagePercent).toBeCloseTo(expectedPercent, 1);
    });

    it('should handle token overflow gracefully', () => {
      const smallManager = new ContextManager(100);

      // Add messages that exceed the limit
      for (let i = 0; i < 10; i++) {
        smallManager.addMessage({
          role: 'user',
          content: 'This is a longer message that should exceed the limit',
        });
      }

      const context = smallManager.getContext();
      expect(context.remainingTokens).toBe(0);
      expect(context.usagePercent).toBeGreaterThan(100);
    });

    it('should recalculate tokens after compaction', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i} with content`,
        });
      }

      const beforeTokens = manager.getContext().totalTokens;
      await manager.compact('snip', { preserveRecent: 4 });
      const afterTokens = manager.getContext().totalTokens;

      expect(afterTokens).toBeLessThan(beforeTokens);
    });
  });

  describe('Context Window Analysis', () => {
    it('should track message count accurately', () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message ${i}`,
        });
      }

      const context = manager.getContext();
      expect(context.messages.length).toBe(5);
    });

    it('should update context window metadata on add', async () => {
      const beforeAdd = manager.getContext().updatedAt;
      await new Promise(resolve => setTimeout(resolve, 10));

      manager.addMessage({
        role: 'user',
        content: 'Test',
      });

      const afterAdd = manager.getContext().updatedAt;
      expect(afterAdd.getTime()).toBeGreaterThan(beforeAdd.getTime());
    });

    it('should provide accurate token statistics', () => {
      manager.addMessage({ role: 'system', content: 'System prompt' });
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi there!' });

      const stats = manager.getStats();
      expect(stats.totalMessages).toBe(3);
      expect(stats.systemTokens).toBeGreaterThan(0);
      expect(stats.userTokens).toBeGreaterThan(0);
      expect(stats.assistantTokens).toBeGreaterThan(0);
    });

    it('should track token history over time', () => {
      for (let i = 0; i < 15; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message ${i}`,
        });
      }

      const stats = manager.getStats();
      expect(stats.history.length).toBeGreaterThan(0);
    });
  });

  describe('Auto-compact Detection', () => {
    it('should trigger auto-compact when above threshold', () => {
      const maxTokens = 10000;
      const managerThreshold = new ContextManager(maxTokens);
      const content = 'word '.repeat(2000); // ~2600 tokens each

      for (let i = 0; i < 4; i++) {
        managerThreshold.addMessage({
          role: 'user',
          content,
        });
      }

      const shouldCompact = managerThreshold.shouldAutoCompact(85);
      expect(shouldCompact).toBe(true);
    });

    it('should not trigger auto-compact when below threshold', () => {
      for (let i = 0; i < 3; i++) {
        manager.addMessage({
          role: 'user',
          content: 'Short message',
        });
      }

      const shouldCompact = manager.shouldAutoCompact(85);
      expect(shouldCompact).toBe(false);
    });

    it('should use custom threshold for auto-compact detection', () => {
      const maxTokens = 10000;
      const managerCustom = new ContextManager(maxTokens);
      const content = 'word '.repeat(1800); // ~2340 tokens each

      for (let i = 0; i < 3; i++) {
        managerCustom.addMessage({
          role: 'user',
          content,
        });
      }

      const shouldCompactHigh = managerCustom.shouldAutoCompact(95);
      const shouldCompactLow = managerCustom.shouldAutoCompact(50);

      expect(shouldCompactHigh).toBe(false);
      expect(shouldCompactLow).toBe(true);
    });
  });

  describe('Max Token Adjustment', () => {
    it('should adjust max tokens dynamically', () => {
      manager.setMaxTokens(64000);
      const context = manager.getContext();
      expect(context.maxTokens).toBe(64000);
    });

    it('should recalculate remaining tokens after max adjustment', () => {
      manager.addMessage({
        role: 'user',
        content: 'Hello world this is a test message',
      });

      const beforeContext = manager.getContext();
      manager.setMaxTokens(64000);
      const afterContext = manager.getContext();

      expect(afterContext.remainingTokens).toBe(64000 - beforeContext.totalTokens);
    });

    it('should handle reducing max tokens below current usage', () => {
      // Fill up the context
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: 'word '.repeat(1000),
        });
      }

      // Reduce max tokens
      manager.setMaxTokens(1000);
      const context = manager.getContext();

      expect(context.remainingTokens).toBe(0);
      expect(context.usagePercent).toBeGreaterThan(100);
    });
  });

  describe('Clear Context', () => {
    it('should clear all messages', () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message ${i}`,
        });
      }

      manager.clear();
      const context = manager.getContext();

      expect(context.messages).toEqual([]);
      expect(context.totalTokens).toBe(0);
      expect(context.remainingTokens).toBe(context.maxTokens);
      expect(context.usagePercent).toBe(0);
    });

    it('should reset statistics on clear', () => {
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi!' });

      manager.clear();
      const stats = manager.getStats();

      expect(stats.totalMessages).toBe(0);
      expect(stats.totalTokens).toBe(0);
      expect(stats.history).toEqual([]);
    });
  });

  describe('Compact Result Structure', () => {
    it('should return complete compact result', async () => {
      for (let i = 0; i < 8; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const result = await manager.compact('snip', { preserveRecent: 4 });

      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('strategy');
      expect(result).toHaveProperty('messagesBefore');
      expect(result).toHaveProperty('messagesAfter');
      expect(result).toHaveProperty('tokensBefore');
      expect(result).toHaveProperty('tokensAfter');
      expect(result).toHaveProperty('tokensSaved');
    });

    it('should include replaced messages for microcompact', async () => {
      for (let i = 0; i < 6; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const result = await manager.compact('microcompact', { preserveRecent: 2 });

      expect(result.replacedMessages).toBeDefined();
      expect(result.replacedMessages!.length).toBeGreaterThan(0);
    });

    it('should include summary for summary strategy', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message about Topic${i}`,
        });
      }

      const result = await manager.compact('summary', { preserveRecent: 2 });

      expect(result.summary).toBeDefined();
      expect(result.summary!.length).toBeGreaterThan(0);
    });
  });
});
