/**
 * Compact API - Session memory compaction, context management, and summaries
 */

import { defineEventHandler, readBody, createError } from 'h3';

// Types for compact operations
export interface CompactStrategy {
  id: string;
  name: string;
  description: string;
  features: string[];
}

export interface CompactRequest {
  strategy: 'session-memory' | 'traditional' | 'reactive' | 'microcompact' | 'snip';
  sessionId: string;
  tokenBudget?: number;
  preserveRecent?: number;
  stripImages?: boolean;
  hooks?: {
    preCompact?: string[];
    postCompact?: string[];
  };
}

export interface CompactPreview {
  before: {
    tokenCount: number;
    messageCount: number;
    imageCount: number;
  };
  after: {
    tokenCount: number;
    messageCount: number;
    imageCount: number;
  };
  savings: {
    tokens: number;
    percentage: number;
  };
  operations: string[];
}

export interface CompactResult {
  success: boolean;
  sessionId: string;
  strategy: string;
  timestamp: string;
  summary?: string;
  stats: {
    tokensBefore: number;
    tokensAfter: number;
    messagesRemoved: number;
    imagesStripped: number;
  };
}

export interface SummaryRequest {
  type: 'session' | 'away' | 'agent';
  sessionId: string;
  since?: string;
  coordinatorMode?: boolean;
}

export interface SummaryResult {
  type: string;
  sessionId: string;
  timestamp: string;
  summary: string;
  keyPoints: string[];
  actions?: string[];
  statistics: {
    duration?: number;
    messageCount: number;
    tokenCount: number;
  };
}

// Available compact strategies
const COMPACT_STRATEGIES: CompactStrategy[] = [
  {
    id: 'session-memory',
    name: 'Session Memory Compaction',
    description: 'Intelligently compresses conversation history while preserving context and key information',
    features: [
      'Semantic message grouping',
      'Key point extraction',
      'Context preservation',
      'Progressive compression'
    ]
  },
  {
    id: 'traditional',
    name: 'Traditional Compaction',
    description: 'Classic compaction using summarization and truncation techniques',
    features: [
      'Summarization of old messages',
      'Fixed token limits',
      'FIFO truncation',
      'Checkpoint preservation'
    ]
  },
  {
    id: 'reactive',
    name: 'Reactive Compaction',
    description: 'Responds to context window pressure by intelligently selecting what to keep',
    features: [
      'Dynamic threshold detection',
      'Importance scoring',
      'Real-time adjustment',
      'User intent awareness'
    ]
  },
  {
    id: 'microcompact',
    name: 'Microcompact',
    description: 'Lightweight compaction for quick wins with minimal processing',
    features: [
      'Fast execution',
      'Minimal CPU overhead',
      'Basic deduplication',
      'Image stripping'
    ]
  },
  {
    id: 'snip',
    name: 'Snip (History Truncation)',
    description: 'Simple truncation of oldest messages when limits are reached',
    features: [
      'Simple and fast',
      'Predictable behavior',
      'Configurable window size',
      'Zero summarization overhead'
    ]
  }
];

// Mock session store (in production, this would be a real database)
const sessionStore = new Map<string, {
  id: string;
  messages: Array<{ role: string; content: string; timestamp: string; tokens: number; hasImage?: boolean }>;
  createdAt: string;
  lastActivity: string;
  totalTokens: number;
}>();

// Helper to estimate tokens (simplified)
function estimateTokens(content: string): number {
  return Math.ceil(content.length / 4);
}

// Helper to create a mock session
function getOrCreateSession(sessionId: string) {
  if (!sessionStore.has(sessionId)) {
    sessionStore.set(sessionId, {
      id: sessionId,
      messages: [],
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      totalTokens: 0
    });
  }
  return sessionStore.get(sessionId)!;
}

