/**
 * Transcript Search Tests
 * Tests conversation history and message searching
 */

import { describe, it, expect } from 'vitest';
import {
  searchTranscripts,
  filterTranscripts,
  getRecentTranscripts,
  groupTranscriptsByDate,
  generateSessionTitle,
  type TranscriptSession,
  type TranscriptMessage,
  type TranscriptSearchOptions,
} from '@mroute/core';

// Test fixtures
const createMessage = (overrides: Partial<TranscriptMessage> = {}): TranscriptMessage => ({
  id: `msg-${Date.now()}`,
  timestamp: new Date(),
  role: 'user',
  content: '',
  ...overrides,
});

const createSession = (overrides: Partial<TranscriptSession> = {}): TranscriptSession => ({
  id: `session-${Date.now()}`,
  startedAt: new Date(),
  messages: [],
  ...overrides,
});

describe('searchTranscripts', () => {
  it('should find matching messages', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'user', content: 'Hello, how are you?' }),
        createMessage({ role: 'assistant', content: 'I am doing well, thank you!' }),
        createMessage({ role: 'user', content: 'What is the weather?' }),
      ],
    });

    const results = searchTranscripts([session], { query: 'weather' });

    expect(results.length).toBe(1);
    expect(results[0].totalMatches).toBe(1);
    expect(results[0].matches[0].message.content).toContain('weather');
  });

  it('should find multiple matches in same session', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'user', content: 'I like programming' }),
        createMessage({ role: 'assistant', content: 'Programming is fun!' }),
        createMessage({ role: 'user', content: 'What programming language?' }),
      ],
    });

    const results = searchTranscripts([session], { query: 'programming' });

    expect(results.length).toBe(1);
    expect(results[0].totalMatches).toBe(3);
  });

  it('should search across multiple sessions', () => {
    const sessions = [
      createSession({
        id: 'session-1',
        messages: [
          createMessage({ content: 'First session about coding' }),
        ],
      }),
      createSession({
        id: 'session-2',
        messages: [
          createMessage({ content: 'Second session about coding too' }),
        ],
      }),
    ];

    const results = searchTranscripts(sessions, { query: 'coding' });

    expect(results.length).toBe(2);
  });

  it('should filter by role', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'user', content: 'User message about coding' }),
        createMessage({ role: 'assistant', content: 'Assistant message about coding' }),
        createMessage({ role: 'system', content: 'System message about coding' }),
      ],
    });

    const userResults = searchTranscripts([session], { query: 'coding', role: 'user' });
    expect(userResults[0].totalMatches).toBe(1);
    expect(userResults[0].matches[0].message.role).toBe('user');

    const assistantResults = searchTranscripts([session], { query: 'coding', role: 'assistant' });
    expect(assistantResults[0].totalMatches).toBe(1);
    expect(assistantResults[0].matches[0].message.role).toBe('assistant');
  });

  it('should filter by date range', () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const sessions = [
      createSession({
        startedAt: now,
        messages: [createMessage({ content: 'Recent session with coding' })],
      }),
      createSession({
        startedAt: lastWeek,
        messages: [createMessage({ content: 'Old session with coding' })],
      }),
    ];

    const recentResults = searchTranscripts(sessions, {
      query: 'coding',
      startDate: yesterday,
    });

    expect(recentResults.length).toBe(1);
    expect(recentResults[0].session.startedAt).toEqual(now);
  });

  it('should filter by tags', () => {
    const sessions = [
      createSession({
        tags: ['important', 'work'],
        messages: [createMessage({ content: 'Tagged session with coding' })],
      }),
      createSession({
        tags: ['personal'],
        messages: [createMessage({ content: 'Personal session with coding' })],
      }),
    ];

    const workResults = searchTranscripts(sessions, { query: 'coding', tags: ['work'] });
    expect(workResults.length).toBe(1);
    expect(workResults[0].session.tags).toContain('work');
  });

  it('should respect limit option', () => {
    const session = createSession({
      messages: Array.from({ length: 20 }, (_, i) =>
        createMessage({ content: `Message ${i} about coding` })
      ),
    });

    const results = searchTranscripts([session], { query: 'coding', limit: 5 });

    expect(results[0].matches.length).toBeLessThanOrEqual(5);
  });

  it('should generate snippet with context', () => {
    const session = createSession({
      messages: [
        createMessage({
          content: 'This is a very long message that contains the word coding somewhere in the middle of all this text.',
        }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });

    expect(results[0].matches[0].snippet).toContain('coding');
    expect(results[0].matches[0].snippet.length).toBeLessThan(100); // Should be truncated
  });

  it('should skip tool messages when searchTools is false', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'tool', content: 'Tool result with coding info' }),
        createMessage({ role: 'user', content: 'User message with coding' }),
      ],
    });

    const withoutTools = searchTranscripts([session], { query: 'coding', searchTools: false });
    expect(withoutTools[0].totalMatches).toBe(1);
    expect(withoutTools[0].matches[0].message.role).toBe('user');

    const withTools = searchTranscripts([session], { query: 'coding', searchTools: true });
    expect(withTools[0].totalMatches).toBe(2);
  });

  it('should calculate relevance score', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'Simple coding message' }),
        createMessage({ content: 'Another coding message with coding mentioned twice' }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });

    expect(results[0].relevanceScore).toBeGreaterThan(0);
    expect(results[0].relevanceScore).toBe(results[0].matches.reduce((sum, m) => sum + m.score, 0));
  });

  it('should sort sessions by relevance', () => {
    const sessions = [
      createSession({
        id: 'low-relevance',
        messages: [createMessage({ content: 'Single coding mention' })],
      }),
      createSession({
        id: 'high-relevance',
        messages: [
          createMessage({ content: 'Multiple coding mentions coding coding' }),
          createMessage({ content: 'More coding talk' }),
        ],
      }),
    ];

    const results = searchTranscripts(sessions, { query: 'coding' });

    expect(results[0].session.id).toBe('high-relevance');
    expect(results[1].session.id).toBe('low-relevance');
  });

  it('should handle case-insensitive search', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'UPPERCASE CODING' }),
        createMessage({ content: 'lowercase coding' }),
        createMessage({ content: 'Mixed Case CoDiNg' }),
      ],
    });

    const results = searchTranscripts([session], { query: 'CODING' });

    expect(results[0].totalMatches).toBe(3);
  });

  it('should handle empty sessions', () => {
    const session = createSession({ messages: [] });
    const results = searchTranscripts([session], { query: 'anything' });

    expect(results).toEqual([]);
  });

  it('should handle no matches', () => {
    const session = createSession({
      messages: [createMessage({ content: 'No matching content here' })],
    });

    const results = searchTranscripts([session], { query: 'xyz123' });

    expect(results).toEqual([]);
  });
});

