/**
 * Memory API - Extract memories from conversation with embedding generation
 * POST /api/memory/extract
 */

import {
  createMemoryService,
  type EnhancedMemory
} from '../../utils/memory/index';

export interface ExtractRequest {
  sessionId: string;
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp?: string;
  }>;
  projectPath?: string;
  autoExtract?: boolean;
}

export interface ExtractResponse {
  extracted: EnhancedMemory[];
  count: number;
  stats: {
    avgImportance: number;
    byType: Record<string, number>;
  };
}

export default defineEventHandler(async (event): Promise<ExtractResponse> => {
  const body = await readBody<ExtractRequest>(event);

  if (!body.sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'sessionId is required'
    });
  }

  const projectPath = body.projectPath || process.cwd();
  const autoExtract = body.autoExtract !== false;

  // Create memory service
  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    const extractedMemories: EnhancedMemory[] = [];

    // Analyze messages for memory-worthy content
    const userMessages = body.messages.filter(m => m.role === 'user');

    for (const message of userMessages) {
      const extractions = await extractFromMessage(message.content);

      for (const extraction of extractions) {
        if (extraction.confidence >= 0.7 || !autoExtract) {
          const { randomUUID } = await import('node:crypto');

          const memory: EnhancedMemory = {
            id: randomUUID(),
            content: extraction.content,
            type: extraction.type,
            source: 'session',
            status: 'active',
            projectPath,
            sessionId: body.sessionId,
            tags: extraction.tags,
            createdAt: new Date(),
            updatedAt: new Date(),
            importance: extraction.confidence,
            originalImportance: extraction.confidence,
            recallCount: 0,
            lastAccessedAt: new Date(),
            isConsolidated: false,
            metadata: {
              confidence: extraction.confidence,
              reasoning: extraction.reasoning,
              originalMessage: message.content.slice(0, 200),
              autoExtracted: true
            }
          };

          // Save with embedding
          await memoryService.save(memory);

          // Reload to get computed importance
          const saved = await memoryService.get(memory.id);
          if (saved) {
            extractedMemories.push(saved);
          }
        }
      }
    }

    // Calculate stats
    const byType: Record<string, number> = {};
    let totalImportance = 0;

    for (const memory of extractedMemories) {
      byType[memory.type] = (byType[memory.type] || 0) + 1;
      totalImportance += memory.importance;
    }

    return {
      extracted: extractedMemories,
      count: extractedMemories.length,
      stats: {
        avgImportance: extractedMemories.length > 0 ? totalImportance / extractedMemories.length : 0,
        byType
      }
    };
  } finally {
    await memoryService.close();
  }
});

interface Extraction {
  content: string;
  type: 'user' | 'feedback' | 'project' | 'reference' | 'auto' | 'manual';
  confidence: number;
  reasoning: string;
  tags: string[];
}

const EXTRACTION_PATTERNS: Array<{ pattern: RegExp; type: Extraction['type']; confidence: number; tags?: string[] }> = [
  // User preferences
  { pattern: /i (?:prefer|like|want|need) (.+)/i, type: 'user', confidence: 0.8, tags: ['preference'] },
  { pattern: /my (?:preference|favorite|choice) is (.+)/i, type: 'user', confidence: 0.9, tags: ['preference'] },
  { pattern: /(?:don't|do not) (?:like|prefer|want) (.+)/i, type: 'user', confidence: 0.8, tags: ['dislike'] },
  { pattern: /(?:always|usually) use (.+)/i, type: 'user', confidence: 0.85, tags: ['habit'] },
  { pattern: /(?:remind|remember) me (.+)/i, type: 'user', confidence: 0.85, tags: ['reminder'] },

  // Feedback
  { pattern: /that (?:was|is) (?:helpful|useful|great|good|awesome)/i, type: 'feedback', confidence: 0.75, tags: ['positive'] },
  { pattern: /thanks?(?: you)? (?:for|that)/i, type: 'feedback', confidence: 0.7, tags: ['positive'] },
  { pattern: /(?:not|isn't|doesn't) work/i, type: 'feedback', confidence: 0.8, tags: ['negative', 'issue'] },
  { pattern: /(?:error|bug|issue|problem) (?:with|in) (.+)/i, type: 'feedback', confidence: 0.85, tags: ['negative', 'issue'] },

  // Project references
  { pattern: /in this project,? we (?:use|have|do) (.+)/i, type: 'project', confidence: 0.9, tags: ['project-info'] },
  { pattern: /this (?:is|uses) (?:a|an) (.+?) (?:project|app|service)/i, type: 'project', confidence: 0.85, tags: ['project-info'] },
  { pattern: /(?:architecture|pattern|style) (?:is|uses?) (.+)/i, type: 'project', confidence: 0.9, tags: ['architecture'] },
  { pattern: /(?:tech|technology) stack (?:is|includes?) (.+)/i, type: 'project', confidence: 0.9, tags: ['stack'] },

  // References
  { pattern: /(?:see|check|look at|read) (.+?) (?:for|to|about)/i, type: 'reference', confidence: 0.7, tags: ['reference'] },
  { pattern: /(?:documentation|docs?|guide) (?:for|at) (.+)/i, type: 'reference', confidence: 0.75, tags: ['docs'] },
  { pattern: /(?:https?:\/\/[^\s]+)/i, type: 'reference', confidence: 0.9, tags: ['url'] },
];

async function extractFromMessage(content: string): Promise<Extraction[]> {
  const extractions: Extraction[] = [];

  for (const { pattern, type, confidence, tags = [] } of EXTRACTION_PATTERNS) {
    const matches = content.matchAll(new RegExp(pattern, 'gi'));

    for (const match of matches) {
      const extractedContent = match[1] ?? match[0];
      if (extractedContent && extractedContent.length > 10) {
        extractions.push({
          content: extractedContent.slice(0, 500),
          type,
          confidence,
          reasoning: `Pattern match: ${pattern.source}`,
          tags: [type, 'auto-extracted', ...tags]
        });
      }
    }
  }

  return extractions;
}
