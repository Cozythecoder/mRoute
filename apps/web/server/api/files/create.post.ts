/**
 * POST /api/files/create - Create a new file or directory
 */

import { createFile, createDirectory, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  const type = body.type || 'file';
  const content = body.content || '';

  try {
    if (type === 'directory') {
      await createDirectory(body.path);
      return {
        success: true,
        message: 'Directory created successfully',
        path: body.path,
        type: 'directory',
      };
    } else {
      await createFile(body.path, content);
      return {
        success: true,
        message: 'File created successfully',
        path: body.path,
        type: 'file',
      };
    }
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
      statusMessage: error instanceof Error ? error.message : 'Failed to create item',
    });
  }
});
