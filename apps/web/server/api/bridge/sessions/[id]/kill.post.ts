/**
 * POST /api/bridge/sessions/:id/kill - Kill a specific session
 */
import { getBridgeEngine } from '../../start.post';

export default defineEventHandler(async (event) => {
  const sessionId = getRouterParam(event, 'id');
  const body = await readBody(event);

  if (!sessionId) {
    return {
      success: false,
      error: 'Session ID is required',
    };
  }

  const engine = getBridgeEngine();

  if (!engine) {
    return {
      success: false,
      error: 'Bridge is not running',
    };
  }

  try {
    const result = await engine.killSession(sessionId, body?.force ?? false);

    if (result.success) {
      return {
        success: true,
        message: `Session ${sessionId} killed`,
      };
    } else {
      return {
        success: false,
        error: result.error,
      };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
});
