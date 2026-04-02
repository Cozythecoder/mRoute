import { getHistoryManager } from '../../utils/history'

export default defineEventHandler(async (event) => {
  const body = await readBody<{
    query?: string
    projectRoot?: string
    workingDir?: string
    limit?: number
    before?: number | string
    after?: number | string
    exitCode?: number
    unique?: boolean
  }>(event)

  try {
    const history = getHistoryManager(body.projectRoot)
    const result = history.search({
      query: body.query || '',
      projectRoot: body.projectRoot,
      workingDir: body.workingDir,
      limit: body.limit ?? 50,
      before: typeof body.before === 'string' ? parseInt(body.before, 10) : body.before,
      after: typeof body.after === 'string' ? parseInt(body.after, 10) : body.after,
      exitCode: body.exitCode,
      unique: body.unique ?? true,
    })

    return {
      ...result,
      entries: result.entries.map((entry) => history.expandEntry(entry)),
    }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to search history',
    })
  }
})
