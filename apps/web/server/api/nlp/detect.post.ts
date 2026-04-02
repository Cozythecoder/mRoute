/**
 * POST /api/nlp/detect - Intent detection endpoint
 *
 * Detects the intent from natural language input
 *
 * Body: {
 *   input: string - Natural language command
 * }
 *
 * Response: {
 *   intent: {
 *     system: string,
 *     action: string,
 *     confidence: number,
 *     entities: Record<string, unknown>
 *   },
 *   alternatives: Array<{
 *     system: string,
 *     action: string,
 *     confidence: number
 *   }>
 * }
 */

import { defineEventHandler, readBody, createError } from 'h3';

// Simple intent patterns - can be replaced with @mroute/core implementation
const INTENT_PATTERNS = [
  // Swarm patterns
  {
    system: 'swarm' as const,
    action: 'research',
    patterns: [
      /research\s+(.+)/i,
      /investigate\s+(.+)/i,
      /explore\s+(.+)/i,
      /with\s+(\d+)\s+agents/i,
    ],
  },
  {
    system: 'swarm' as const,
    action: 'analyze',
    patterns: [
      /analyze\s+(.+)/i,
      /study\s+(.+)/i,
      /examine\s+(.+)/i,
    ],
  },
  // Agent patterns
  {
    system: 'agent' as const,
    action: 'fix',
    patterns: [
      /fix\s+(?:the\s+)?(?:bug\s+)?(?:in\s+)?(.+)/i,
      /repair\s+(.+)/i,
      /debug\s+(.+)/i,
    ],
  },
  {
    system: 'agent' as const,
    action: 'create',
    patterns: [
      /create\s+(.+)/i,
      /generate\s+(.+)/i,
      /build\s+(.+)/i,
      /make\s+(.+)/i,
    ],
  },
  {
    system: 'agent' as const,
    action: 'edit',
    patterns: [
      /edit\s+(.+)/i,
      /modify\s+(.+)/i,
      /update\s+(.+)/i,
      /change\s+(.+)/i,
    ],
  },
  // Batch patterns
  {
    system: 'batch' as const,
    action: 'refactor',
    patterns: [
      /batch\s+refactor\s+(.+)/i,
      /refactor\s+all\s+(.+)/i,
      /batch\s+update\s+(.+)/i,
    ],
  },
  {
    system: 'batch' as const,
    action: 'process',
    patterns: [
      /batch\s+process\s+(.+)/i,
      /process\s+all\s+(.+)/i,
      /batch\s+(.+)/i,
    ],
  },
  // SPARC patterns
  {
    system: 'sparc' as const,
    action: 'execute',
    patterns: [
      /use\s+sparc\s+to\s+(.+)/i,
      /sparc\s+(.+)/i,
      /orchestrate\s+(.+)/i,
    ],
  },
  // Tool patterns
  {
    system: 'tool' as const,
    action: 'search',
    patterns: [
      /search\s+(?:for\s+)?(.+)/i,
      /find\s+(.+)/i,
      /lookup\s+(.+)/i,
    ],
  },
  {
    system: 'tool' as const,
    action: 'read',
    patterns: [
      /read\s+(.+)/i,
      /show\s+(.+)/i,
      /view\s+(.+)/i,
    ],
  },
];

interface ParsedIntent {
  system: string;
  action: string;
  confidence: number;
  entities: Record<string, unknown>;
}

// Simple intent parser - can be replaced with @mroute/core implementation
function parseIntent(input: string): ParsedIntent {
  const matches: Array<{
    system: string;
    action: string;
    confidence: number;
    entities: Record<string, unknown>;
  }> = [];

  for (const patternGroup of INTENT_PATTERNS) {
    for (const pattern of patternGroup.patterns) {
      const match = input.match(pattern);
      if (match) {
        const confidence = Math.min(0.5 + (match[0]?.length ?? 0) / input.length, 0.95);
        const entities: Record<string, unknown> = {};

        // Extract entities based on capture groups
        if (match[1]) {
          entities.target = match[1];
        }
        if (match[2]) {
          entities.secondary = match[2];
        }

        // Check for agent count
        const agentCountMatch = input.match(/(\d+)\s+agents?/i);
        if (agentCountMatch) {
          entities.agentCount = parseInt(agentCountMatch[1]!, 10);
        }

        // Check for file references
        const fileMatch = input.match(/([\w-]+\.(?:ts|js|tsx|jsx|vue|py|go|rs|java))/i);
        if (fileMatch) {
          entities.file = fileMatch[1];
        }

        matches.push({
          system: patternGroup.system,
          action: patternGroup.action,
          confidence,
          entities,
        });
      }
    }
  }

  // Sort by confidence
  matches.sort((a, b) => b.confidence - a.confidence);

  if (matches.length === 0) {
    // Default to chat
    return {
      system: 'chat',
      action: 'message',
      confidence: 0.3,
      entities: { message: input },
    };
  }

  return matches[0]!;
}

function parseWithAlternatives(input: string): {
  intent: ParsedIntent;
  alternatives: ParsedIntent[];
} {
  const allMatches: ParsedIntent[] = [];

  for (const patternGroup of INTENT_PATTERNS) {
    for (const pattern of patternGroup.patterns) {
      const match = input.match(pattern);
      if (match) {
        const confidence = Math.min(0.5 + (match[0]?.length ?? 0) / input.length, 0.95);
        const entities: Record<string, unknown> = {};

        if (match[1]) {
          entities.target = match[1];
        }

        const agentCountMatch = input.match(/(\d+)\s+agents?/i);
        if (agentCountMatch) {
          entities.agentCount = parseInt(agentCountMatch[1]!, 10);
        }

        const fileMatch = input.match(/([\w-]+\.(?:ts|js|tsx|jsx|vue|py|go|rs|java))/i);
        if (fileMatch) {
          entities.file = fileMatch[1];
        }

        allMatches.push({
          system: patternGroup.system,
          action: patternGroup.action,
          confidence,
          entities,
        });
      }
    }
  }

  // Sort by confidence
  allMatches.sort((a, b) => b.confidence - a.confidence);

  if (allMatches.length === 0) {
    const chatIntent: ParsedIntent = {
      system: 'chat',
      action: 'message',
      confidence: 0.3,
      entities: { message: input },
    };
    return { intent: chatIntent, alternatives: [] };
  }

  const [primary, ...rest] = allMatches;
  return {
    intent: primary!,
    alternatives: rest.slice(0, 3), // Return top 3 alternatives
  };
}

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  // CORS headers
  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });

  if (method === 'OPTIONS') {
    return { status: 'ok' };
  }

  const body = await readBody(event);
  const { input } = body;

  if (!input || typeof input !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Input required - provide { input: string }',
    });
  }

  try {
    // Try to use @mroute/core implementation if available
    let result;
    try {
      const core = await import('@mroute/core');
      if ('createIntentParser' in core) {
        const parser = (core as any).createIntentParser();
        result = parser.parseWithAlternatives(input);
      } else {
        throw new Error('createIntentParser not available');
      }
    } catch {
      // Fall back to local implementation
      result = parseWithAlternatives(input);
    }

    return {
      intent: {
        system: result.intent.system,
        action: result.intent.action,
        confidence: result.intent.confidence,
        entities: result.intent.entities,
      },
      alternatives: result.alternatives?.map((alt: ParsedIntent) => ({
        system: alt.system,
        action: alt.action,
        confidence: alt.confidence,
      })),
    };
  } catch (error) {
    console.error('[NLP Detect Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Intent detection failed',
    });
  }
});
