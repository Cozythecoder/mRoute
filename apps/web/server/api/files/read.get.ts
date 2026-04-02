/**
 * GET /api/files/read - Read file contents
 */

import {
  readFile,
  readBinaryFile,
  isImageFile,
  isPDFFile,
  isNotebookFile,
  readNotebook,
  getFileStats,
  FileOperationError,
} from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  // Validate required parameters
  const filePath = query.path as string;
  if (!filePath) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  // Optional parameters
  const offset = query.offset ? parseInt(query.offset as string, 10) : undefined;
  const limit = query.limit ? parseInt(query.limit as string, 10) : undefined;
  const encoding = (query.encoding as BufferEncoding) || 'utf-8';
  const maxTokens = query.maxTokens ? parseInt(query.maxTokens as string, 10) : undefined;

  try {
    const stats = await getFileStats(filePath);

    if (!stats.exists) {
      throw createError({
        statusCode: 404,
        statusMessage: `File not found: ${filePath}`,
      });
    }

    if (stats.isDirectory) {
      throw createError({
        statusCode: 400,
        statusMessage: `Path is a directory: ${filePath}`,
      });
    }

    // Handle image files
    if (isImageFile(filePath)) {
      const buffer = await readBinaryFile(filePath);
      const base64 = buffer.toString('base64');
      const mimeType = getImageMimeType(filePath);

      return {
        path: filePath,
        type: 'image',
        mimeType,
        data: base64,
        size: stats.size,
        mtime: stats.mtime,
      };
    }

    // Handle PDF files
    if (isPDFFile(filePath)) {
      const buffer = await readBinaryFile(filePath);
      const base64 = buffer.toString('base64');

      return {
        path: filePath,
        type: 'pdf',
        mimeType: 'application/pdf',
        data: base64,
        size: stats.size,
        mtime: stats.mtime,
      };
    }

    // Handle notebook files
    if (isNotebookFile(filePath)) {
      const notebook = await readNotebook(filePath);

      return {
        path: filePath,
        type: 'notebook',
        content: notebook,
        size: stats.size,
        mtime: stats.mtime,
        gitTracked: stats.gitTracked,
      };
    }

    // Handle text files
    const result = await readFile({
      path: filePath,
      offset,
      limit,
      encoding: stats.isBinary ? undefined : encoding,
    });

    // Apply token limit if specified (approximate: ~4 chars per token)
    let content = result.content;
    if (maxTokens && content.length > maxTokens * 4) {
      content = content.slice(0, maxTokens * 4);
      result.isTruncated = true;
    }

    return {
      path: result.path,
      type: 'text',
      content,
      isTruncated: result.isTruncated,
      totalLines: result.totalLines,
      startLine: result.startLine,
      endLine: result.endLine,
      encoding: result.encoding,
      size: result.size,
      mtime: result.mtime,
      gitTracked: stats.gitTracked,
      isBinary: stats.isBinary,
    };
  } catch (error) {
    if (error instanceof FileOperationError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' || error.code === 'BLOCKED_PATH' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code, details: error.details },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to read file',
    });
  }
});

function getImageMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();
  const mimeTypes: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    bmp: 'image/bmp',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
  };
  return mimeTypes[ext || ''] || 'application/octet-stream';
}
