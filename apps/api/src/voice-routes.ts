/**
 * Voice API Routes for mRoute API Server
 * Handles voice mode endpoints with OAuth-only auth and GrowthBook kill-switch
 */

import type { IncomingMessage } from "node:http";
import type { AuthManager } from "@mroute/core";

// Voice session state
interface VoiceSession {
  id: string;
  userId: string;
  status: "idle" | "recording" | "processing" | "error";
  mode: "push-to-talk" | "continuous";
  startTime?: string;
  endTime?: string;
  transcripts: Array<{
    text: string;
    isFinal: boolean;
    timestamp: string;
    confidence?: number;
  }>;
  error?: string;
  vadEnabled: boolean;
  language?: string;
}

// In-memory voice session storage (per-user)
const voiceSessions = new Map<string, VoiceSession>();

// Active SSE connections for transcription streaming
const sseConnections = new Map<string, (data: unknown) => void>();

// GrowthBook feature flag check (cached)
let voiceKillSwitchCache: boolean | null = null;
let voiceKillSwitchCacheTime = 0;
const VOICE_KILL_SWITCH_CACHE_TTL = 60000; // 1 minute

export interface VoiceRouteResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  stream?: boolean;
}

/**
 * Check if voice mode is enabled via GrowthBook kill-switch
 * Returns true unless the kill-switch is flipped
 */
function isVoiceEnabled(): boolean {
  // Check cache
  if (voiceKillSwitchCache !== null && Date.now() - voiceKillSwitchCacheTime < VOICE_KILL_SWITCH_CACHE_TTL) {
    return voiceKillSwitchCache;
  }

  // Default: enabled (false means NOT killed)
  // In production, this would fetch from GrowthBook
  const killSwitch = process.env.MROUTE_VOICE_KILLSWITCH === "true";
  voiceKillSwitchCache = !killSwitch;
  voiceKillSwitchCacheTime = Date.now();
  return voiceKillSwitchCache;
}

/**
 * Check if user has valid OAuth token (not API key)
 */
async function hasOAuthAuth(authManager: AuthManager, token: string): Promise<boolean> {
  try {
    const session = await authManager.validateSession(token);
    // Only allow OAuth sessions (not API keys)
    // Valid OAuth providers are "anthropic" and "sso", not "api_key" or "device_token"
    return session.provider === "anthropic" || session.provider === "sso";
  } catch {
    return false;
  }
}

function getAuthToken(req: IncomingMessage): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader) return undefined;

  const parts = authHeader.split(" ");
  if (parts.length === 2 && parts[0]!.toLowerCase() === "bearer") {
    return parts[1];
  }
  return undefined;
}

