/**
 * GET /api/activity - Live activity feed from the server activity store
 */

import {
  getActivityStore,
  type ActivityQuery,
  type ActivityStatus,
  type ActivityType,
} from '../utils/activity'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
  }

  try {
    const query = getQuery(event)
    const activityStore = getActivityStore()

    const options: ActivityQuery = {
      projectRoot: query.projectRoot as string | undefined,
      limit: query.limit ? parseInt(query.limit as string, 10) : 20,
      before: query.before ? parseInt(query.before as string, 10) : undefined,
      after: query.after ? parseInt(query.after as string, 10) : undefined,
      agentId: query.agentId as string | undefined,
      providerName: query.providerName as string | undefined,
      sessionId: query.sessionId as string | undefined,
    }

    if (query.types) {
      options.types = String(query.types).split(',') as ActivityType[]
    }

    if (query.status) {
      options.status = query.status as ActivityStatus
    }

    const activities = activityStore.query(options)

    return {
      activities,
      total: activities.length,
      stats: activityStore.getStats(),
      generatedAt: Date.now(),
    }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage:
        error instanceof Error ? error.message : 'Failed to fetch live activity feed',
    })
  }
})
