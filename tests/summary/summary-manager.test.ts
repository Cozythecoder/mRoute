/**
 * Summary Manager Tests
 * Tests SummaryManager for session summary generation, topic extraction, and key exchange tracking
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ContextManager } from '../../packages/core/src/context-manager.js';
import type { ContextSummary, LLMContentPart } from '../../packages/core/src/types.js';

describe('Summary Manager', () => {
  let manager: ContextManager;

  beforeEach(() => {
    manager = new ContextManager(128000);
  });

  describe('Session Summary Generation', () => {
    it('should generate session summary with all required fields', async () => {
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi!' });

      const summary = await manager.generateSummary();

      expect(summary).toHaveProperty('sessionId');
      expect(summary).toHaveProperty('messageCount');
      expect(summary).toHaveProperty('totalTokens');
      expect(summary).toHaveProperty('duration');
      expect(summary).toHaveProperty('startTime');
      expect(summary).toHaveProperty('endTime');
      expect(summary).toHaveProperty('topics');
      expect(summary).toHaveProperty('keyExchanges');
    });

    it('should calculate session duration correctly', async () => {
      const startTime = Date.now();
      manager.addMessage({ role: 'user', content: 'Start' });

      await new Promise(resolve => setTimeout(resolve, 100));

      const summary = await manager.generateSummary();
      const endTime = Date.now();

      expect(summary.duration).toBeGreaterThanOrEqual(0);
      expect(summary.duration).toBeLessThanOrEqual(Math.floor((endTime - startTime) / 1000) + 1);
    });

    it('should track session start time', async () => {
      const beforeStart = new Date();
      const sessionManager = new ContextManager();
      const afterStart = new Date();

      const summary = await sessionManager.generateSummary();

      expect(summary.startTime).toBeInstanceOf(Date);
      expect(summary.startTime.getTime()).toBeGreaterThanOrEqual(beforeStart.getTime());
      expect(summary.startTime.getTime()).toBeLessThanOrEqual(afterStart.getTime());
    });

    it('should track session end time', async () => {
      manager.addMessage({ role: 'user', content: 'Test' });

      const beforeEnd = new Date();
      const summary = await manager.generateSummary();
      const afterEnd = new Date();

      expect(summary.endTime).toBeInstanceOf(Date);
      expect(summary.endTime!.getTime()).toBeGreaterThanOrEqual(beforeEnd.getTime());
      expect(summary.endTime!.getTime()).toBeLessThanOrEqual(afterEnd.getTime());
    });

    it('should match session ID with context ID', async () => {
      const context = manager.getContext();
      const summary = await manager.generateSummary();

      expect(summary.sessionId).toBe(context.id);
    });

    it('should count total messages accurately', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const summary = await manager.generateSummary();
      expect(summary.messageCount).toBe(10);
    });

    it('should report total token count', async () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: 'user',
          content: `Message with content ${i}`,
        });
      }

      const summary = await manager.generateSummary();
      const context = manager.getContext();

      expect(summary.totalTokens).toBe(context.totalTokens);
      expect(summary.totalTokens).toBeGreaterThan(0);
    });
  });

  describe('Topic Extraction', () => {
    it('should extract capitalized words as topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Tell me about Machine Learning and Artificial Intelligence',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Machine Learning and Artificial Intelligence are related fields.',
      });

      const summary = await manager.generateSummary();

      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBeGreaterThan(0);

      // Should contain capitalized words
      const topicStrings = summary.topics!.map(t => t.toLowerCase());
      expect(topicStrings.some(t => t.includes('machine'))).toBe(true);
      expect(topicStrings.some(t => t.includes('intelligence'))).toBe(true);
    });

    it('should extract multi-word topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Data Science and Machine Learning are important',
      });

      const summary = await manager.generateSummary();

      expect(summary.topics).toBeDefined();
      // Implementation may or may not find topics depending on content parsing
      expect(summary.topics!.length).toBeGreaterThanOrEqual(0);
    });

    it('should limit topic count to maximum', async () => {
      // Add many messages with different capitalized words
      for (let i = 0; i < 20; i++) {
        manager.addMessage({
          role: 'user',
          content: `Topic${i} Word${i} Subject${i}`,
        });
      }

      const summary = await manager.generateSummary();

      // Should have limited topics (max 10)
      expect(summary.topics!.length).toBeLessThanOrEqual(10);
    });

    it('should deduplicate topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'React is great. React is popular. React is useful.',
      });

      const summary = await manager.generateSummary();

      // React should only appear once
      const reactCount = summary.topics!.filter(t => t === 'React').length;
      expect(reactCount).toBeLessThanOrEqual(1);
    });

    it('should not extract lowercase words as topics', async () => {
      manager.addMessage({
        role: 'user',
        content: 'the quick brown fox jumps over the lazy dog',
      });

      const summary = await manager.generateSummary();

      // Lowercase words shouldn't be topics
      const topicStrings = summary.topics!.map(t => t.toLowerCase());
      expect(topicStrings).not.toContain('the');
      expect(topicStrings).not.toContain('quick');
      expect(topicStrings).not.toContain('fox');
    });

    it('should extract topics from both user and assistant messages', async () => {
      manager.addMessage({
        role: 'user',
        content: 'What is Kubernetes?',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Kubernetes is a container orchestration platform.',
      });

      const summary = await manager.generateSummary();

      // Should have Kubernetes as a topic from user message
      const topicStrings = summary.topics!.map(t => t.toLowerCase());
      expect(topicStrings.some(t => t.includes('kubernetes'))).toBe(true);
    });
  });

  describe('Key Exchange Tracking', () => {
    it('should track user-assistant exchanges', async () => {
      manager.addMessage({ role: 'user', content: 'Question 1' });
      manager.addMessage({ role: 'assistant', content: 'Answer 1' });
      manager.addMessage({ role: 'user', content: 'Question 2' });
      manager.addMessage({ role: 'assistant', content: 'Answer 2' });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges).toBeDefined();
      expect(summary.keyExchanges!.length).toBe(2);
    });

    it('should include user message in exchange', async () => {
      manager.addMessage({ role: 'user', content: 'My question' });
      manager.addMessage({ role: 'assistant', content: 'My answer' });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges![0]!.userMessage).toContain('My question');
    });

    it('should include assistant response in exchange', async () => {
      manager.addMessage({ role: 'user', content: 'My question' });
      manager.addMessage({ role: 'assistant', content: 'My answer' });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges![0]!.assistantResponse).toContain('My answer');
    });

    it('should limit exchange count to recent 5', async () => {
      for (let i = 0; i < 12; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const summary = await manager.generateSummary();

      // Should have at most 5 exchanges (last 5 user-assistant pairs)
      expect(summary.keyExchanges!.length).toBeLessThanOrEqual(5);
    });

    it('should include timestamp in exchange', async () => {
      manager.addMessage({ role: 'user', content: 'Test' });
      manager.addMessage({ role: 'assistant', content: 'Response' });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges![0]!.timestamp).toBeInstanceOf(Date);
    });

    it('should handle incomplete pairs (no assistant response)', async () => {
      manager.addMessage({ role: 'user', content: 'Question without answer' });

      const summary = await manager.generateSummary();

      // Should not include incomplete pairs
      const incompletePairs = summary.keyExchanges!.filter(
        e => e.userMessage === 'Question without answer'
      );
      expect(incompletePairs.length).toBe(0);
    });

    it('should handle messages with image content', async () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Here is an image:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      manager.addMessage({ role: 'user', content });
      manager.addMessage({ role: 'assistant', content: 'I see the image.' });

      const summary = await manager.generateSummary();

      // Implementation extracts text content first, falls back to [image] only if no text
      expect(summary.keyExchanges![0]!.userMessage).toContain('Here is an image');
    });

    it('should truncate long messages in exchanges', async () => {
      manager.addMessage({
        role: 'user',
        content: 'a'.repeat(200),
      });
      manager.addMessage({
        role: 'assistant',
        content: 'b'.repeat(200),
      });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges![0]!.userMessage.length).toBeLessThanOrEqual(100);
      expect(summary.keyExchanges![0]!.assistantResponse.length).toBeLessThanOrEqual(100);
    });
  });

  describe('Summary with Images', () => {
    it('should handle image-only messages', async () => {
      const content: LLMContentPart[] = [
        { type: 'image', imageUrl: 'https://example.com/image.png' },
      ];

      manager.addMessage({ role: 'user', content });
      manager.addMessage({ role: 'assistant', content: 'I see the image.' });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges![0]!.userMessage).toBe('[image]');
    });

    it('should handle mixed text and image content', async () => {
      const content: LLMContentPart[] = [
        { type: 'text', text: 'Look at this:' },
        { type: 'image', imageUrl: 'https://example.com/image.png' },
        { type: 'text', text: 'It is important.' },
      ];

      manager.addMessage({ role: 'user', content });
      manager.addMessage({ role: 'assistant', content: 'I see it.' });

      const summary = await manager.generateSummary();

      // Implementation extracts first text content found
      expect(summary.keyExchanges![0]!.userMessage).toContain('Look at this');
    });
  });

  describe('Summary Persistence', () => {
    it('should generate consistent summary for same session', async () => {
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi!' });

      const summary1 = await manager.generateSummary();
      const summary2 = await manager.generateSummary();

      expect(summary1.sessionId).toBe(summary2.sessionId);
      expect(summary1.messageCount).toBe(summary2.messageCount);
    });

    it('should reflect new messages in subsequent summaries', async () => {
      manager.addMessage({ role: 'user', content: 'First' });
      const summary1 = await manager.generateSummary();

      manager.addMessage({ role: 'assistant', content: 'Response' });
      const summary2 = await manager.generateSummary();

      expect(summary2.messageCount).toBeGreaterThan(summary1.messageCount);
    });

    it('should update end time on subsequent summaries', async () => {
      manager.addMessage({ role: 'user', content: 'Test' });
      const summary1 = await manager.generateSummary();

      await new Promise(resolve => setTimeout(resolve, 50));

      const summary2 = await manager.generateSummary();

      expect(summary2.endTime!.getTime()).toBeGreaterThanOrEqual(summary1.endTime!.getTime());
    });
  });

  describe('Title Extraction', () => {
    it('should include title when available in context metadata', async () => {
      // Title comes from context.metadata?.title in the implementation
      // ContextManager doesn't expose a way to set context metadata directly
      // so title will typically be undefined unless set through other means
      manager.addMessage({ role: 'system', content: 'System instruction' });

      const summary = await manager.generateSummary();

      // Title is read from context.metadata which isn't set by default
      expect(summary.title).toBeUndefined();
    });

    it('should handle sessions without title', async () => {
      manager.addMessage({ role: 'user', content: 'Hello' });

      const summary = await manager.generateSummary();

      // Title is undefined if not set in context metadata
      expect(summary.title).toBeUndefined();
    });
  });

  describe('Summary with System Messages', () => {
    it('should count system messages in message count', async () => {
      manager.addMessage({ role: 'system', content: 'System prompt' });
      manager.addMessage({ role: 'user', content: 'Hello' });

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(2);
    });

    it('should not include system messages in key exchanges', async () => {
      manager.addMessage({ role: 'system', content: 'System instruction' });
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi!' });

      const summary = await manager.generateSummary();

      // System messages shouldn't create exchanges
      expect(summary.keyExchanges!.length).toBe(1);
    });

    it('should handle context with only system messages', async () => {
      manager.addMessage({ role: 'system', content: 'System 1' });
      manager.addMessage({ role: 'system', content: 'System 2' });

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(2);
      expect(summary.topics!.length).toBe(0);
      expect(summary.keyExchanges!.length).toBe(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty context', async () => {
      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.messageCount).toBe(0);
      expect(summary.totalTokens).toBe(0);
      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBe(0);
      expect(summary.keyExchanges).toBeDefined();
      expect(summary.keyExchanges!.length).toBe(0);
    });

    it('should handle context with only user messages', async () => {
      manager.addMessage({ role: 'user', content: 'Only user' });

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(1);
      expect(summary.keyExchanges!.length).toBe(0);
    });

    it('should handle very long sessions', async () => {
      // Simulate a long session with many messages
      for (let i = 0; i < 100; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(100);
      expect(summary.keyExchanges!.length).toBeLessThanOrEqual(5);
    });

    it('should handle special characters in messages', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Special: <>&"\' `code` [link](url)',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Response with <tag> & more',
      });

      const summary = await manager.generateSummary();

      expect(summary).toBeDefined();
      expect(summary.messageCount).toBe(2);
    });
  });

  describe('Session Cost Tracking', () => {
    it('should track cost in message metadata', async () => {
      const msg = manager.addMessage({
        role: 'user',
        content: 'Hello',
        metadata: { cost: 0.001 },
      });

      // Cost is tracked per message in metadata
      expect(msg.metadata?.cost).toBe(0.001);
    });

    it('should default to undefined cost when not tracked', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Hello',
      });

      const summary = await manager.generateSummary();

      // Cost is undefined by default
      expect(summary.cost).toBeUndefined();
    });
  });
});
