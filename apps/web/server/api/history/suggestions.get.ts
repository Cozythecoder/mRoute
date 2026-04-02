import { getHistoryManager } from '../../utils/history';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const partial = query.q as string;

  if (!partial) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Query parameter "q" is required'
    });
  }

  try {
    const history = getHistoryManager(query.projectRoot as string | undefined);
    const options = {
      projectRoot: query.projectRoot as string | undefined,
      limit: query.limit ? parseInt(query.limit as string, 10) : 10,
    };

    const suggestions = history.getSuggestions(partial, options);

    return {
      partial,
      suggestions,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get suggestions'
    });
  }
});