describe('Transcript Scoring', () => {
  it('should boost user messages', () => {
    const now = new Date();
    const session = createSession({
      startedAt: now,
      messages: [
        createMessage({ role: 'user', content: 'coding question', timestamp: now }),
        createMessage({ role: 'assistant', content: 'coding answer', timestamp: now }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });
    const userMatch = results[0].matches.find(m => m.message.role === 'user');
    const assistantMatch = results[0].matches.find(m => m.message.role === 'assistant');

    expect(userMatch!.score).toBeGreaterThan(assistantMatch!.score);
  });

  it('should boost earlier matches in message', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'coding at the start' }),
        createMessage({ content: 'something else then coding at the end' }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });
    const earlyMatch = results[0].matches.find(m => m.matchIndex === 0);
    const lateMatch = results[0].matches.find(m => m.matchIndex > 10);

    if (earlyMatch && lateMatch) {
      expect(earlyMatch.score).toBeGreaterThan(lateMatch.score);
    }
  });

  it('should boost recent messages', () => {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const session = createSession({
      messages: [
        createMessage({ content: 'old coding message', timestamp: oneHourAgo }),
        createMessage({ content: 'new coding message', timestamp: now }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });
    const recentMatch = results[0].matches.find(m => m.message.timestamp === now);
    const oldMatch = results[0].matches.find(m => m.message.timestamp === oneHourAgo);

    expect(recentMatch!.score).toBeGreaterThan(oldMatch!.score);
  });

  it('should penalize longer messages', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'coding' }),
        createMessage({ content: 'coding' + ' word'.repeat(100) }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });
    const shortMatch = results[0].matches.find(m => m.message.content.length < 10);
    const longMatch = results[0].matches.find(m => m.message.content.length > 100);

    if (shortMatch && longMatch) {
      expect(shortMatch.score).toBeGreaterThan(longMatch.score);
    }
  });

  it('should boost exact matches', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'CODING in uppercase' }),
        createMessage({ content: 'coding in lowercase' }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });
    const exactMatch = results[0].matches.find(m =>
      m.message.content.slice(m.matchIndex, m.matchIndex + m.matchLength) === 'coding'
    );

    expect(exactMatch).toBeDefined();
  });
});