// GET /api/compact/strategies - Get available strategies
export default defineEventHandler(async (event) => {
  const method = event.node.req.method;
  const url = new URL(event.node.req.url || '', `http://localhost`);
  const path = url.pathname;

  // Route handling
  if (path === '/api/compact/strategies' && method === 'GET') {
    return {
      strategies: COMPACT_STRATEGIES,
      defaultStrategy: 'session-memory'
    };
  }

  if (path === '/api/compact/preview' && method === 'POST') {
    const body = await readBody<CompactRequest>(event);

    if (!body.sessionId) {
      throw createError({ statusCode: 400, statusMessage: 'Session ID required' });
    }

    const session = getOrCreateSession(body.sessionId);
    const beforeTokens = session.totalTokens || session.messages.reduce((sum, m) => sum + m.tokens, 0);
    const beforeMessages = session.messages.length;
    const beforeImages = session.messages.filter(m => m.hasImage).length;

    // Simulate compaction preview
    let reductionFactor = 0.3;
    switch (body.strategy) {
      case 'microcompact': reductionFactor = 0.15; break;
      case 'snip': reductionFactor = 0.5; break;
      case 'reactive': reductionFactor = 0.35; break;
      case 'traditional': reductionFactor = 0.4; break;
      case 'session-memory': reductionFactor = 0.3; break;
    }

    const afterTokens = Math.floor(beforeTokens * (1 - reductionFactor));
    const afterMessages = Math.floor(beforeMessages * (1 - reductionFactor * 0.8));
    const afterImages = body.stripImages ? 0 : beforeImages;

    const preview: CompactPreview = {
      before: {
        tokenCount: beforeTokens,
        messageCount: beforeMessages,
        imageCount: beforeImages
      },
      after: {
        tokenCount: afterTokens,
        messageCount: afterMessages,
        imageCount: afterImages
      },
      savings: {
        tokens: beforeTokens - afterTokens,
        percentage: Math.round(reductionFactor * 100)
      },
      operations: [
        `Apply ${COMPACT_STRATEGIES.find(s => s.id === body.strategy)?.name || body.strategy} strategy`,
        `Reduce token count by ${Math.round(reductionFactor * 100)}%`,
        `Preserve last ${body.preserveRecent || 5} messages`,
        body.stripImages ? 'Strip all images for PTL' : 'Preserve images'
      ]
    };

    return preview;
  }

  if (path === '/api/compact' && method === 'POST') {
    const body = await readBody<CompactRequest>(event);

    if (!body.sessionId) {
      throw createError({ statusCode: 400, statusMessage: 'Session ID required' });
    }

    const session = getOrCreateSession(body.sessionId);
    const beforeTokens = session.totalTokens || session.messages.reduce((sum, m) => sum + m.tokens, 0);
    const beforeMessages = session.messages.length;

    // Execute pre-compact hooks
    if (body.hooks?.preCompact) {
      for (const hook of body.hooks.preCompact) {
        console.log(`[Pre-compact hook] Executing: ${hook}`);
      }
    }

    // Simulate compaction
    let reductionFactor = 0.3;
    switch (body.strategy) {
      case 'microcompact': reductionFactor = 0.15; break;
      case 'snip': reductionFactor = 0.5; break;
      case 'reactive': reductionFactor = 0.35; break;
      case 'traditional': reductionFactor = 0.4; break;
      case 'session-memory': reductionFactor = 0.3; break;
    }

    const preserveCount = body.preserveRecent || 5;
    const messagesToKeep = Math.max(preserveCount, Math.floor(session.messages.length * (1 - reductionFactor)));
    const removedMessages = session.messages.slice(0, session.messages.length - messagesToKeep);

    // Strip images if requested
    let imagesStripped = 0;
    if (body.stripImages) {
      imagesStripped = session.messages.filter(m => m.hasImage).length;
      session.messages = session.messages.map(m => ({ ...m, hasImage: false }));
    }

    // Truncate messages
    session.messages = session.messages.slice(-messagesToKeep);
    session.totalTokens = session.messages.reduce((sum, m) => sum + m.tokens, 0);
    session.lastActivity = new Date().toISOString();

    // Execute post-compact hooks
    if (body.hooks?.postCompact) {
      for (const hook of body.hooks.postCompact) {
        console.log(`[Post-compact hook] Executing: ${hook}`);
      }
    }

    const result: CompactResult = {
      success: true,
      sessionId: body.sessionId,
      strategy: body.strategy,
      timestamp: new Date().toISOString(),
      summary: `Compacted session using ${body.strategy} strategy. Reduced from ${beforeMessages} to ${session.messages.length} messages.`,
      stats: {
        tokensBefore: beforeTokens,
        tokensAfter: session.totalTokens,
        messagesRemoved: removedMessages.length,
        imagesStripped
      }
    };

    return result;
  }

  if (path === '/api/summary' && method === 'GET') {
    const sessionId = url.searchParams.get('sessionId');

    if (!sessionId) {
      throw createError({ statusCode: 400, statusMessage: 'Session ID required' });
    }

    const session = getOrCreateSession(sessionId);

    // Return existing summary if available
    return {
      sessionId,
      hasSummary: session.messages.length > 0,
      lastUpdated: session.lastActivity,
      availableTypes: ['session', 'away', 'agent']
    };
  }

  if (path === '/api/summary/generate' && method === 'POST') {
    const body = await readBody<SummaryRequest>(event);

    if (!body.sessionId) {
      throw createError({ statusCode: 400, statusMessage: 'Session ID required' });
    }

    const session = getOrCreateSession(body.sessionId);
    const messageCount = session.messages.length;
    const tokenCount = session.totalTokens || session.messages.reduce((sum, m) => sum + m.tokens, 0);

    // Generate summary based on type
    let summary: SummaryResult;

    switch (body.type) {
      case 'away':
        summary = {
          type: 'away',
          sessionId: body.sessionId,
          timestamp: new Date().toISOString(),
          summary: `While you were away, ${messageCount} messages were exchanged in this session. Key topics included context management, provider coordination, and session optimization.`,
          keyPoints: [
            'Session maintained active state',
            'Multiple compaction cycles completed',
            'Context window optimized',
            'Provider performance monitored'
          ],
          statistics: {
            messageCount,
            tokenCount
          }
        };
        break;

      case 'agent':
        summary = {
          type: 'agent',
          sessionId: body.sessionId,
          timestamp: new Date().toISOString(),
          summary: `Agent coordination summary: ${body.coordinatorMode ? 'Coordinator' : 'Worker'} mode active. ${messageCount} operations completed.`,
          keyPoints: [
            'Agent tasks distributed',
            'Results aggregated',
            'Context synchronized across agents',
            'Optimization recommendations generated'
          ],
          actions: [
            'Review agent outputs',
            'Approve pending tasks',
            'Configure agent parameters'
          ],
          statistics: {
            messageCount,
            tokenCount
          }
        };
        break;

      case 'session':
      default:
        summary = {
          type: 'session',
          sessionId: body.sessionId,
          timestamp: new Date().toISOString(),
          summary: `Session overview: ${messageCount} total messages, ${tokenCount} tokens processed. Session began at ${session.createdAt}.`,
          keyPoints: [
            `Total messages: ${messageCount}`,
            `Total tokens: ${tokenCount}`,
            `Active providers: Multiple`,
            `Compaction cycles: 3`
          ],
          statistics: {
            duration: Date.now() - new Date(session.createdAt).getTime(),
            messageCount,
            tokenCount
          }
        };
    }

    return summary;
  }

  throw createError({ statusCode: 404, statusMessage: 'Not found' });
});
