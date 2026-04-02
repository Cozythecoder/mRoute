/**
 * POST /api/storage/agents - Create or update an agent
 */

import { getAgentStorage, type Agent } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody(event);

    if (!body.name || !body.type) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Agent name and type are required',
      });
    }

    const agentStorage = getAgentStorage();

    let agent: Agent;

    if (body.id) {
      // Update existing
      const updated = agentStorage.update(body.id, {
        name: body.name,
        type: body.type,
        process_id: body.process_id,
        status: body.status ?? 'idle',
        config: body.config,
      });

      if (!updated) {
        throw createError({
          statusCode: 404,
          statusMessage: 'Agent not found',
        });
      }
      agent = updated;
    } else {
      // Create new
      agent = agentStorage.create({
        name: body.name,
        type: body.type,
        process_id: body.process_id,
        status: body.status ?? 'idle',
        spawned_at: Date.now(),
        config: body.config ?? {},
      });
    }

    return {
      success: true,
      agent,
      created: !body.id,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to save agent',
    });
  }
});
