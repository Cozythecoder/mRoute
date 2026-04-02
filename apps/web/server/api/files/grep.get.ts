/**
 * GET /api/files/grep - Search file contents
 */

import { searchGrep, FileOperationError } from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  // Validate required parameters
  const pattern = query.pattern as string;
  if (!pattern) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: pattern',
    });
  }

  const options = {
    path: query.path as string | undefined,
    glob: query.glob as string | undefined,
    context: query.context ? parseInt(query.context as string, 10) : 2,
    offset: query.offset ? parseInt(query.offset as string, 10) : 0,
    limit: query.limit ? parseInt(query.limit as string, 10) : 100,
  };

  try {
    const result = await searchGrep(pattern, options);

    return {
      success: true,
      pattern: result.pattern,
      matches: result.matches.map(match => ({
        path: match.path,
        line: match.line,
        column: match.column,
        content: match.content,
        context: {
          before: match.contextBefore,
          after: match.contextAfter,
        },
      })),
      total: result.total,
      truncated: result.truncated,
      filesSearched: result.filesSearched,
      pagination: {
        offset: options.offset,
        limit: options.limit,
        hasMore: result.truncated,
      },
    };
  } catch (error) {
    if (error instanceof FileOperationError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to search file contents',
    });
  }
});
