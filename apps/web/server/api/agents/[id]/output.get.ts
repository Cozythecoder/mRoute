/**
 * GET /api/agents/:id/output - Stream agent output (SSE) or get buffered output
 *
 * Query: {
 *   since?: number - Get output since sequence number
 *   stream?: boolean - Enable SSE streaming (default: true if Accept: text/event-stream)
 * }
 *
 * SSE Response: stream of { type: 'output' | 'status' | 'error', data: AgentOutput }
 *
 * JSON Response: {
 *   outputs: AgentOutput[],
 *   total: number,
 *   agent: { id, name, status }
 * }
 */

import { RealAgentManager } from '../../utils/agents/manager';

declare global {
  var __mrouteRealAgentManager: RealAgentManager | undefined;
}

function getAgentManager(): RealAgentManager {
  if (!globalThis.__mrouteRealAgentManager) {
    globalThis.__mrouteRealAgentManager = new RealAgentManager();
  }

  return globalThis.__mrouteRealAgentManager;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const agentId = getRouterParam(event, 'id');

  if (!agentId) {
    throw createError({ statusCode: 400, statusMessage: 'Agent ID is required' });
  }

  const query = getQuery(event);
  const since = typeof query.since === 'string' ? parseInt(query.since, 10) : undefined;

  // Check if this is an SSE request
  const accept = getRequestHeader(event, 'accept') ?? '';
  const isSSE = accept.includes('text/event-stream');

  const manager = getAgentManager();

  // Check agent exists
  const agent = manager.getAgent(agentId);
  if (!agent) {
    if (isSSE) {
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      event.node.res.write(`data: ${JSON.stringify({ type: 'error', error: 'Agent not found' })}\n\n`);
      event.node.res.end();
      return;
    }
    throw createError({ statusCode: 404, statusMessage: 'Agent not found' });
  }

  if (isSSE) {
    // Set up SSE
    setResponseHeaders(event, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    // Send initial agent info
    event.node.res.write(`data: ${JSON.stringify({
      type: 'info',
      agent: {
        id: agent.config.id,
        name: agent.config.name,
        type: agent.config.type,
        status: agent.status,
      }
    })}\n\n`);

    // Send existing output
    const existingOutput = manager.getAgentOutput(agentId, since);
    for (const output of existingOutput) {
      event.node.res.write(`data: ${JSON.stringify({ type: 'output', data: output })}\n\n`);
    }

    // Subscribe to new output
    let lastOutput = existingOutput.length > 0
      ? existingOutput[existingOutput.length - 1]!.sequence
      : since ?? -1;

    const unsubscribe = manager.subscribeToOutput(agentId, (output) => {
      if (output.sequence > lastOutput) {
        event.node.res.write(`data: ${JSON.stringify({ type: 'output', data: output })}\n\n`);
        lastOutput = output.sequence;
      }
    });

    // Check for status changes
    const checkStatus = setInterval(() => {
      const currentAgent = manager.getAgent(agentId);
      if (!currentAgent) {
        event.node.res.write(`data: ${JSON.stringify({ type: 'error', error: 'Agent removed' })}\n\n`);
        clearInterval(checkStatus);
        unsubscribe();
        event.node.res.end();
        return;
      }

      if (['completed', 'failed', 'killed', 'crashed'].includes(currentAgent.status)) {
        event.node.res.write(`data: ${JSON.stringify({
          type: 'status',
          status: currentAgent.status,
          exitCode: currentAgent.process.exitCode,
        })}\n\n`);
        // Keep connection open a bit longer for any final output
        setTimeout(() => {
          clearInterval(checkStatus);
          unsubscribe();
          event.node.res.end();
        }, 2000);
      }
    }, 1000);

    // Clean up on client disconnect
    event.node.req.on('close', () => {
      clearInterval(checkStatus);
      unsubscribe();
    });

    return;
  } else {
    // Regular JSON response
    const outputs = manager.getAgentOutput(agentId, since);

    return {
      success: true,
      outputs: outputs.map(o => ({
        ...o,
        timestamp: o.timestamp.toISOString(),
      })),
      total: outputs.length,
      agent: {
        id: agent.config.id,
        name: agent.config.name,
        status: agent.status,
        pid: agent.process.pid,
        containerId: agent.process.containerId,
      },
    };
  }
});
