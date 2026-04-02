/**
 * GET /api/nlp/examples - Get example natural language commands
 *
 * Returns a list of example commands users can try
 *
 * Response: {
 *   examples: Array<{
 *     text: string,
 *     system: string,
 *     action: string,
 *     description?: string
 *   }>
 * }
 */

import { defineEventHandler } from 'h3';

const EXAMPLES = [
  {
    text: 'research quantum computing with 5 agents',
    system: 'swarm',
    action: 'research',
    description: 'Spawn a swarm to research a topic',
  },
  {
    text: 'analyze the performance of our API',
    system: 'swarm',
    action: 'analyze',
    description: 'Use swarm analysis capabilities',
  },
  {
    text: 'fix the bug in login',
    system: 'agent',
    action: 'fix',
    description: 'Spawn an agent to fix a specific file',
  },
  {
    text: 'create a new authentication middleware',
    system: 'agent',
    action: 'create',
    description: 'Generate new code with an agent',
  },
  {
    text: 'edit the user controller to add validation',
    system: 'agent',
    action: 'edit',
    description: 'Modify existing code',
  },
  {
    text: 'batch refactor all components to use new hooks',
    system: 'batch',
    action: 'refactor',
    description: 'Perform batch refactoring operations',
  },
  {
    text: 'batch process all images in the assets folder',
    system: 'batch',
    action: 'process',
    description: 'Process multiple files at once',
  },
  {
    text: 'use sparc to build an auth system',
    system: 'sparc',
    action: 'execute',
    description: 'Execute SPARC methodology for complex tasks',
  },
  {
    text: 'sparc implement a payment gateway',
    system: 'sparc',
    action: 'execute',
    description: 'Shorthand SPARC invocation',
  },
  {
    text: 'search for all uses of deprecated API',
    system: 'tool',
    action: 'search',
    description: 'Search through codebase',
  },
  {
    text: 'read the configuration file',
    system: 'tool',
    action: 'read',
    description: 'Read file contents',
  },
  {
    text: 'find all TODO comments in the project',
    system: 'tool',
    action: 'search',
    description: 'Search for specific patterns',
  },
  {
    text: 'What is the best way to handle errors in async functions?',
    system: 'chat',
    action: 'message',
    description: 'General chat with the LLM',
  },
  {
    text: 'explain how the provider router works',
    system: 'chat',
    action: 'message',
    description: 'Ask about code architecture',
  },
];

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

  // Optional: filter by system
  const query = getQuery(event);
  const systemFilter = query.system as string | undefined;

  let examples = EXAMPLES;
  if (systemFilter) {
    examples = EXAMPLES.filter(e => e.system === systemFilter);
  }

  return {
    examples,
    total: examples.length,
    systems: ['swarm', 'agent', 'batch', 'sparc', 'tool', 'chat'],
  };
});
