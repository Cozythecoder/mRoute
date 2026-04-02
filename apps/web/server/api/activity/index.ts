import {
  getActivityStore,
  type ActivityQuery,
  type ActivityType,
  type ActivityStatus,
  type SystemActivity,
} from '../../utils/activity';

const activityStore = getActivityStore();

function handleActivityGet(event: any) {
  const query = getQuery(event);

  const options: ActivityQuery = {
    projectRoot: query.projectRoot as string | undefined,
    limit: query.limit ? parseInt(query.limit as string, 10) : 20,
    before: query.before ? parseInt(query.before as string, 10) : undefined,
    after: query.after ? parseInt(query.after as string, 10) : undefined,
    agentId: query.agentId as string | undefined,
    providerName: query.providerName as string | undefined,
  };

  // Handle type filter (can be single or array)
  if (query.types) {
    const typesParam = query.types as string;
    options.types = typesParam.split(',') as ActivityType[];
  }

  // Handle status filter
  if (query.status) {
    options.status = query.status as ActivityStatus;
  }

  const activities: SystemActivity[] = activityStore.query(options);

  return {
    activities,
    total: activities.length,
    hasMore: activities.length === options.limit,
  };
}

async function handleActivityPost(event: any) {
  const body = await readBody(event);

  if (!body.type || !body.status || !body.message) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: type, status, message',
    });
  }

  const activity = activityStore.add(
    body.type as ActivityType,
    body.status as ActivityStatus,
    body.message,
    body.metadata,
    { projectRoot: body.projectRoot }
  );

  return {
    id: activity.id,
    timestamp: activity.timestamp,
    type: activity.type,
    status: activity.status,
    message: activity.message,
  };
}

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;

  // CORS headers
  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });

  if (method === 'OPTIONS') {
    return { status: 'ok' };
  }

  try {
    // GET /api/activity - List activities
    if (method === 'GET') {
      return handleActivityGet(event);
    }

    // POST /api/activity - Create new activity (for external tracking)
    if (method === 'POST') {
      return await handleActivityPost(event);
    }

    throw createError({
      statusCode: 405,
      statusMessage: 'Method not allowed',
    });

  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Activity API Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to process activity request',
    });
  }
});
