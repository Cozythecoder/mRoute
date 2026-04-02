/**
 * POST /api/nlp/execute - Execute natural language command
 *
 * Detects intent and executes the corresponding action
 *
 * Body: {
 *   input: string - Natural language command
 *   options?: object - Execution options
 * }
 *
 * Response: {
 *   input: string,
 *   intent: object,
 *   result: object,
 *   executed: boolean
 * }
 */

import { defineEventHandler, readBody, createError } from 'h3';

// Import types from @mroute/core
interface Intent {
  system: string;
  action: string;
  confidence: number;
  entities: Record<string, unknown>;
}

// Helper to detect intent (duplicated from detect.post.ts for self-containment)
const INTENT_PATTERNS = [
  { system: 'swarm' as const, action: 'research', patterns: [/research\s+(.+)/i, /investigate\s+(.+)/i, /explore\s+(.+)/i] },
  { system: 'swarm' as const, action: 'analyze', patterns: [/analyze\s+(.+)/i, /study\s+(.+)/i] },
  { system: 'agent' as const, action: 'fix', patterns: [/fix\s+(?:the\s+)?(?:bug\s+)?(?:in\s+)?(.+)/i, /debug\s+(.+)/i] },
  { system: 'agent' as const, action: 'create', patterns: [/create\s+(.+)/i, /generate\s+(.+)/i, /build\s+(.+)/i] },
  { system: 'agent' as const, action: 'edit', patterns: [/edit\s+(.+)/i, /modify\s+(.+)/i, /update\s+(.+)/i] },
  { system: 'batch' as const, action: 'refactor', patterns: [/batch\s+refactor\s+(.+)/i, /refactor\s+all\s+(.+)/i] },
  { system: 'batch' as const, action: 'process', patterns: [/batch\s+process\s+(.+)/i, /batch\s+(.+)/i] },
  { system: 'sparc' as const, action: 'execute', patterns: [/use\s+sparc\s+to\s+(.+)/i, /sparc\s+(.+)/i] },
  { system: 'tool' as const, action: 'search', patterns: [/search\s+(?:for\s+)?(.+)/i, /find\s+(.+)/i] },
  { system: 'tool' as const, action: 'read', patterns: [/read\s+(.+)/i, /show\s+(.+)/i] },
];

function parseIntent(input: string): Intent {
  for (const patternGroup of INTENT_PATTERNS) {
    for (const pattern of patternGroup.patterns) {
      const match = input.match(pattern);
      if (match) {
        const confidence = Math.min(0.5 + (match[0]?.length ?? 0) / input.length, 0.95);
        const entities: Record<string, unknown> = {};
        if (match[1]) entities.target = match[1];
        if (match[2]) entities.secondary = match[2];

        const agentCountMatch = input.match(/(\d+)\s+agents?/i);
        if (agentCountMatch) entities.agentCount = parseInt(agentCountMatch[1]!, 10);

        const fileMatch = input.match(/([\w-]+\.(?:ts|js|tsx|jsx|vue|py|go|rs|java))/i);
        if (fileMatch) entities.file = fileMatch[1];

        return { system: patternGroup.system, action: patternGroup.action, confidence, entities };
      }
    }
  }

  return { system: 'chat', action: 'message', confidence: 0.3, entities: { message: input } };
}

// Execute helpers
async function executeSwarm(intent: Intent, options: Record<string, unknown> = {}): Promise<unknown> {
  const target = intent.entities.target || 'general task';
  const agentCount = (intent.entities.agentCount as number) || 5;

  try {
    // Call the swarm spawn API internally
    const response = await $fetch('/api/swarm/spawn', {
      method: 'POST',
      body: {
        task: target,
        type: intent.action === 'research' ? 'research' : 'analysis',
        maxAgents: agentCount,
        topology: options.topology || 'hierarchical',
        consensus: options.consensus || 'raft',
      },
    });

    return {
      swarmId: (response as { swarmId: string }).swarmId,
      status: 'spawned',
      agentCount,
      task: target,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Swarm execution failed',
      status: 'failed',
    };
  }
}

