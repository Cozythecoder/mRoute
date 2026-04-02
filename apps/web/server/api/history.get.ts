import { getHistoryManager } from '../utils/history'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  try {
    const history = getHistoryManager(query.projectRoot as string | undefined)
    const options = {
      projectRoot: query.projectRoot as string | undefined,
      workingDir: query.workingDir as string | undefined,
      limit: query.limit ? parseInt(query.limit as string, 10) : 50,
      unique: query.unique === 'true',
    }

    const entries = history.getAll(options)

    return {
      entries: entries.map((entry) => history.expandEntry(entry)),
      total: entries.length,
    }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get history',
    })
  }
})