function generateSessionId(): string {
  return `voice_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

export async function handleVoiceRoutes(
  url: string,
  method: string,
  body: string,
  authManager: AuthManager,
  req: IncomingMessage
): Promise<VoiceRouteResult | null> {
  const token = getAuthToken(req);

  // GET /api/voice/status - Get voice mode status
  if (url === "/api/voice/status" && method === "GET") {
    if (!token) {
      return {
        status: 200,
        body: {
          enabled: false,
          authenticated: false,
          hasOAuth: false,
          killSwitchActive: !isVoiceEnabled(),
          message: "Authentication required"
        }
      };
    }

    const hasAuth = await hasOAuthAuth(authManager, token);
    const enabled = isVoiceEnabled() && hasAuth;

    // Get user's voice session if exists
    const session = token ? voiceSessions.get(token) : undefined;

    return {
      status: 200,
      body: {
        enabled,
        authenticated: true,
        hasOAuth: hasAuth,
        killSwitchActive: !isVoiceEnabled(),
        session: session ? {
          id: session.id,
          status: session.status,
          mode: session.mode,
          vadEnabled: session.vadEnabled,
          language: session.language,
        } : null,
        supportedModes: ["push-to-talk", "continuous"],
        features: {
          vad: true,
          interimResults: true,
          waveform: true,
          streaming: true,
        },
        message: enabled ? "Voice mode ready" : hasAuth ? "Voice mode temporarily disabled" : "OAuth required for voice mode"
      }
    };
  }

  // POST /api/voice/start - Start voice recording
  if (url === "/api/voice/start" && method === "POST") {
    if (!token) {
      return { status: 401, body: { error: "Authentication required" } };
    }

    const hasAuth = await hasOAuthAuth(authManager, token);
    if (!hasAuth) {
      return { status: 403, body: { error: "Voice mode requires OAuth authentication (API keys not supported)" } };
    }

    if (!isVoiceEnabled()) {
      return { status: 503, body: { error: "Voice mode temporarily disabled" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const mode = (payload.mode as "push-to-talk" | "continuous") || "push-to-talk";
    const vadEnabled = payload.vadEnabled !== false; // Default true
    const language = typeof payload.language === "string" ? payload.language : undefined;

    // Create new voice session
    const session: VoiceSession = {
      id: generateSessionId(),
      userId: token,
      status: "recording",
      mode,
      startTime: new Date().toISOString(),
      transcripts: [],
      vadEnabled,
      language,
    };

    voiceSessions.set(token, session);

    return {
      status: 200,
      body: {
        success: true,
        sessionId: session.id,
        status: session.status,
        mode: session.mode,
        startTime: session.startTime,
        vadEnabled: session.vadEnabled,
        language: session.language,
        message: `Voice recording started in ${mode} mode`
      }
    };
  }

  // POST /api/voice/stop - Stop voice recording
  if (url === "/api/voice/stop" && method === "POST") {
    if (!token) {
      return { status: 401, body: { error: "Authentication required" } };
    }

    const session = voiceSessions.get(token);
    if (!session) {
      return { status: 404, body: { error: "No active voice session found" } };
    }

    session.status = "processing";
    session.endTime = new Date().toISOString();

    // In a real implementation, this would finalize transcription
    // For now, mark as complete
    session.status = "idle";

    // Get final transcript
    const finalTranscript = session.transcripts
      .filter(t => t.isFinal)
      .map(t => t.text)
      .join(" ");

    return {
      status: 200,
      body: {
        success: true,
        sessionId: session.id,
        status: session.status,
        startTime: session.startTime,
        endTime: session.endTime,
        duration: session.startTime && session.endTime
          ? new Date(session.endTime).getTime() - new Date(session.startTime).getTime()
          : 0,
        transcript: finalTranscript,
        interimCount: session.transcripts.filter(t => !t.isFinal).length,
        finalCount: session.transcripts.filter(t => t.isFinal).length,
      }
    };
  }

  // POST /api/voice/transcript - Submit transcript chunk (from client SpeechRecognition)
  if (url === "/api/voice/transcript" && method === "POST") {
    if (!token) {
      return { status: 401, body: { error: "Authentication required" } };
    }

    const session = voiceSessions.get(token);
    if (!session) {
      return { status: 404, body: { error: "No active voice session found" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const text = typeof payload.text === "string" ? payload.text : "";
    const isFinal = payload.isFinal === true;
    const confidence = typeof payload.confidence === "number" ? payload.confidence : undefined;

    const transcript = {
      text,
      isFinal,
      timestamp: new Date().toISOString(),
      confidence,
    };

    session.transcripts.push(transcript);

    // Notify SSE listeners
    const sseCallback = sseConnections.get(token);
    if (sseCallback) {
      sseCallback({
        type: "transcript",
        data: transcript,
        sessionId: session.id,
      });
    }

    return {
      status: 200,
      body: {
        success: true,
        sessionId: session.id,
        transcript,
        totalTranscripts: session.transcripts.length,
      }
    };
  }

  // GET /api/voice/stream - Stream transcription (SSE)
  if (url === "/api/voice/stream" && method === "GET") {
    if (!token) {
      return { status: 401, body: { error: "Authentication required" } };
    }

    const hasAuth = await hasOAuthAuth(authManager, token);
    if (!hasAuth) {
      return { status: 403, body: { error: "Voice mode requires OAuth authentication" } };
    }

    if (!isVoiceEnabled()) {
      return { status: 503, body: { error: "Voice mode temporarily disabled" } };
    }

    // Return stream configuration - actual SSE handled by caller
    return {
      status: 200,
      body: {
        streamReady: true,
        endpoint: "/api/voice/stream",
        format: "sse",
        events: ["transcript", "vad", "status", "error"],
      },
      headers: {
        "X-Accel-Buffering": "no",
      }
    };
  }

  // POST /api/voice/vad - Voice Activity Detection update
  if (url === "/api/voice/vad" && method === "POST") {
    if (!token) {
      return { status: 401, body: { error: "Authentication required" } };
    }

    const session = voiceSessions.get(token);
    if (!session) {
      return { status: 404, body: { error: "No active voice session found" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const isSpeaking = payload.isSpeaking === true;
    const level = typeof payload.level === "number" ? payload.level : 0;

    // Notify SSE listeners
    const sseCallback = sseConnections.get(token);
    if (sseCallback) {
      sseCallback({
        type: "vad",
        data: {
          isSpeaking,
          level,
          timestamp: new Date().toISOString(),
        },
        sessionId: session.id,
      });
    }

    return {
      status: 200,
      body: {
        success: true,
        isSpeaking,
        level,
      }
    };
  }

  // DELETE /api/voice/session - Clear voice session
  if (url === "/api/voice/session" && method === "DELETE") {
    if (!token) {
      return { status: 401, body: { error: "Authentication required" } };
    }

    const session = voiceSessions.get(token);
    if (session) {
      voiceSessions.delete(token);
      sseConnections.delete(token);
    }

    return {
      status: 200,
      body: {
        success: true,
        cleared: !!session,
        message: session ? "Voice session cleared" : "No active session to clear"
      }
    };
  }

  return null; // Not a voice route
}

/**
 * Handle SSE streaming for voice transcription
 * This is called separately to maintain the connection
 */
export async function handleVoiceStream(
  req: IncomingMessage,
  res: import("node:http").ServerResponse,
  authManager: AuthManager
): Promise<boolean> {
  const url = req.url ?? "";
  if (url !== "/api/voice/stream" || req.method !== "GET") {
    return false;
  }

  const token = getAuthToken(req);
  if (!token) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Authentication required" }));
    return true;
  }

  const hasAuth = await hasOAuthAuth(authManager, token);
  if (!hasAuth) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Voice mode requires OAuth authentication" }));
    return true;
  }

  if (!isVoiceEnabled()) {
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Voice mode temporarily disabled" }));
    return true;
  }

  // Set up SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
  });

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: "connected", timestamp: new Date().toISOString() })}\n\n`);

  // Register callback for this connection
  const sendEvent = (data: unknown) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };
  sseConnections.set(token, sendEvent);

  // Handle client disconnect
  req.on("close", () => {
    sseConnections.delete(token);
  });

  // Send heartbeat every 30 seconds
  const heartbeat = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 30000);

  req.on("close", () => {
    clearInterval(heartbeat);
  });

  return true;
}

function parseRequestBody(body: string | undefined): unknown {
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    return {};
  }
}

// Cleanup function for voice sessions (called periodically)
export function cleanupVoiceSessions(): void {
  const now = Date.now();
  const maxAge = 30 * 60 * 1000; // 30 minutes

  const entries = Array.from(voiceSessions.entries());
  for (const [token, session] of entries) {
    const sessionTime = session.startTime ? new Date(session.startTime).getTime() : 0;
    if (now - sessionTime > maxAge) {
      voiceSessions.delete(token);
      sseConnections.delete(token);
    }
  }
}

// Start cleanup interval
setInterval(cleanupVoiceSessions, 5 * 60 * 1000); // Clean up every 5 minutes