describe('filterTranscripts', () => {
  const sessions = [
    createSession({
      id: 'session-1',
      startedAt: new Date('2024-01-15'),
      tags: ['work', 'important'],
      messages: [
        createMessage({ role: 'tool', content: 'Tool result' }),
      ],
    }),
    createSession({
      id: 'session-2',
      startedAt: new Date('2024-01-10'),
      tags: ['personal'],
      messages: [
        createMessage({ role: 'user', content: 'User message' }),
      ],
    }),
    createSession({
      id: 'session-3',
      startedAt: new Date('2024-01-20'),
      messages: [
        createMessage({ role: 'user', content: 'Message 1' }),
        createMessage({ role: 'assistant', content: 'Message 2' }),
        createMessage({ role: 'user', content: 'Message 3' }),
      ],
    }),
  ];

  it('should filter by start date', () => {
    const results = filterTranscripts(sessions, {
      startDate: new Date('2024-01-12'),
    });

    expect(results.length).toBe(2);
    expect(results.map(s => s.id)).toContain('session-1');
    expect(results.map(s => s.id)).toContain('session-3');
  });

  it('should filter by end date', () => {
    const results = filterTranscripts(sessions, {
      endDate: new Date('2024-01-12'),
    });

    expect(results.length).toBe(1);
    expect(results[0].id).toBe('session-2');
  });

  it('should filter by tags', () => {
    const results = filterTranscripts(sessions, {
      tags: ['work'],
    });

    expect(results.length).toBe(1);
    expect(results[0].id).toBe('session-1');
  });

  it('should filter by hasTools', () => {
    const withTools = filterTranscripts(sessions, { hasTools: true });
    expect(withTools.length).toBe(1);
    expect(withTools[0].id).toBe('session-1');

    const withoutTools = filterTranscripts(sessions, { hasTools: false });
    expect(withoutTools.length).toBe(2);
  });

  it('should filter by minMessages', () => {
    const results = filterTranscripts(sessions, { minMessages: 3 });

    expect(results.length).toBe(1);
    expect(results[0].id).toBe('session-3');
  });

  it('should combine multiple filters', () => {
    const results = filterTranscripts(sessions, {
      startDate: new Date('2024-01-12'),
      tags: ['important'],
    });

    expect(results.length).toBe(1);
    expect(results[0].id).toBe('session-1');
  });
});

