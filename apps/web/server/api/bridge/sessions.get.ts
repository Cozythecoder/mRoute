/**
 * GET /api/bridge/sessions - List all bridge sessions
 */

interface BridgeSession {
  id: string;
  status: string;
  startTime: string;
  endTime?: string;
  currentActivity?: string;
  activities: string[];
  url?: string;
}

interface BridgeEngine {
  getSessions(): BridgeSession[];
}

// Stub function - would be imported from start.post in real implementation
function getBridgeEngine(): BridgeEngine | null {
  return null;
}

export default defineEventHandler(async (event) => {
  const engine = getBridgeEngine();

  if (!engine) {
    return {
      success: false,
      error: 'Bridge is not running',
      sessions: [],
    };
  }

  try {
    const sessions = engine.getSessions();

    return {
      success: true,
      sessions: sessions.map((session: BridgeSession) => ({
        id: session.id,
        status: session.status,
        startTime: session.startTime,
        endTime: session.endTime,
        currentActivity: session.currentActivity,
        activities: session.activities.slice(-5), // Last 5 activities
        url: session.url,
      })),
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      sessions: [],
    };
  }
});
