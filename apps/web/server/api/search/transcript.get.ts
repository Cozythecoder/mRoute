import {
  searchTranscripts,
  type TranscriptSession,
  type TranscriptSearchResult,
} from '@mroute/core/search';

// In-memory transcript store
const transcriptStore: TranscriptSession[] = [];

/**
 * GET /api/search/transcript - Search conversation history
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const q = (query.q as string) || '';
  const role = query.role as 'user' | 'assistant' | 'system' | 'tool' | undefined;
  const limit = parseInt(query.limit as string) || 50;
  const tags = query.tags ? String(query.tags).split(',') : undefined;
  const searchTools = query.tools !== 'false';

  if (!q) {
    return {
      query: '',
      results: [],
      total: 0,
    };
  }

  // Search transcripts
  const results = searchTranscripts(transcriptStore, {
    query: q,
    role,
    tags,
    limit,
    searchTools,
  });

  return {
    query: q,
    results: results.map((r: TranscriptSearchResult) => ({
      session: {
        id: r.session.id,
        title: r.session.title,
        startedAt: r.session.startedAt.toISOString(),
        endedAt: r.session.endedAt?.toISOString(),
        tags: r.session.tags,
      },
      matches: r.matches.map(m => ({
        messageId: m.message.id,
        role: m.message.role,
        timestamp: m.message.timestamp.toISOString(),
        content: m.message.content,
        snippet: m.snippet,
        score: m.score,
        metadata: m.message.metadata,
      })),
      totalMatches: r.totalMatches,
      relevanceScore: r.relevanceScore,
    })),
    total: results.reduce((sum, r) => sum + r.totalMatches, 0),
    sessions: results.length,
  };
});

export function addTranscriptSessions(sessions: TranscriptSession[]): void {
  transcriptStore.push(...sessions);
}

export function clearTranscriptStore(): void {
  transcriptStore.length = 0;
}

export function getTranscriptStore(): TranscriptSession[] {
  return transcriptStore;
}
