/**
 * Event Logging Tests
 * Tests for analytics event logging functionality
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnalyticsEvent, AnalyticsEventType, AnalyticsEventCategory } from '@mroute/core';

// Mock event logger
interface EventLogger {
  events: AnalyticsEvent[];
  logEvent(event: Omit<AnalyticsEvent, 'id' | 'timestamp'>): Promise<string>;
  logSessionStart(sessionId: string, metadata?: Record<string, unknown>): Promise<void>;
  logSessionEnd(sessionId: string, metadata?: Record<string, unknown>): Promise<void>;
  logToolUse(toolName: string, sessionId: string, metadata?: Record<string, unknown>): Promise<void>;
  logToolError(toolName: string, error: Error, sessionId: string): Promise<void>;
  logModelRequest(provider: string, model: string, metadata?: Record<string, unknown>): Promise<void>;
  logModelResponse(provider: string, model: string, metadata?: Record<string, unknown>): Promise<void>;
  logCostIncurred(amount: number, provider: string, model: string, metadata?: Record<string, unknown>): Promise<void>;
  logError(error: Error, metadata?: Record<string, unknown>): Promise<void>;
  getEvents(filter?: { type?: string; category?: string; sessionId?: string; startTime?: Date; endTime?: Date }): AnalyticsEvent[];
  getEventsByType(type: AnalyticsEventType): AnalyticsEvent[];
  getEventsByCategory(category: AnalyticsEventCategory): AnalyticsEvent[];
  getSessionEvents(sessionId: string): AnalyticsEvent[];
  clearEvents(): void;
}

function createEventLogger(): EventLogger {
  const events: AnalyticsEvent[] = [];
  let nextId = 1;

  return {
    events,

    async logEvent(event): Promise<string> {
      const fullEvent: AnalyticsEvent = {
        ...event,
        id: `evt-${nextId++}`,
        timestamp: new Date(),
      };
      events.push(fullEvent);
      return fullEvent.id;
    },

    async logSessionStart(sessionId: string, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'session_start',
        category: 'session',
        sessionId,
        metadata: {
          startTime: new Date().toISOString(),
          ...metadata,
        },
        source: 'cli',
      });
    },

    async logSessionEnd(sessionId: string, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'session_end',
        category: 'session',
        sessionId,
        metadata: {
          endTime: new Date().toISOString(),
          ...metadata,
        },
        source: 'cli',
      });
    },

    async logToolUse(toolName: string, sessionId: string, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'tool_call',
        category: 'tool',
        sessionId,
        metadata: {
          toolName,
          ...metadata,
        },
        source: 'cli',
      });
    },

    async logToolError(toolName: string, error: Error, sessionId: string): Promise<void> {
      await this.logEvent({
        type: 'tool_result',
        category: 'tool',
        sessionId,
        metadata: {
          toolName,
          success: false,
          errorMessage: error.message,
          errorType: error.name,
        },
        source: 'cli',
      });

      await this.logError(error, { toolName, sessionId });
    },

    async logModelRequest(provider: string, model: string, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'provider_request',
        category: 'provider',
        metadata: {
          provider,
          model,
          operation: 'complete',
          ...metadata,
        },
        source: 'cli',
      });
    },

    async logModelResponse(provider: string, model: string, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: {
          provider,
          model,
          success: true,
          ...metadata,
        },
        source: 'cli',
      });
    },

    async logCostIncurred(amount: number, provider: string, model: string, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: {
          provider,
          model,
          cost: amount,
          ...metadata,
        },
        source: 'cli',
      });
    },

    async logError(error: Error, metadata = {}): Promise<void> {
      await this.logEvent({
        type: 'error',
        category: 'error',
        metadata: {
          errorType: error.name,
          errorMessage: error.message,
          errorStack: error.stack,
          severity: metadata.severity || 'medium',
          ...metadata,
        },
        source: 'cli',
      });
    },

    getEvents(filter?): AnalyticsEvent[] {
      let result = [...events];

      if (filter?.type) {
        result = result.filter(e => e.type === filter.type);
      }
      if (filter?.category) {
        result = result.filter(e => e.category === filter.category);
      }
      if (filter?.sessionId) {
        result = result.filter(e => e.sessionId === filter.sessionId);
      }
      if (filter?.startTime) {
        result = result.filter(e => e.timestamp >= filter.startTime!);
      }
      if (filter?.endTime) {
        result = result.filter(e => e.timestamp <= filter.endTime!);
      }

      return result.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    },

    getEventsByType(type): AnalyticsEvent[] {
      return this.getEvents({ type });
    },

    getEventsByCategory(category): AnalyticsEvent[] {
      return this.getEvents({ category });
    },

    getSessionEvents(sessionId): AnalyticsEvent[] {
      return this.getEvents({ sessionId });
    },

    clearEvents(): void {
      events.length = 0;
    },
  };
}

describe('Event Logging', () => {
  let logger: EventLogger;

  beforeEach(() => {
    logger = createEventLogger();
  });

  afterEach(() => {
    logger.clearEvents();
  });

  describe('Basic Event Logging', () => {
    it('should log a generic event', async () => {
      const eventId = await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: { content: 'Hello' },
        source: 'cli',
      });

      expect(eventId).toMatch(/^evt-\d+$/);
      expect(logger.events).toHaveLength(1);
      expect(logger.events[0].type).toBe('message_sent');
    });

    it('should assign sequential IDs', async () => {
      const id1 = await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });
      const id2 = await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });
      const id3 = await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });

      expect(id1).toBe('evt-1');
      expect(id2).toBe('evt-2');
      expect(id3).toBe('evt-3');
    });

    it('should set timestamp automatically', async () => {
      const before = new Date();
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });
      const after = new Date();

      expect(logger.events[0].timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(logger.events[0].timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe('Session Events', () => {
    it('should log session start', async () => {
      const sessionId = 'session-123';
      await logger.logSessionStart(sessionId, { provider: 'anthropic', model: 'claude' });

      const events = logger.getEventsByType('session_start');
      expect(events).toHaveLength(1);
      expect(events[0].sessionId).toBe(sessionId);
      expect(events[0].metadata.provider).toBe('anthropic');
      expect(events[0].metadata.model).toBe('claude');
    });

    it('should log session end', async () => {
      const sessionId = 'session-123';
      await logger.logSessionEnd(sessionId, {
        durationMs: 5000,
        messageCount: 10,
        totalTokens: 1000,
        totalCost: 0.015,
        endReason: 'user',
      });

      const events = logger.getEventsByType('session_end');
      expect(events).toHaveLength(1);
      expect(events[0].metadata.durationMs).toBe(5000);
      expect(events[0].metadata.endReason).toBe('user');
    });

    it('should track complete session lifecycle', async () => {
      const sessionId = 'session-123';

      await logger.logSessionStart(sessionId);
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        sessionId,
        metadata: { role: 'user', content: 'Hello' },
        source: 'cli',
      });
      await logger.logEvent({
        type: 'message_received',
        category: 'messaging',
        sessionId,
        metadata: { role: 'assistant', content: 'Hi!' },
        source: 'cli',
      });
      await logger.logSessionEnd(sessionId, { messageCount: 2 });

      const sessionEvents = logger.getSessionEvents(sessionId);
      expect(sessionEvents).toHaveLength(4);
      expect(sessionEvents.filter(e => e.type === 'session_start')).toHaveLength(1);
      expect(sessionEvents.filter(e => e.type === 'message_sent')).toHaveLength(1);
      expect(sessionEvents.filter(e => e.type === 'message_received')).toHaveLength(1);
      expect(sessionEvents.filter(e => e.type === 'session_end')).toHaveLength(1);
    });
  });

  describe('Tool Events', () => {
    it('should log tool use', async () => {
      const sessionId = 'session-123';
      await logger.logToolUse('file_read', sessionId, {
        filePath: '/tmp/test.txt',
        provider: 'anthropic',
        model: 'claude',
      });

      const events = logger.getEventsByType('tool_call');
      expect(events).toHaveLength(1);
      expect(events[0].metadata.toolName).toBe('file_read');
      expect(events[0].metadata.filePath).toBe('/tmp/test.txt');
    });

    it('should log tool error', async () => {
      const sessionId = 'session-123';
      const error = new Error('File not found');

      await logger.logToolError('file_read', error, sessionId);

      const toolEvents = logger.getEventsByType('tool_result');
      expect(toolEvents).toHaveLength(1);
      expect(toolEvents[0].metadata.success).toBe(false);
      expect(toolEvents[0].metadata.errorMessage).toBe('File not found');

      const errorEvents = logger.getEventsByType('error');
      expect(errorEvents).toHaveLength(1);
      expect(errorEvents[0].metadata.errorType).toBe('Error');
    });

    it('should track multiple tool calls', async () => {
      const sessionId = 'session-123';

      await logger.logToolUse('file_read', sessionId);
      await logger.logToolUse('file_read', sessionId);
      await logger.logToolUse('file_write', sessionId);
      await logger.logToolUse('search', sessionId);

      const events = logger.getEventsByType('tool_call');
      expect(events).toHaveLength(4);

      const toolCounts = events.reduce((acc, e) => {
        const toolName = e.metadata.toolName as string;
        acc[toolName] = (acc[toolName] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      expect(toolCounts.file_read).toBe(2);
      expect(toolCounts.file_write).toBe(1);
      expect(toolCounts.search).toBe(1);
    });
  });

  describe('Model Events', () => {
    it('should log model request', async () => {
      await logger.logModelRequest('anthropic', 'claude-3-5-sonnet', {
        operation: 'complete',
        estimatedTokens: 1000,
      });

      const events = logger.getEventsByType('provider_request');
      expect(events).toHaveLength(1);
      expect(events[0].metadata.provider).toBe('anthropic');
      expect(events[0].metadata.model).toBe('claude-3-5-sonnet');
    });

    it('should log model response', async () => {
      await logger.logModelResponse('anthropic', 'claude-3-5-sonnet', {
        tokensUsed: 1500,
        latencyMs: 2500,
        cost: 0.0225,
        success: true,
      });

      const events = logger.getEventsByType('provider_response');
      expect(events).toHaveLength(1);
      expect(events[0].metadata.tokensUsed).toBe(1500);
      expect(events[0].metadata.latencyMs).toBe(2500);
      expect(events[0].metadata.cost).toBe(0.0225);
    });

    it('should log cost incurred', async () => {
      await logger.logCostIncurred(0.015, 'anthropic', 'claude-3-5-sonnet', {
        tokensUsed: 1000,
        promptTokens: 500,
        completionTokens: 500,
      });

      const events = logger.getEventsByType('provider_response');
      expect(events).toHaveLength(1);
      expect(events[0].metadata.cost).toBe(0.015);
      expect(events[0].metadata.provider).toBe('anthropic');
    });

    it('should track request-response pairs', async () => {
      const provider = 'anthropic';
      const model = 'claude-3-5-sonnet';

      await logger.logModelRequest(provider, model, { operation: 'complete' });
      await logger.logModelResponse(provider, model, {
        success: true,
        tokensUsed: 1000,
        cost: 0.015,
      });

      const providerEvents = logger.getEventsByCategory('provider');
      expect(providerEvents).toHaveLength(2);
      expect(providerEvents.some(e => e.type === 'provider_request')).toBe(true);
      expect(providerEvents.some(e => e.type === 'provider_response')).toBe(true);
    });
  });

  describe('Error Events', () => {
    it('should log generic errors', async () => {
      const error = new Error('Something went wrong');
      await logger.logError(error, { severity: 'high', component: 'test-suite' });

      const events = logger.getEventsByType('error');
      expect(events).toHaveLength(1);
      expect(events[0].metadata.errorMessage).toBe('Something went wrong');
      expect(events[0].metadata.severity).toBe('high');
      expect(events[0].metadata.component).toBe('test-suite');
    });

    it('should include error stack trace', async () => {
      const error = new Error('Test error with stack');
      await logger.logError(error);

      const events = logger.getEventsByType('error');
      expect(events[0].metadata.errorStack).toBeDefined();
      expect(events[0].metadata.errorStack).toContain('Error: Test error with stack');
    });

    it('should log different error types', async () => {
      await logger.logError(new Error('Generic error'));
      await logger.logError(new TypeError('Type error'));
      await logger.logError(new RangeError('Range error'));

      const events = logger.getEventsByType('error');
      expect(events).toHaveLength(3);

      const errorTypes = events.map(e => e.metadata.errorType);
      expect(errorTypes).toContain('Error');
      expect(errorTypes).toContain('TypeError');
      expect(errorTypes).toContain('RangeError');
    });
  });

  describe('Event Filtering', () => {
    beforeEach(async () => {
      // Create a variety of events
      await logger.logEvent({
        type: 'session_start',
        category: 'session',
        sessionId: 'session-1',
        metadata: {},
        source: 'cli',
      });
      await logger.logEvent({
        type: 'tool_call',
        category: 'tool',
        sessionId: 'session-1',
        metadata: { toolName: 'file_read' },
        source: 'cli',
      });
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        sessionId: 'session-1',
        metadata: {},
        source: 'cli',
      });
      await logger.logEvent({
        type: 'error',
        category: 'error',
        sessionId: 'session-1',
        metadata: {},
        source: 'cli',
      });
      await logger.logEvent({
        type: 'session_start',
        category: 'session',
        sessionId: 'session-2',
        metadata: {},
        source: 'web',
      });
    });

    it('should filter by event type', () => {
      const sessionStarts = logger.getEventsByType('session_start');
      expect(sessionStarts).toHaveLength(2);

      const errors = logger.getEventsByType('error');
      expect(errors).toHaveLength(1);
    });

    it('should filter by category', () => {
      const sessionEvents = logger.getEventsByCategory('session');
      expect(sessionEvents).toHaveLength(2);

      const toolEvents = logger.getEventsByCategory('tool');
      expect(toolEvents).toHaveLength(1);
    });

    it('should filter by session ID', () => {
      const session1Events = logger.getSessionEvents('session-1');
      expect(session1Events).toHaveLength(4);

      const session2Events = logger.getSessionEvents('session-2');
      expect(session2Events).toHaveLength(1);
    });

    it('should filter by time range', () => {
      const now = new Date();
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);

      const recentEvents = logger.getEvents({
        startTime: oneHourAgo,
        endTime: oneHourLater,
      });

      expect(recentEvents.length).toBeGreaterThan(0);
    });

    it('should filter by multiple criteria', () => {
      const filtered = logger.getEvents({
        type: 'session_start',
        sessionId: 'session-1',
      });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].type).toBe('session_start');
      expect(filtered[0].sessionId).toBe('session-1');
    });

    it('should return events sorted by timestamp descending', () => {
      const events = logger.getEvents();

      for (let i = 1; i < events.length; i++) {
        expect(events[i - 1].timestamp.getTime()).toBeGreaterThanOrEqual(
          events[i].timestamp.getTime()
        );
      }
    });
  });

  describe('Event Retrieval', () => {
    it('should get events by type', async () => {
      await logger.logSessionStart('session-1');
      await logger.logSessionStart('session-2');
      await logger.logToolUse('file_read', 'session-1');

      const sessionEvents = logger.getEventsByType('session_start');
      expect(sessionEvents).toHaveLength(2);
    });

    it('should get events by category', async () => {
      await logger.logSessionStart('session-1');
      await logger.logSessionEnd('session-1');
      await logger.logToolUse('file_read', 'session-1');
      await logger.logError(new Error('Test'));

      const sessionEvents = logger.getEventsByCategory('session');
      expect(sessionEvents).toHaveLength(2);

      const errorEvents = logger.getEventsByCategory('error');
      expect(errorEvents).toHaveLength(1);
    });

    it('should get session events', async () => {
      await logger.logSessionStart('session-1');
      await logger.logToolUse('file_read', 'session-1');
      await logger.logToolUse('file_write', 'session-1');
      await logger.logSessionStart('session-2');

      const session1Events = logger.getSessionEvents('session-1');
      expect(session1Events).toHaveLength(3);
    });
  });

  describe('Event Clearing', () => {
    it('should clear all events', async () => {
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });

      expect(logger.events).toHaveLength(1);

      logger.clearEvents();

      expect(logger.events).toHaveLength(0);
    });

    it('should allow logging after clear', async () => {
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });

      logger.clearEvents();

      await logger.logEvent({
        type: 'message_received',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });

      expect(logger.events).toHaveLength(1);
      expect(logger.events[0].type).toBe('message_received');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty metadata', async () => {
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });

      expect(logger.events[0].metadata).toEqual({});
    });

    it('should handle complex metadata', async () => {
      const complexMetadata = {
        nested: { key: 'value' },
        array: [1, 2, 3],
        number: 42,
        boolean: true,
        null: null,
      };

      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: complexMetadata,
        source: 'cli',
      });

      expect(logger.events[0].metadata).toEqual(complexMetadata);
    });

    it('should handle very long error messages', async () => {
      const longMessage = 'A'.repeat(10000);
      const error = new Error(longMessage);

      await logger.logError(error);

      expect(logger.events[0].metadata.errorMessage).toBe(longMessage);
    });

    it('should handle concurrent logging', async () => {
      const promises = Array(10).fill(null).map((_, i) =>
        logger.logEvent({
          type: 'message_sent',
          category: 'messaging',
          metadata: { index: i },
          source: 'cli',
        })
      );

      await Promise.all(promises);

      expect(logger.events).toHaveLength(10);
    });

    it('should handle different source types', async () => {
      await logger.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        source: 'cli',
      });

      expect(logger.events[0].source).toBe('cli');
    });
  });
});
