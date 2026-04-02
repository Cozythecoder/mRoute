/**
 * POST /api/swarm/kill - Kill a swarm and all its agents
 *
 * Body: {
 *   swarmId: string,
 *   force?: boolean - Force kill without graceful shutdown (default: false)
 * }
 *
 * Response: {
 *   swarmId: string,
 *   status: 'killed',
 *   agentsTerminated: number,
 *   killedAt: string
 * }
 *
 * SSE Events:
 *   event: progress
 *   data: {"swarmId": "...", "status": "terminating", "progress": 50, "message": "Stopping agents..."}
 *
 *   event: complete
 *   data: {"swarmId": "...", "status": "killed", "agentsTerminated": 5}
 */

import { activeSwarms } from './spawn.post';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // 1. Read body
    const body = await readBody<{
      swarmId?: string;
      force?: boolean;
    }>(event);

    if (!body?.swarmId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'swarmId is required',
      });
    }

    const { swarmId, force = false } = body;

    // 2. Find swarm
    const swarm = activeSwarms.get(swarmId);
    if (!swarm) {
      throw createError({
        statusCode: 404,
        statusMessage: `Swarm not found: ${swarmId}`,
      });
    }

    // 3. Check Accept header for SSE
    const accept = event.node.req.headers.accept ?? '';
    const isSSE = accept.includes('text/event-stream');

    // 4. Get current agent count
    const allAgents = swarm.swarmManager.getAllAgents();
    const agentCount = allAgents.length;

    if (isSSE) {
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      // Send initial progress
      event.node.res.write(
        `event: progress\ndata: ${JSON.stringify({
          swarmId,
          status: 'terminating',
          progress: 10,
          message: `Initiating ${force ? 'forced' : 'graceful'} shutdown`,
        })}\n\n`
      );

      // Send progress
      event.node.res.write(
        `event: progress\ndata: ${JSON.stringify({
          swarmId,
          status: 'terminating',
          progress: 50,
          message: `Shutting down ${agentCount} agents`,
        })}\n\n`
      );

      // Perform shutdown
      try {
        await swarm.swarmManager.shutdown();

        // Send completion
        event.node.res.write(
          `event: complete\ndata: ${JSON.stringify({
            swarmId,
            status: 'killed',
            agentsTerminated: agentCount,
            force,
            killedAt: new Date().toISOString(),
          })}\n\n`
        );
      } catch (error) {
        event.node.res.write(
          `event: error\ndata: ${JSON.stringify({
            swarmId,
            error: error instanceof Error ? error.message : 'Shutdown failed',
          })}\n\n`
        );
      }

      // Remove from active swarms
      swarm.status = 'killed';
      activeSwarms.delete(swarmId);

      event.node.res.end();
      return;
    } else {
      // Regular JSON response
      try {
        // Shutdown swarm
        await swarm.swarmManager.shutdown();

        // Remove from active swarms
        swarm.status = 'killed';
        activeSwarms.delete(swarmId);

        return {
          swarmId,
          status: 'killed',
          agentsTerminated: agentCount,
          force,
          killedAt: new Date().toISOString(),
        };
      } catch (error) {
        throw createError({
          statusCode: 500,
          statusMessage: error instanceof Error ? error.message : 'Failed to kill swarm',
        });
      }
    }
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Kill Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to kill swarm',
    });
  }
});
