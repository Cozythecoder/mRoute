/**
 * Transcript search - Search conversation history and messages
 */

export interface TranscriptMessage {
  id: string;
  timestamp: Date;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  metadata?: Record<string, unknown>;
}

export interface TranscriptSession {
  id: string;
  title?: string;
  startedAt: Date;
  endedAt?: Date;
  messages: TranscriptMessage[];
  tags?: string[];
}

export interface TranscriptSearchOptions {
  query: string;
  role?: 'user' | 'assistant' | 'system' | 'tool';
  startDate?: Date;
  endDate?: Date;
  tags?: string[];
  limit?: number;
  searchContent?: boolean;
  searchTools?: boolean;
}

export interface TranscriptMatch {
  message: TranscriptMessage;
  session: TranscriptSession;
  matchIndex: number;
  matchLength: number;
  snippet: string;
  score: number;
}

export interface TranscriptSearchResult {
  session: TranscriptSession;
  matches: TranscriptMatch[];
  totalMatches: number;
  relevanceScore: number;
}

/**
 * Search transcripts for matching messages
 */
export function searchTranscripts(
  sessions: TranscriptSession[],
  options: TranscriptSearchOptions
): TranscriptSearchResult[] {
  const {
    query,
    role,
    startDate,
    endDate,
    tags,
    limit = 50,
    searchContent = true,
    searchTools = true,
  } = options;

  const results: TranscriptSearchResult[] = [];
  if (!query) return results;

  const pattern = new RegExp(escapeRegex(query), 'gi');

  for (const session of sessions) {
    // Filter by date range
    if (startDate && session.startedAt < startDate) continue;
    if (endDate && session.endedAt && session.endedAt > endDate) continue;

    // Filter by tags
    if (tags && tags.length > 0) {
      const sessionTags = new Set(session.tags || []);
      if (!tags.some(t => sessionTags.has(t))) continue;
    }

    const matches: TranscriptMatch[] = [];

    for (const message of session.messages) {
      // Filter by role
      if (role && message.role !== role) continue;

      // Skip tool messages if not searching tools
      if (message.role === 'tool' && !searchTools) continue;

      // Search in content
      if (searchContent && message.content) {
        pattern.lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = pattern.exec(message.content)) !== null) {
          const snippetStart = Math.max(0, match.index - 40);
          const snippetEnd = Math.min(message.content.length, match.index + query.length + 40);

          matches.push({
            message,
            session,
            matchIndex: match.index,
            matchLength: match[0].length,
            snippet: message.content.slice(snippetStart, snippetEnd),
            score: calculateTranscriptScore(message, match.index, query),
          });
        }
      }
    }

    if (matches.length > 0) {
      // Sort matches by score
      matches.sort((a, b) => b.score - a.score);

      results.push({
        session,
        matches: matches.slice(0, limit),
        totalMatches: matches.length,
        relevanceScore: matches.reduce((sum, m) => sum + m.score, 0),
      });
    }
  }

  // Sort sessions by relevance
  results.sort((a, b) => b.relevanceScore - a.relevanceScore);

  return results;
}

/**
 * Calculate relevance score for transcript match
 */
function calculateTranscriptScore(
  message: TranscriptMessage,
  matchIndex: number,
  query: string
): number {
  let score = 0;

  // User messages slightly higher priority
  if (message.role === 'user') score += 5;

  // Earlier in message bonus
  score += Math.max(0, 20 - matchIndex * 0.5);

  // Recent message bonus (within last 24 hours)
  const hoursAgo = (Date.now() - message.timestamp.getTime()) / (1000 * 60 * 60);
  if (hoursAgo < 24) score += 15;
  else if (hoursAgo < 168) score += 10; // Within a week

  // Exact match bonus
  if (message.content.slice(matchIndex, matchIndex + query.length) === query) {
    score += 10;
  }

  // Longer messages penalty (more noise)
  score -= Math.min(10, message.content.length / 100);

  return score;
}

/**
 * Filter transcripts by various criteria
 */
export function filterTranscripts(
  sessions: TranscriptSession[],
  options: {
    startDate?: Date;
    endDate?: Date;
    tags?: string[];
    hasTools?: boolean;
    minMessages?: number;
  }
): TranscriptSession[] {
  const { startDate, endDate, tags, hasTools, minMessages } = options;

  return sessions.filter(session => {
    if (startDate && session.startedAt < startDate) return false;
    if (endDate && session.endedAt && session.endedAt > endDate) return false;

    if (tags && tags.length > 0) {
      const sessionTags = new Set(session.tags || []);
      if (!tags.some(t => sessionTags.has(t))) return false;
    }

    if (hasTools !== undefined) {
      const hasToolMessages = session.messages.some(m => m.role === 'tool');
      if (hasToolMessages !== hasTools) return false;
    }

    if (minMessages !== undefined && session.messages.length < minMessages) {
      return false;
    }

    return true;
  });
}

/**
 * Get recent transcripts sorted by date
 */
export function getRecentTranscripts(
  sessions: TranscriptSession[],
  limit = 10
): TranscriptSession[] {
  return [...sessions]
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
    .slice(0, limit);
}

/**
 * Group transcripts by date
 */
export function groupTranscriptsByDate(
  sessions: TranscriptSession[]
): Map<string, TranscriptSession[]> {
  const groups = new Map<string, TranscriptSession[]>();

  for (const session of sessions) {
    const date = session.startedAt.toISOString().split('T')[0];
    if (!date) continue;
    if (!groups.has(date)) {
      groups.set(date, []);
    }
    groups.get(date)!.push(session);
  }

  return groups;
}

/**
 * Generate session title from first user message
 */
export function generateSessionTitle(session: TranscriptSession): string {
  const firstUserMessage = session.messages.find(m => m.role === 'user');
  if (firstUserMessage) {
    const content = firstUserMessage.content.slice(0, 50);
    return content.length < firstUserMessage.content.length ? `${content}...` : content;
  }
  return 'Untitled Session';
}

function escapeRegex(text: string): string {
  if (!text) return '';
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
