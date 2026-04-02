/**
 * POST /api/files/save - Write file contents
 */

import { writeFileContent, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  if (typeof body.content !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: content',
    });
  }

  try {
    await writeFileContent(body.path, body.content, {
      encoding: body.encoding || 'utf-8',
      createBackup: body.createBackup || false,
    });

    return {
      success: true,
      message: 'File saved successfully',
      path: body.path,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to write file',
    });
  }
});
