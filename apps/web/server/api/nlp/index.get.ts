/**
 * GET /api/nlp - NLP API documentation
 *
 * Returns documentation for all NLP endpoints
 *
 * Response: {
 *   endpoints: Array<{
 *     path: string,
 *     method: string,
 *     description: string,
 *     body?: object,
 *     response?: object
 *   }>
 * }
 */

import { defineEventHandler } from 'h3';

export default defineEventHandler((event) => {
  // CORS headers
  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });

  const method = event.node.req.method;
  if (method === 'OPTIONS') {
    return { status: 'ok' };
  }

  return {
    name: 'mRoute NLP API',
    description: 'Natural language processing endpoints for intent detection and execution',
    version: '1.0.0',
    basePath: '/api/nlp',
    endpoints: [
      {
        path: '/api/nlp',
        method: 'GET',
        description: 'This documentation endpoint',
        response: { documentation: 'object' },
      },
      {
        path: '/api/nlp/detect',
        method: 'POST',
        description: 'Detect intent from natural language input',
        body: {
          input: 'string - Natural language command',
        },
        response: {
          intent: {
            system: 'string - Target system (swarm|agent|batch|sparc|tool|chat)',
            action: 'string - Action to perform',
            confidence: 'number - Confidence score (0-1)',
            entities: 'object - Extracted entities',
          },
          alternatives: 'array - Alternative intents',
        },
      },
      {
        path: '/api/nlp/execute',
        method: 'POST',
        description: 'Execute a natural language command',
        body: {
          input: 'string - Natural language command',
          options: 'object - Execution options (optional)',
        },
        response: {
          input: 'string - Original input',
          intent: 'object - Detected intent',
          result: 'object - Execution result',
          executed: 'boolean - Success status',
          timestamp: 'string - ISO timestamp',
        },
      },
      {
        path: '/api/nlp/stream',
        method: 'POST',
        description: 'Execute with Server-Sent Events (SSE) for real-time progress',
        body: {
          input: 'string - Natural language command',
          options: 'object - Execution options (optional)',
        },
        sseEvents: [
          'intent - Intent detection status',
          'progress - Execution progress updates',
          'complete - Final result',
          'error - Error information',
        ],
      },
      {
        path: '/api/nlp/examples',
        method: 'GET',
        description: 'Get example natural language commands',
        query: {
          system: 'string - Filter by system (optional)',
        },
        response: {
          examples: 'array - List of example commands',
          total: 'number - Total examples',
          systems: 'array - Available systems',
        },
      },
    ],
    systems: {
      swarm: {
        description: 'Multi-agent swarm orchestration',
        actions: ['research', 'analyze'],
        endpoints: ['/api/swarm/spawn', '/api/swarm/status'],
      },
      agent: {
        description: 'Single agent execution',
        actions: ['fix', 'create', 'edit'],
        endpoints: ['/api/agents/spawn'],
      },
      batch: {
        description: 'Batch processing operations',
        actions: ['refactor', 'process'],
        endpoints: [],
      },
      sparc: {
        description: 'SPARC methodology orchestration',
        actions: ['execute'],
        endpoints: [],
      },
      tool: {
        description: 'Direct tool execution',
        actions: ['search', 'read'],
        endpoints: ['/api/search', '/api/files'],
      },
      chat: {
        description: 'Direct LLM chat',
        actions: ['message'],
        endpoints: ['/api/chat'],
      },
    },
    usage: {
      basic: {
        description: 'Basic execution',
        example: `POST /api/nlp/execute
{ "input": "research quantum computing with 5 agents" }`,
      },
      streaming: {
        description: 'Streaming execution with progress updates',
        example: `POST /api/nlp/stream
Headers: Accept: text/event-stream
{ "input": "research quantum computing with 5 agents" }`,
      },
      detectOnly: {
        description: 'Intent detection without execution',
        example: `POST /api/nlp/detect
{ "input": "research quantum computing with 5 agents" }`,
      },
    },
  };
});
