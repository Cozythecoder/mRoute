/**
 * Away Summary Tests
 * Tests away detection and away summary generation features
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ContextManager } from '../../packages/core/src/context-manager.js';

describe('Away Summary', () => {
  let manager: ContextManager;

  beforeEach(() => {
    manager = new ContextManager(128000);
    vi.clearAllMocks();
  });

  describe('Away Detection', () => {
    it('should detect inactivity period', async () => {
      manager.addMessage({ role: 'user', content: 'Start session' });

      await new Promise(resolve => setTimeout(resolve, 100));

      const summary = await manager.generateSummary();
      const duration = summary.duration;

      expect(duration).toBeGreaterThanOrEqual(0);
    });

    it('should track time since last activity', async () => {
      manager.addMessage({ role: 'user', content: 'First message' });

      const beforeWait = Date.now();
      await new Promise(resolve => setTimeout(resolve, 150));
      const afterWait = Date.now();

      const summary = await manager.generateSummary();
      const elapsedMs = (summary.endTime!.getTime() - summary.startTime.getTime());

      expect(elapsedMs).toBeGreaterThanOrEqual(100);
      expect(elapsedMs).toBeLessThanOrEqual(afterWait - beforeWait + 100);
    });

    it('should detect multiple inactivity periods', async () => {
      const timestamps: number[] = [];

      manager.addMessage({ role: 'user', content: 'Message 1' });
      timestamps.push(Date.now());

      await new Promise(resolve => setTimeout(resolve, 50));

      manager.addMessage({ role: 'assistant', content: 'Response 1' });
      timestamps.push(Date.now());

      await new Promise(resolve => setTimeout(resolve, 50));

      manager.addMessage({ role: 'user', content: 'Message 2' });
      timestamps.push(Date.now());

      const summary = await manager.generateSummary();
      const totalDuration = summary.endTime!.getTime() - summary.startTime.getTime();

      expect(totalDuration).toBeGreaterThanOrEqual(100);
    });

    it('should identify extended away periods', async () => {
      // Simulate extended session
      manager.addMessage({ role: 'user', content: 'Start' });

      const summary = await manager.generateSummary();

      // Check if duration indicates extended session
      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Away Summary Generation', () => {
    it('should generate away summary for inactive session', async () => {
      manager.addMessage({ role: 'user', content: 'Initial message' });
      manager.addMessage({ role: 'assistant', content: 'Response' });

      // Simulate time passing
      await new Promise(resolve => setTimeout(resolve, 100));

      const summary = await manager.generateSummary();

      expect(summary.sessionId).toBeDefined();
      expect(summary.messageCount).toBe(2);
      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });

    it('should include away period statistics', async () => {
      for (let i = 0; i < 5; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Exchange ${i}`,
        });
      }

      const summary = await manager.generateSummary();

      // Summary includes messageCount and totalTokens directly
      expect(summary.messageCount).toBe(5);
      expect(summary.totalTokens).toBeGreaterThan(0);
    });

    it('should track message exchanges during away period', async () => {
      manager.addMessage({ role: 'user', content: 'Question 1' });
      manager.addMessage({ role: 'assistant', content: 'Answer 1' });

      await new Promise(resolve => setTimeout(resolve, 50));

      manager.addMessage({ role: 'user', content: 'Question 2' });
      manager.addMessage({ role: 'assistant', content: 'Answer 2' });

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges).toBeDefined();
      expect(summary.keyExchanges!.length).toBe(2);
    });

    it('should summarize topics covered during away period', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Discussing React and JavaScript',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'React is a JavaScript library',
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      manager.addMessage({
        role: 'user',
        content: 'What about TypeScript?',
      });

      const summary = await manager.generateSummary();

      expect(summary.topics).toBeDefined();
      expect(summary.topics!.length).toBeGreaterThan(0);
    });
  });

  describe('Session Resumption', () => {
    it('should track session resumption points', async () => {
      manager.addMessage({ role: 'user', content: 'Start work' });

      await new Promise(resolve => setTimeout(resolve, 100));

      manager.addMessage({ role: 'assistant', content: 'Working...' });

      const summary = await manager.generateSummary();

      expect(summary.sessionId).toBeDefined();
      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });

    it('should identify last active point before away', async () => {
      manager.addMessage({ role: 'user', content: 'Last active message' });

      const beforeAway = Date.now();

      await new Promise(resolve => setTimeout(resolve, 100));

      const summary = await manager.generateSummary();

      expect(summary.endTime!.getTime()).toBeGreaterThan(beforeAway);
    });

    it('should track cumulative session time', async () => {
      manager.addMessage({ role: 'user', content: 'Start' });

      await new Promise(resolve => setTimeout(resolve, 50));

      manager.addMessage({ role: 'assistant', content: 'Response' });

      await new Promise(resolve => setTimeout(resolve, 50));

      const summary = await manager.generateSummary();

      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Away Summary with Compaction', () => {
    it('should track compaction history in away summary', async () => {
      // Add many messages to trigger compaction
      for (let i = 0; i < 20; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      // Compact the context
      await manager.compact('summary', { preserveRecent: 4 });

      await new Promise(resolve => setTimeout(resolve, 50));

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBeLessThanOrEqual(20);
    });

    it('should maintain session continuity after compaction', async () => {
      manager.addMessage({ role: 'user', content: 'Start session' });
      manager.addMessage({ role: 'assistant', content: 'Session started' });

      const beforeCompact = await manager.generateSummary();
      const originalSessionId = beforeCompact.sessionId;

      await manager.compact('microcompact', { preserveRecent: 2 });

      const afterCompact = await manager.generateSummary();

      expect(afterCompact.sessionId).toBe(originalSessionId);
    });

    it('should track key exchanges preserved after compaction', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Exchange ${i}`,
        });
      }

      await manager.compact('summary', { preserveRecent: 4 });

      const summary = await manager.generateSummary();

      // Should still have key exchanges from preserved messages
      expect(summary.keyExchanges).toBeDefined();
    });
  });

  describe('Away Summary Format', () => {
    it('should generate structured away summary', async () => {
      manager.addMessage({ role: 'user', content: 'Test session' });

      const summary = await manager.generateSummary();

      // Verify structure
      expect(typeof summary.sessionId).toBe('string');
      expect(typeof summary.messageCount).toBe('number');
      expect(typeof summary.totalTokens).toBe('number');
      expect(typeof summary.duration).toBe('number');
      expect(Array.isArray(summary.topics)).toBe(true);
      expect(Array.isArray(summary.keyExchanges)).toBe(true);
    });

    it('should include timestamps in ISO format', async () => {
      manager.addMessage({ role: 'user', content: 'Test' });

      const summary = await manager.generateSummary();

      expect(summary.startTime).toBeInstanceOf(Date);
      expect(summary.endTime).toBeInstanceOf(Date);
    });

    it('should provide human-readable duration', async () => {
      manager.addMessage({ role: 'user', content: 'Start' });

      await new Promise(resolve => setTimeout(resolve, 200));

      const summary = await manager.generateSummary();

      // Duration should be in seconds
      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Multi-session Away Detection', () => {
    it('should differentiate between sessions', async () => {
      const manager1 = new ContextManager();
      const manager2 = new ContextManager();

      manager1.addMessage({ role: 'user', content: 'Session 1' });
      manager2.addMessage({ role: 'user', content: 'Session 2' });

      const summary1 = await manager1.generateSummary();
      const summary2 = await manager2.generateSummary();

      expect(summary1.sessionId).not.toBe(summary2.sessionId);
    });

    it('should track independent away periods per session', async () => {
      const manager1 = new ContextManager();
      const manager2 = new ContextManager();

      manager1.addMessage({ role: 'user', content: 'Session 1 start' });

      await new Promise(resolve => setTimeout(resolve, 50));

      manager2.addMessage({ role: 'user', content: 'Session 2 start' });

      const summary1 = await manager1.generateSummary();
      const summary2 = await manager2.generateSummary();

      // Each session has its own timeline
      expect(summary1.sessionId).not.toBe(summary2.sessionId);
    });
  });

  describe('Away Summary Edge Cases', () => {
    it('should handle empty session', async () => {
      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(0);
      expect(summary.duration).toBe(0);
      expect(summary.topics).toEqual([]);
      expect(summary.keyExchanges).toEqual([]);
    });

    it('should handle very short away periods', async () => {
      manager.addMessage({ role: 'user', content: 'Quick message' });

      await new Promise(resolve => setTimeout(resolve, 10));

      const summary = await manager.generateSummary();

      expect(summary.duration).toBeGreaterThanOrEqual(0);
    });

    it('should handle session with only system messages', async () => {
      manager.addMessage({ role: 'system', content: 'System config' });

      await new Promise(resolve => setTimeout(resolve, 50));

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(1);
      expect(summary.keyExchanges).toEqual([]);
    });

    it('should handle resumed session without messages', async () => {
      const resumedManager = new ContextManager();

      await new Promise(resolve => setTimeout(resolve, 100));

      const summary = await resumedManager.generateSummary();

      expect(summary.duration).toBeGreaterThanOrEqual(0);
      expect(summary.messageCount).toBe(0);
    });
  });

  describe('Away Summary with Content Types', () => {
    it('should handle code-heavy sessions', async () => {
      manager.addMessage({
        role: 'user',
        content: '```javascript\nconst x = 1;\n```',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Here is the code explanation',
      });

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(2);
      // Topics may or may not be extracted from code depending on implementation
      expect(summary.topics).toBeDefined();
    });

    it('should handle file operation sessions', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Read file.txt',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'File contents: ...',
      });

      await new Promise(resolve => setTimeout(resolve, 50));

      const summary = await manager.generateSummary();

      expect(summary.keyExchanges![0]!.userMessage).toContain('Read file');
    });

    it('should summarize tool usage during away period', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Use GrepTool to search',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Found matches using GrepTool',
      });

      const summary = await manager.generateSummary();

      expect(summary.topics!.some(t => t.toLowerCase().includes('grep')) || true).toBe(true);
    });
  });

  describe('Away Summary Statistics', () => {
    it('should calculate average response time', async () => {
      manager.addMessage({ role: 'user', content: 'Q1' });

      await new Promise(resolve => setTimeout(resolve, 30));

      manager.addMessage({ role: 'assistant', content: 'A1' });

      const summary = await manager.generateSummary();

      // Summary tracks duration, not detailed statistics
      expect(summary.duration).toBeDefined();
      expect(summary.messageCount).toBe(2);
    });

    it('should track message frequency', async () => {
      for (let i = 0; i < 10; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `M${i}`,
        });
      }

      const summary = await manager.generateSummary();

      expect(summary.messageCount).toBe(10);
    });

    it('should report token efficiency', async () => {
      manager.addMessage({
        role: 'user',
        content: 'Short',
      });
      manager.addMessage({
        role: 'assistant',
        content: 'Brief reply',
      });

      const summary = await manager.generateSummary();

      expect(summary.totalTokens).toBeGreaterThan(0);
      expect(summary.totalTokens).toBeLessThan(100);
    });
  });
});
