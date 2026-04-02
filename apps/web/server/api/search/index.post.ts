import { type FileEntry, type TranscriptSession, type ToolDefinition } from '@mroute/core/search';

interface IndexUpdateRequest {
  type: 'files' | 'transcripts' | 'tools' | 'content';
  data: unknown;
}

/**
 * POST /api/search/index - Update search index
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<IndexUpdateRequest>(event);

  if (!body || !body.type) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing index update type',
    });
  }

  try {
    switch (body.type) {
      case 'files':
        return updateFileIndex(body.data as FileEntry[]);
      case 'transcripts':
        return updateTranscriptIndex(body.data as TranscriptSession[]);
      case 'tools':
        return updateToolIndex(body.data as ToolDefinition[]);
      default:
        throw createError({
          statusCode: 400,
          statusMessage: `Unknown index type: ${body.type}`,
        });
    }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Index update failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
});

function updateFileIndex(files: FileEntry[]) {
  // Store in Nitro storage for persistence
  const storage = useStorage('search');

  for (const file of files) {
    storage.setItem(`file:${file.path}`, file);
  }

  return {
    success: true,
    type: 'files',
    indexed: files.length,
  };
}

function updateTranscriptIndex(sessions: TranscriptSession[]) {
  const storage = useStorage('search');

  for (const session of sessions) {
    storage.setItem(`transcript:${session.id}`, session);
  }

  return {
    success: true,
    type: 'transcripts',
    indexed: sessions.length,
  };
}

function updateToolIndex(tools: ToolDefinition[]) {
  const storage = useStorage('search');

  for (const tool of tools) {
    storage.setItem(`tool:${tool.name}`, tool);
  }

  return {
    success: true,
    type: 'tools',
    indexed: tools.length,
  };
}
