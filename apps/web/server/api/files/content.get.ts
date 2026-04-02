/**
 * GET /api/files/content - Read file contents
 */

import { readFileContent, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  const filePath = query.path as string;
  if (!filePath) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  const offset = query.offset ? parseInt(query.offset as string, 10) : undefined;
  const limit = query.limit ? parseInt(query.limit as string, 10) : undefined;
  const encoding = (query.encoding as BufferEncoding) || 'utf-8';

  try {
    const result = await readFileContent(filePath, { offset, limit, encoding });

    // Get file extension for language detection
    const ext = filePath.split('.').pop()?.toLowerCase() || '';
    const language = ext;

    return {
      success: true,
      data: {
        path: filePath,
        content: result.content,
        isBinary: result.isBinary,
        size: result.size,
        totalLines: result.totalLines,
        language,
      },
    };
  } catch (error) {
    if (error instanceof FileSystemError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' || error.code === 'BLOCKED_PATH' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to read file',
    });
  }
});
