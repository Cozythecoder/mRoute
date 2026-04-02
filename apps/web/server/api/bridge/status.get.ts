/**
 * GET /api/bridge/status - Get bridge status
 */
import { getBridgeEngine } from './start.post';

export default defineEventHandler(async (event) => {
  const engine = getBridgeEngine();

  if (!engine) {
    return {
      running: false,
      state: 'stopped',
      error: null,
    };
  }

  const status = engine.getStatus();

  return {
    running: engine.isActive(),
    state: status.state,
    bridgeId: status.bridgeId,
    environmentId: status.environmentId,
    activeSessions: status.activeSessions,
    maxSessions: status.maxSessions,
    error: status.error,
    lastActivity: status.lastActivity,
  };
});