async function executeAgent(intent: Intent, options: Record<string, unknown> = {}): Promise<unknown> {
  const target = intent.entities.target || '';
  const file = intent.entities.file as string | undefined;

  let prompt = '';
  switch (intent.action) {
    case 'fix':
      prompt = `Fix the issue in ${file || target}. Analyze the code, identify the bug, and provide a fix.`;
      break;
    case 'create':
      prompt = `Create ${target}. Ensure it follows best practices and includes appropriate error handling.`;
      break;
    case 'edit':
      prompt = `Edit ${file || target}. Make the necessary modifications as requested.`;
      break;
    default:
      prompt = `Execute task: ${target}`;
  }

  try {
    const response = await $fetch('/api/agents/spawn', {
      method: 'POST',
      body: {
        name: options.name || `${intent.action}-agent`,
        type: intent.action,
        prompt,
        mode: options.mode || 'async',
        provider: options.provider,
        model: options.model,
      },
    });

    return {
      agentId: (response as { id: string }).id,
      name: (response as { name: string }).name,
      status: 'spawned',
      action: intent.action,
      target,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Agent execution failed',
      status: 'failed',
    };
  }
}

async function executeBatch(intent: Intent, options: Record<string, unknown> = {}): Promise<unknown> {
  const target = intent.entities.target || '';

  // Batch operations would typically use the BatchManager from @mroute/core
  // For now, return a structured response
  return {
    batchId: `batch-${Date.now()}`,
    action: intent.action,
    target,
    status: 'queued',
    estimatedItems: options.estimatedItems || 'unknown',
    message: `Batch ${intent.action} operation queued for: ${target}`,
  };
}

async function executeSparc(intent: Intent, options: Record<string, unknown> = {}): Promise<unknown> {
  const target = intent.entities.target || '';

  // SPARC execution would use the SPARC orchestrator from @mroute/core
  return {
    sparcId: `sparc-${Date.now()}`,
    target,
    status: 'initiated',
    stages: ['Specification', 'Pseudocode', 'Architecture', 'Refinement', 'Completion'],
    currentStage: 'Specification',
    message: `SPARC orchestration started for: ${target}`,
  };
}

async function executeTool(intent: Intent, options: Record<string, unknown> = {}): Promise<unknown> {
  const target = intent.entities.target || '';

  try {
    if (intent.action === 'search') {
      // Call search API
      const response = await $fetch('/api/search', {
        query: { q: target, type: options.searchType || 'content' },
      });
      return { action: 'search', target, results: response };
    }

    if (intent.action === 'read') {
      // Call file read API if it looks like a file
      if (target.match(/\.[\w]+$/)) {
        const response = await $fetch(`/api/files/${encodeURIComponent(target)}`);
        return { action: 'read', file: target, content: response };
      }
      return { action: 'read', target, note: 'File read attempted' };
    }

    return { action: intent.action, target, status: 'unknown tool action' };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Tool execution failed',
      status: 'failed',
      action: intent.action,
    };
  }
}

async function executeChat(intent: Intent, options: Record<string, unknown> = {}): Promise<unknown> {
  const message = intent.entities.message as string || '';

  try {
    const response = await $fetch('/api/chat', {
      method: 'POST',
      body: {
        messages: [{ role: 'user', content: message }],
        provider: options.provider,
        model: options.model,
        temperature: options.temperature || 0.7,
      },
    });

    return {
      type: 'chat',
      message,
      response: (response as { content: unknown[] }).content || response,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Chat execution failed',
      status: 'failed',
      message,
    };
  }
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
  const { input, options = {} } = body;

  if (!input || typeof input !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Input required - provide { input: string, options?: object }',
    });
  }

  try {
    // 1. Detect intent
    let intent: Intent;
    try {
      const core = await import('@mroute/core');
      if ('createIntentParser' in core) {
        const parser = (core as any).createIntentParser();
        intent = parser.parse(input);
      } else {
        throw new Error('createIntentParser not available');
      }
    } catch {
      intent = parseIntent(input);
    }

    // 2. Execute based on intent
    let result: unknown;
    switch (intent.system) {
      case 'swarm':
        result = await executeSwarm(intent, options);
        break;
      case 'agent':
        result = await executeAgent(intent, options);
        break;
      case 'batch':
        result = await executeBatch(intent, options);
        break;
      case 'sparc':
        result = await executeSparc(intent, options);
        break;
      case 'tool':
        result = await executeTool(intent, options);
        break;
      default:
        result = await executeChat(intent, options);
    }

    return {
      input,
      intent: {
        system: intent.system,
        action: intent.action,
        confidence: intent.confidence,
        entities: intent.entities,
      },
      result,
      executed: true,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[NLP Execute Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Execution failed',
    });
  }
});