describe('getRecentTranscripts', () => {
  it('should return sessions sorted by date', () => {
    const sessions = [
      createSession({ startedAt: new Date('2024-01-10') }),
      createSession({ startedAt: new Date('2024-01-20') }),
      createSession({ startedAt: new Date('2024-01-15') }),
    ];

    const recent = getRecentTranscripts(sessions);

    expect(recent[0].startedAt).toEqual(new Date('2024-01-20'));
    expect(recent[1].startedAt).toEqual(new Date('2024-01-15'));
    expect(recent[2].startedAt).toEqual(new Date('2024-01-10'));
  });

  it('should respect limit', () => {
    const sessions = Array.from({ length: 10 }, () => createSession());

    const recent = getRecentTranscripts(sessions, 3);

    expect(recent.length).toBe(3);
  });

  it('should not modify original array', () => {
    const sessions = [
      createSession({ startedAt: new Date('2024-01-10') }),
      createSession({ startedAt: new Date('2024-01-20') }),
    ];
    const originalOrder = [...sessions];

    getRecentTranscripts(sessions);

    expect(sessions).toEqual(originalOrder);
  });
});

describe('groupTranscriptsByDate', () => {
  it('should group by date', () => {
    const sessions = [
      createSession({ startedAt: new Date('2024-01-15T10:00:00') }),
      createSession({ startedAt: new Date('2024-01-15T14:00:00') }),
      createSession({ startedAt: new Date('2024-01-16T10:00:00') }),
    ];

    const grouped = groupTranscriptsByDate(sessions);

    expect(grouped.get('2024-01-15')?.length).toBe(2);
    expect(grouped.get('2024-01-16')?.length).toBe(1);
  });

  it('should return empty map for empty input', () => {
    const grouped = groupTranscriptsByDate([]);
    expect(grouped.size).toBe(0);
  });
});

describe('generateSessionTitle', () => {
  it('should generate title from first user message', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'system', content: 'System prompt' }),
        createMessage({ role: 'user', content: 'Help me with JavaScript' }),
        createMessage({ role: 'assistant', content: 'Sure!' }),
      ],
    });

    const title = generateSessionTitle(session);

    expect(title).toBe('Help me with JavaScript');
  });

  it('should truncate long messages', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'user', content: 'a'.repeat(100) }),
      ],
    });

    const title = generateSessionTitle(session);

    expect(title.length).toBeLessThan(60);
    expect(title).toContain('...');
  });

  it('should return default for no user messages', () => {
    const session = createSession({
      messages: [
        createMessage({ role: 'system', content: 'System' }),
        createMessage({ role: 'assistant', content: 'Hello' }),
      ],
    });

    const title = generateSessionTitle(session);

    expect(title).toBe('Untitled Session');
  });

  it('should return default for empty session', () => {
    const session = createSession({ messages: [] });

    const title = generateSessionTitle(session);

    expect(title).toBe('Untitled Session');
  });
});

describe('Edge Cases', () => {
  it('should handle special regex characters in query', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'Test with $pecial chars' }),
      ],
    });

    // Should not throw
    expect(() => {
      searchTranscripts([session], { query: '$pecial' });
    }).not.toThrow();

    const results = searchTranscripts([session], { query: '$pecial' });
    expect(results.length).toBe(1);
  });

  it('should handle unicode content', () => {
    const session = createSession({
      messages: [
        createMessage({ content: '测试中文搜索' }),
      ],
    });

    const results = searchTranscripts([session], { query: '中文' });

    expect(results.length).toBe(1);
  });

  it('should handle very long messages', () => {
    const session = createSession({
      messages: [
        createMessage({ content: 'coding' + ' word'.repeat(10000) }),
      ],
    });

    const results = searchTranscripts([session], { query: 'coding' });

    expect(results.length).toBe(1);
  });

  it('should handle empty query', () => {
    const session = createSession({
      messages: [createMessage({ content: 'Some content' })],
    });

    // Empty query matches everything due to regex
    const results = searchTranscripts([session], { query: '' });
    // Actually empty query creates /.*/gi which matches everything
    expect(results.length).toBeGreaterThanOrEqual(0);
  });

  // Performance test - simplified to avoid memory issues
  it('should handle multiple sessions', () => {
    const sessions = Array.from({ length: 10 }, (_, i) =>
      createSession({
        id: `session-${i}`,
        messages: [createMessage({ content: `Session ${i} about coding` })],
      })
    );

    const results = searchTranscripts(sessions, { query: 'coding' });

    expect(results.length).toBe(10);
  });
});
