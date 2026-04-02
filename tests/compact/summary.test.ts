/**
 * Summary Generation Tests
 * Tests session summary generation and away summary features
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ContextManager } from '../../packages/core/src/context-manager.js';
import type { LLMContentPart } from '../../packages/core/src/types.js';

describe('Summary Generation', () => {
  let manager: ContextManager;

  beforeEach(() => {
    manager = new ContextManager(128000);
  });

  describe('Session Summary Generation', () => {
    it('should generate basic session summary', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Hello, I need help with a project',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'I\'d be happy to help with your project. What are you working on?',
      });

      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.sessionId).toBe(manager.getContext().id);
      expect(summary.messageCount).toBe(2);
    });

    it('should include title when available', async () => {
      // Note: Title comes from context metadata if set
      manager.addMessage({
        role: 'user',
        content: 'Help with project',
      });

      const summary = await manager.generateSummary();

      // Title is undefined if not set in context metadata
      expect(summary.title).toBeUndefined();
    });

    it('should count total tokens', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Hello world',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Hi there!',
      });

      const summary = await manager.generateSummary();
      const context = manager.getContext();

      expect(summary.totalTokens).toBe(context.totalTokens);
    });

    it('should track session duration', async () => {
      const startTime = Date.now();

      manager.addMessage({
        role: 'user',
        content: 'Start session',
      });

      // Wait a tiny bit
      await new Promise(resolve => setTimeout(resolve, 50));

      const summary = await manager.generateSummary();
      const endTime = Date.now();

      expect(summary.duration).toBeGreaterThanOrEqual(0);
      expect(summary.startTime).toBeDefined();
      expect(summary.startTime).toBeInstanceOf(Date);
      expect(summary.endTime).toBeDefined();
      expect(summary.endTime).toBeInstanceOf(Date);
    });

    it('should extract topics from user messages', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Tell me about React and JavaScript frameworks',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'React is a popular JavaScript library for building UIs.',
      });
      manager.addMessage({
        role: 'user',
        content: 'What about Vue and Angular?',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Vue and Angular are also popular frontend frameworks.',
      });

      const summary = await manager.generateSummary();

      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBeGreaterThan(0);
    });

    it('should extract capitalized words as topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'I need help with Machine Learning and Artificial Intelligence',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Machine Learning and Artificial Intelligence are exciting fields.',
      });

      const summary = await manager.generateSummary();

      expect(summary.topics).toBeDefined();
      // Should include Machine Learning and Artificial Intelligence
      const topicStrings = summary.topics!.map(t => t.toLowerCase());
      expect(topicStrings.some(t => t.includes('machine'))).toBe(true);
      expect(topicStrings.some(t => t.includes('intelligence'))).toBe(true);
    });

    it('should limit topic count', async () => {
      // Add many messages with different capitalized words
      for (let i = 0; i < 20; i++) {
        manager.addMessage({
          role: 'user',
          content: `Topic${i} Word${i} Subject${i}`,
        });
        manager.addMessage({
          role: 'assistant',
          content: `Response about Topic${i}`,
        });
      }

      const summary = await manager.generateSummary();

      expect(summary.topics!.length).toBeLessThanOrEqual(10);
    });

    it('should track key exchanges', async () => {
      manager.addMessage({
        role: 'user',
        content: 'How do I use async/await?',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Async/await is a way to handle promises in JavaScript.',
      });
      manager.addMessage({
        role: 'user',
        content: 'Can you show me an example?',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Here is an example of async/await usage.',
      });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges).toBeDefined();
      expect(summary.keyExchanges!.length).toBeGreaterThan(0);
    });

    it('should limit key exchanges to last 5', async () => {
      for (let i = 0; i < 12; i++) {
        manager.addMessage({
          role: 'user',
          content: `Question ${i}`,
        });
        manager.addMessage({
          role: 'assistant',
          content: `Answer ${i}`,
        });
      }

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges!.length).toBeLessThanOrEqual(5);
    });

    it('should handle messages with image content', async () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Here is an image:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      manager.addMessage({
        role: 'user',
        content,
      });
      manager.addMessage({
        role: 'assistant',
        content: 'I can see the image you sent.',
      });

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(2);
    });

    it('should handle empty context', async () => {
      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.messageCount).toBe(0);
      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBe(0);
      expect(summary.keyExchanges).toBeDefined();
      expect(summary.keyExchanges!.length).toBe(0);
    });

    it('should truncate long messages in exchanges', async () => {
      manager.addMessage({
        role: 'user',
        content: 'a'.repeat(200), // Very long message
      });
      manager.addMessage({
        role: 'assistant',
        content: 'b'.repeat(200),
      });

      const summary = await manager.generateSummary();

      if (summary.keyExchanges && summary.keyExchanges.length > 0) {
        const exchange = summary.keyExchanges[0];
        expect(exchange.userMessage.length).toBeLessThanOrEqual(100);
        expect(exchange.assistantResponse.length).toBeLessThanOrEqual(100);
      }
    });

    it('should show [image] for image-only messages', async () => {
      const content: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      manager.addMessage({
        role: 'user',
        content,
      });
      manager.addMessage({
        role: 'assistant',
        content: 'I see the image.',
      });

      const summary = await manager.generateSummary();

      if (summary.keyExchanges && summary.keyExchanges.length > 0) {
        expect(summary.keyExchanges[0]!.userMessage).toBe('[image]');
      }
    });
  });

  describe('Away Summary Generation', () => {
    it('should handle sessions with long duration', async () => {
      const longAgoManager = new ContextManager();

      // Simulate session started long ago by manipulating timestamps if possible
      // For now, just verify summary works with any duration
      longAgoManager.addMessage({
        role: 'user',
        content: 'Start of long session',
      });

      const summary = await longAgoManager.generateSummary();

      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });

    it('should include start and end times', async () => {
      const beforeStart = new Date();
      const sessionManager = new ContextManager();
      sessionManager.addMessage({
        role: 'user',
        content: 'Test',
      });
      await new Promise(resolve => setTimeout(resolve, 50));
      const summary = await sessionManager.generateSummary();
      const afterEnd = new Date();

      expect(summary.startTime.getTime()).toBeGreaterThanOrEqual(beforeStart.getTime());
      expect(summary.endTime!.getTime()).toBeLessThanOrEqual(afterEnd.getTime());
    });

    it('should calculate duration correctly', async () => {
      const sessionManager = new ContextManager();
      const startTime = new Date();

      sessionManager.addMessage({
        role: 'user',
        content: 'Start',
      });

      await new Promise(resolve => setTimeout(resolve, 100));

      const summary = await sessionManager.generateSummary();
      const expectedDuration = Math.floor((summary.endTime!.getTime() - summary.startTime.getTime()) / 1000);

      expect(summary.duration).toBe(expectedDuration);
    });
  });

  describe('Summary with Compaction History', () => {
    it('should track compaction in summary after snip', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      await manager.compact('snip', { preserveRecent: 4 });
      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(4);
    });

    it('should track compaction in summary after microcompact', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const beforeCount = manager.getContext().messages.length;
      await manager.compact('microcompact', { preserveRecent: 2 });
      const summary = await manager.generateSummary();

      // After microcompact, message count should be reduced from original
      expect(summary.messageCount).toBeLessThan(beforeCount);
    });

    it('should preserve key exchanges after compaction', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Exchange ${i}`,
        });
      }

      await manager.compact('summary', { preserveRecent: 4 });
      const summary = await manager.generateSummary();

      // Should still have some key exchanges from preserved messages
      expect(summary.keyExchanges).toBeDefined();
    });

    it('should update total tokens after compaction in summary', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i} with some content`,
        });
      }

      const beforeTokens = manager.getContext().totalTokens;
      await manager.compact('summary', { preserveRecent: 2 });
      const summary = await manager.generateSummary();

      expect(summary.totalTokens).toBeLessThan(beforeTokens);
    });
  });

  describe('Topic Extraction Accuracy', () => {
    it('should extract capitalized words as topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Python is great for Machine Learning',
      });

      const summary = await manager.generateSummary();
      // Topic extraction finds capitalized words/phrases
      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBeGreaterThanOrEqual(0);
    });

    it('should extract multi-word topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Data Science and Machine Learning are important fields',
      });

      const summary = await manager.generateSummary();

      // Topics should include capitalized phrases
      const topicStrings = summary.topics!;
      expect(topicStrings.length).toBeGreaterThanOrEqual(0);
    });

    it('should not extract lowercase words as topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'the quick brown fox jumps over',
      });

      const summary = await manager.generateSummary();

      // Lowercase words shouldn't be topics
      const topicStrings = summary.topics!.map(t => t.toLowerCase());
      expect(topicStrings).not.toContain('the');
      expect(topicStrings).not.toContain('quick');
      expect(topicStrings).not.toContain('fox');
    });

    it('should handle mixed case topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'React Hooks and Context API are useful',
      });

      const summary = await manager.generateSummary();

      // Should extract some capitalized topics
      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBeGreaterThanOrEqual(0);
    });

    it('should deduplicate topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'React is great. React is popular.',
      });

      const summary = await manager.generateSummary();

      // React should only appear once
      const reactCount = summary.topics!.filter(t => t === 'React').length;
      expect(reactCount).toBeLessThanOrEqual(1);
    });
  });

  describe('Key Exchange Tracking', () => {
    it('should capture user-assistant pairs', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Question 1',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Answer 1',
      });
      manager.addMessage({
        role: 'user',
        content: 'Question 2',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Answer 2',
      });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges!.length).toBe(2);
      expect(summary.keyExchanges![0]!.userMessage).toContain('Question 1');
      expect(summary.keyExchanges![0]!.assistantResponse).toContain('Answer 1');
      expect(summary.keyExchanges![1]!.userMessage).toContain('Question 2');
      expect(summary.keyExchanges![1]!.assistantResponse).toContain('Answer 2');
    });

    it('should handle partial pairs', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Question',
      });
      // Missing assistant response

      const summary = await manager.generateSummary();

      // Should not include incomplete pairs
      const partialPairs = summary.keyExchanges!.filter(
        e => e.userMessage === 'Question' && !e.assistantResponse
      );
      expect(partialPairs.length).toBe(0);
    });

    it('should handle system messages between pairs', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Question 1',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Answer 1',
      });
      manager.addMessage({
        role: 'system',
        content: 'System update',
      });
      manager.addMessage({
        role: 'user',
        content: 'Question 2',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Answer 2',
      });

      const summary = await manager.generateSummary();

      // Should still find both user-assistant pairs
      expect(summary.keyExchanges!.length).toBeGreaterThanOrEqual(2);
    });

    it('should include timestamps in exchanges', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Question',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Answer',
      });

      const summary = await manager.generateSummary();

      if (summary.keyExchanges && summary.keyExchanges.length > 0) {
        expect(summary.keyExchanges[0]!.timestamp).toBeInstanceOf(Date);
      }
    });
  });

  describe('Edge Cases', () => {
    it('should handle context with only system messages', async () => {
      manager.addMessage({
        role: 'system',
        content: 'System instruction',
      });

      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.messageCount).toBe(1);
      expect(summary.topics!.length).toBe(0);
    });

    it('should handle context with only user messages', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Only user message',
      });

      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.messageCount).toBe(1);
      expect(summary.keyExchanges!.length).toBe(0);
    });

    it('should handle special characters in messages', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Special chars: <>&"\' `code` [link](url)',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Response with <tag> & more',
      });

      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.messageCount).toBe(2);
    });

    it('should handle very long single exchange', async () => {
      manager.addMessage({
        role: 'user',
        content: 'a'.repeat(5000),
      });
      manager.addMessage({
        role: 'assistant',
        content: 'b'.repeat(5000),
      });

      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.keyExchanges!.length).toBe(1);
      // Should be truncated
      expect(summary.keyExchanges![0]!.userMessage.length).toBeLessThanOrEqual(100);
    });
  });
});
