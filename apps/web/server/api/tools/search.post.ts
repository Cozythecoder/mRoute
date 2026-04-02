/**
 * Tool Search API Endpoint
 * POST /api/tools/search
 * Search for tools by query string
 */

async function getToolRegistry() {
  const { toolRegistry, ensureToolsRegistered } = await import('@mroute/core') as any;
  ensureToolsRegistered();
  return { toolRegistry };
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  // Validate request
  if (!body || typeof body !== 'object') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Request body is required',
    });
  }

  const { query, category, limit } = body;

  if (!query || typeof query !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Search query is required',
    });
  }

  try {
    const { toolRegistry } = await getToolRegistry();

    // Search for tools
    const results = toolRegistry.search({
      query,
      category,
      limit: limit || 10,
    });

    return {
      success: true,
      data: {
        query,
        tools: results.tools,
        total: results.total,
      },
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Search failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
