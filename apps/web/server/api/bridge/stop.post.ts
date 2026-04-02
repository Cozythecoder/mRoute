/**
 * POST /api/bridge/stop - Stop the bridge
 */
import { getBridgeEngine, setBridgeEngine } from './start.post';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const engine = getBridgeEngine();

  if (!engine) {
    return {
      success: false,
      error: 'Bridge is not running',
    };
  }

  try {
    const result = await engine.stop(body?.force ?? false);

    if (result.success) {
      setBridgeEngine(null);
      return {
        success: true,
        message: 'Bridge stopped successfully',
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
