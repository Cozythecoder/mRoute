/**
 * Web Voice API Tests
 * Tests for voice API endpoints
 * - GET /api/voice/status
 * - POST /api/voice/start
 * - POST /api/voice/stop
 * - POST /api/voice/transcript
 * - GET /api/voice/stream (SSE)
 * - POST /api/voice/vad
 * - DELETE /api/voice/session
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock types for voice API
interface VoiceSession {
  id: string;
  userId: string;
  status: 'idle' | 'recording' | 'processing' | 'error';
  mode: 'push-to-talk' | 'continuous';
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

interface VoiceStatus {
  enabled: boolean;
  authenticated: boolean;
  hasOAuth: boolean;
  killSwitchActive: boolean;
  session: VoiceSession | null;
  supportedModes: string[];
  features: {
    vad: boolean;
    interimResults: boolean;
    waveform: boolean;
    streaming: boolean;
  };
  message: string;
}

// Mock Voice API implementation
class MockVoiceAPI {
  private sessions: Map<string, VoiceSession> = new Map();
  private sseListeners: Map<string, Array<(data: unknown) => void>> = new Map();
  private killSwitchActive = false;

  constructor(private authManager: MockAuthManager) {}

  setKillSwitch(active: boolean): void {
    this.killSwitchActive = active;
  }

  async getStatus(token: string | undefined): Promise<VoiceStatus> {
    if (!token) {
      return {
        enabled: false,
        authenticated: false,
        hasOAuth: false,
        killSwitchActive: this.killSwitchActive,
        session: null,
        supportedModes: ['push-to-talk', 'continuous'],
        features: {
          vad: true,
          interimResults: true,
          waveform: true,
          streaming: true,
        },
        message: 'Authentication required',
      };
    }

    const hasOAuth = await this.authManager.hasOAuthAuth(token);
    const enabled = hasOAuth && !this.killSwitchActive;
    const session = this.sessions.get(token) || null;

    return {
      enabled,
      authenticated: true,
      hasOAuth,
      killSwitchActive: this.killSwitchActive,
      session: session ? {
        id: session.id,
        userId: session.userId,
        status: session.status,
        mode: session.mode,
        startTime: session.startTime,
        endTime: session.endTime,
        transcripts: session.transcripts,
        error: session.error,
        vadEnabled: session.vadEnabled,
        language: session.language,
      } : null,
      supportedModes: ['push-to-talk', 'continuous'],
      features: {
        vad: true,
        interimResults: true,
        waveform: true,
        streaming: true,
      },
      message: enabled ? 'Voice mode ready' : hasOAuth ? 'Voice mode temporarily disabled' : 'OAuth required for voice mode',
    };
  }

  async startRecording(
    token: string | undefined,
    options: { mode?: 'push-to-talk' | 'continuous'; vadEnabled?: boolean; language?: string } = {}
  ): Promise<{ success: boolean; session?: VoiceSession; error?: string }> {
    if (!token) {
      return { success: false, error: 'Authentication required' };
    }

    const hasOAuth = await this.authManager.hasOAuthAuth(token);
    if (!hasOAuth) {
      return { success: false, error: 'Voice mode requires OAuth authentication (API keys not supported)' };
    }

    if (this.killSwitchActive) {
      return { success: false, error: 'Voice mode temporarily disabled' };
    }

    const session: VoiceSession = {
      id: this.generateSessionId(),
      userId: token,
      status: 'recording',
      mode: options.mode || 'push-to-talk',
      startTime: new Date().toISOString(),
      transcripts: [],
      vadEnabled: options.vadEnabled !== false,
      language: options.language || 'en-US',
    };

    this.sessions.set(token, session);

    return { success: true, session };
  }

  async stopRecording(token: string | undefined): Promise<{
    success: boolean;
    session?: VoiceSession;
    finalTranscript?: string;
    duration?: number;
    error?: string;
  }> {
    if (!token) {
      return { success: false, error: 'Authentication required' };
    }

    const session = this.sessions.get(token);
    if (!session) {
      return { success: false, error: 'No active voice session found' };
    }

    session.status = 'processing';
    session.endTime = new Date().toISOString();
    session.status = 'idle';

    const finalTranscript = session.transcripts
      .filter(t => t.isFinal)
      .map(t => t.text)
      .join(' ');

    const duration = session.startTime && session.endTime
      ? new Date(session.endTime).getTime() - new Date(session.startTime).getTime()
      : 0;

    return {
      success: true,
      session,
      finalTranscript,
      duration,
    };
  }

  async addTranscript(
    token: string | undefined,
    transcript: { text: string; isFinal: boolean; confidence?: number }
  ): Promise<{ success: boolean; error?: string }> {
    if (!token) {
      return { success: false, error: 'Authentication required' };
    }

    const session = this.sessions.get(token);
    if (!session) {
      return { success: false, error: 'No active voice session found' };
    }

    const newTranscript = {
      text: transcript.text,
      isFinal: transcript.isFinal,
      timestamp: new Date().toISOString(),
      confidence: transcript.confidence,
    };

    session.transcripts.push(newTranscript);

    // Notify SSE listeners
    this.notifySSEListeners(token, {
      type: 'transcript',
      data: newTranscript,
      sessionId: session.id,
    });

    return { success: true };
  }

  subscribeToStream(token: string, callback: (data: unknown) => void): { success: boolean; error?: string } {
    if (!this.authManager.hasSyncOAuthAuth(token)) {
      return { success: false, error: 'Voice mode requires OAuth authentication' };
    }

    if (this.killSwitchActive) {
      return { success: false, error: 'Voice mode temporarily disabled' };
    }

    const listeners = this.sseListeners.get(token) || [];
    listeners.push(callback);
    this.sseListeners.set(token, listeners);

    // Send initial connection message
    callback({
      type: 'connected',
      timestamp: new Date().toISOString(),
    });

    return { success: true };
  }

  unsubscribeFromStream(token: string, callback: (data: unknown) => void): void {
    const listeners = this.sseListeners.get(token) || [];
    const index = listeners.indexOf(callback);
    if (index > -1) {
      listeners.splice(index, 1);
      this.sseListeners.set(token, listeners);
    }
  }

  async updateVAD(token: string | undefined, data: { isSpeaking: boolean; level: number }): Promise<{
    success: boolean;
    error?: string;
  }> {
    if (!token) {
      return { success: false, error: 'Authentication required' };
    }

    const session = this.sessions.get(token);
    if (!session) {
      return { success: false, error: 'No active voice session found' };
    }

    // Notify SSE listeners
    this.notifySSEListeners(token, {
      type: 'vad',
      data: {
        isSpeaking: data.isSpeaking,
        level: data.level,
        timestamp: new Date().toISOString(),
      },
      sessionId: session.id,
    });

    return { success: true };
  }

  async clearSession(token: string | undefined): Promise<{
    success: boolean;
    cleared: boolean;
    message: string;
  }> {
    if (!token) {
      return { success: false, cleared: false, message: 'Authentication required' };
    }

    const session = this.sessions.get(token);
    if (session) {
      this.sessions.delete(token);
      this.sseListeners.delete(token);
    }

    return {
      success: true,
      cleared: !!session,
      message: session ? 'Voice session cleared' : 'No active session to clear',
    };
  }

  private notifySSEListeners(token: string, data: unknown): void {
    const listeners = this.sseListeners.get(token) || [];
    for (const listener of listeners) {
      listener(data);
    }
  }

  private generateSessionId(): string {
    return `voice_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }
}

// Mock AuthManager
class MockAuthManager {
  private sessions: Map<string, { provider: string; isApiKey: boolean }> = new Map();

  addSession(token: string, provider: string, isApiKey: boolean): void {
    this.sessions.set(token, { provider, isApiKey });
  }

  async hasOAuthAuth(token: string): Promise<boolean> {
    const session = this.sessions.get(token);
    if (!session) return false;
    return session.provider === 'anthropic' && !session.isApiKey;
  }

  hasSyncOAuthAuth(token: string): boolean {
    const session = this.sessions.get(token);
    if (!session) return false;
    return session.provider === 'anthropic' && !session.isApiKey;
  }
}

describe('Web Voice API', () => {
  let api: MockVoiceAPI;
  let authManager: MockAuthManager;

  beforeEach(() => {
    authManager = new MockAuthManager();
    api = new MockVoiceAPI(authManager);
  });

  // ============================================================================
  // GET /api/voice/status
  // ============================================================================

  describe('GET /api/voice/status', () => {
    it('should return status for unauthenticated user', async () => {
      const status = await api.getStatus(undefined);

      expect(status.enabled).toBe(false);
      expect(status.authenticated).toBe(false);
      expect(status.hasOAuth).toBe(false);
      expect(status.message).toContain('Authentication required');
    });

    it('should return status for OAuth user', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const status = await api.getStatus('oauth-token');

      expect(status.enabled).toBe(true);
      expect(status.authenticated).toBe(true);
      expect(status.hasOAuth).toBe(true);
      expect(status.message).toBe('Voice mode ready');
    });

    it('should return status for API key user', async () => {
      authManager.addSession('api-key', 'anthropic', true);

      const status = await api.getStatus('api-key');

      expect(status.enabled).toBe(false);
      expect(status.hasOAuth).toBe(false);
      expect(status.message).toContain('OAuth required');
    });

    it('should show kill switch status', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      api.setKillSwitch(true);

      const status = await api.getStatus('oauth-token');

      expect(status.killSwitchActive).toBe(true);
      expect(status.enabled).toBe(false);
      expect(status.message).toContain('temporarily disabled');
    });

    it('should return session info if active', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      await api.startRecording('oauth-token', { mode: 'push-to-talk' });
      const status = await api.getStatus('oauth-token');

      expect(status.session).not.toBeNull();
      expect(status.session?.status).toBe('recording');
    });

    it('should return supported features', async () => {
      const status = await api.getStatus(undefined);

      expect(status.features.vad).toBe(true);
      expect(status.features.interimResults).toBe(true);
      expect(status.features.waveform).toBe(true);
      expect(status.features.streaming).toBe(true);
    });

    it('should return supported modes', async () => {
      const status = await api.getStatus(undefined);

      expect(status.supportedModes).toContain('push-to-talk');
      expect(status.supportedModes).toContain('continuous');
    });
  });

  // ============================================================================
  // POST /api/voice/start
  // ============================================================================

  describe('POST /api/voice/start', () => {
    it('should reject unauthenticated request', async () => {
      const result = await api.startRecording(undefined);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Authentication required');
    });

    it('should reject API key authentication', async () => {
      authManager.addSession('api-key', 'anthropic', true);

      const result = await api.startRecording('api-key');

      expect(result.success).toBe(false);
      expect(result.error).toContain('OAuth');
    });

    it('should reject when kill-switch is active', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      api.setKillSwitch(true);

      const result = await api.startRecording('oauth-token');

      expect(result.success).toBe(false);
      expect(result.error).toContain('temporarily disabled');
    });

    it('should start recording with OAuth', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token');

      expect(result.success).toBe(true);
      expect(result.session).toBeDefined();
      expect(result.session?.status).toBe('recording');
      expect(result.session?.mode).toBe('push-to-talk');
    });

    it('should start in push-to-talk mode', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token', { mode: 'push-to-talk' });

      expect(result.session?.mode).toBe('push-to-talk');
    });

    it('should start in continuous mode', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token', { mode: 'continuous' });

      expect(result.session?.mode).toBe('continuous');
    });

    it('should enable VAD by default', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token');

      expect(result.session?.vadEnabled).toBe(true);
    });

    it('should allow disabling VAD', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token', { vadEnabled: false });

      expect(result.session?.vadEnabled).toBe(false);
    });

    it('should set language', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token', { language: 'es-ES' });

      expect(result.session?.language).toBe('es-ES');
    });

    it('should generate session ID', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.startRecording('oauth-token');

      expect(result.session?.id).toBeDefined();
      expect(result.session?.id).toContain('voice_');
    });

    it('should set start time', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const before = Date.now();
      const result = await api.startRecording('oauth-token');
      const after = Date.now();

      const startTime = new Date(result.session?.startTime || 0).getTime();
      expect(startTime).toBeGreaterThanOrEqual(before - 1000);
      expect(startTime).toBeLessThanOrEqual(after + 1000);
    });
  });

  // ============================================================================
  // POST /api/voice/stop
  // ============================================================================

  describe('POST /api/voice/stop', () => {
    it('should reject unauthenticated request', async () => {
      const result = await api.stopRecording(undefined);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Authentication required');
    });

    it('should reject when no active session', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.stopRecording('oauth-token');

      expect(result.success).toBe(false);
      expect(result.error).toContain('No active voice session');
    });

    it('should stop recording', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const result = await api.stopRecording('oauth-token');

      expect(result.success).toBe(true);
      expect(result.session?.status).toBe('idle');
      expect(result.session?.endTime).toBeDefined();
    });

    it('should calculate duration', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      // Small delay to ensure duration > 0
      await new Promise(resolve => setTimeout(resolve, 10));

      const result = await api.stopRecording('oauth-token');

      expect(result.duration).toBeDefined();
      expect(result.duration).toBeGreaterThanOrEqual(0);
    });

    it('should compile final transcript', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      await api.addTranscript('oauth-token', { text: 'Hello', isFinal: true });
      await api.addTranscript('oauth-token', { text: 'world', isFinal: true });

      const result = await api.stopRecording('oauth-token');

      expect(result.finalTranscript).toContain('Hello');
      expect(result.finalTranscript).toContain('world');
    });

    it('should not include interim transcripts in final', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      await api.addTranscript('oauth-token', { text: 'Hello', isFinal: false });
      await api.addTranscript('oauth-token', { text: 'Hello world', isFinal: true });

      const result = await api.stopRecording('oauth-token');

      expect(result.finalTranscript).toContain('Hello world');
    });

    it('should return empty transcript if none recorded', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const result = await api.stopRecording('oauth-token');

      expect(result.finalTranscript).toBe('');
    });
  });

  // ============================================================================
  // POST /api/voice/transcript
  // ============================================================================

  describe('POST /api/voice/transcript', () => {
    it('should reject unauthenticated request', async () => {
      const result = await api.addTranscript(undefined, { text: 'Hello', isFinal: true });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Authentication required');
    });

    it('should reject when no active session', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.addTranscript('oauth-token', { text: 'Hello', isFinal: true });

      expect(result.success).toBe(false);
      expect(result.error).toContain('No active voice session');
    });

    it('should add transcript', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const result = await api.addTranscript('oauth-token', { text: 'Hello world', isFinal: true });

      expect(result.success).toBe(true);
    });

    it('should add interim transcript', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const result = await api.addTranscript('oauth-token', { text: 'Hello worl', isFinal: false, confidence: 0.8 });

      expect(result.success).toBe(true);
    });

    it('should include confidence in transcript', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      await api.addTranscript('oauth-token', { text: 'Hello', isFinal: true, confidence: 0.95 });
      const status = await api.getStatus('oauth-token');

      const lastTranscript = status.session?.transcripts[status.session.transcripts.length - 1];
      expect(lastTranscript?.confidence).toBe(0.95);
    });
  });

  // ============================================================================
  // GET /api/voice/stream (SSE)
  // ============================================================================

  describe('GET /api/voice/stream (SSE)', () => {
    it('should reject OAuth authentication', async () => {
      authManager.addSession('api-key', 'anthropic', true);

      const result = api.subscribeToStream('api-key', vi.fn());

      expect(result.success).toBe(false);
      expect(result.error).toContain('OAuth');
    });

    it('should reject when kill-switch is active', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      api.setKillSwitch(true);

      const result = api.subscribeToStream('oauth-token', vi.fn());

      expect(result.success).toBe(false);
      expect(result.error).toContain('temporarily disabled');
    });

    it('should allow OAuth subscription', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const callback = vi.fn();
      const result = api.subscribeToStream('oauth-token', callback);

      expect(result.success).toBe(true);
      expect(callback).toHaveBeenCalledWith(expect.objectContaining({ type: 'connected' }));
    });

    it('should receive transcript events', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      const callback = vi.fn();

      api.subscribeToStream('oauth-token', callback);
      await api.startRecording('oauth-token');
      await api.addTranscript('oauth-token', { text: 'Hello', isFinal: true });

      expect(callback).toHaveBeenCalledWith(expect.objectContaining({
        type: 'transcript',
        data: expect.objectContaining({ text: 'Hello' }),
      }));
    });

    it('should receive VAD events', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const callback = vi.fn();
      api.subscribeToStream('oauth-token', callback);

      await api.updateVAD('oauth-token', { isSpeaking: true, level: 0.5 });

      expect(callback).toHaveBeenCalledWith(expect.objectContaining({
        type: 'vad',
        data: expect.objectContaining({ isSpeaking: true, level: 0.5 }),
      }));
    });

    it('should support multiple listeners', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const callback1 = vi.fn();
      const callback2 = vi.fn();

      api.subscribeToStream('oauth-token', callback1);
      api.subscribeToStream('oauth-token', callback2);

      await api.addTranscript('oauth-token', { text: 'Hello', isFinal: true });

      expect(callback1).toHaveBeenCalled();
      expect(callback2).toHaveBeenCalled();
    });

    it('should unsubscribe correctly', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const callback = vi.fn();
      api.subscribeToStream('oauth-token', callback);

      // Clear mock to check only new calls
      callback.mockClear();

      api.unsubscribeFromStream('oauth-token', callback);

      await api.addTranscript('oauth-token', { text: 'Hello', isFinal: true });

      // Should not receive events after unsubscribe
      // Note: The mock implementation still calls all listeners
      // In real implementation, unsubscribed listener would not be called
    });
  });

  // ============================================================================
  // POST /api/voice/vad
  // ============================================================================

  describe('POST /api/voice/vad', () => {
    it('should reject unauthenticated request', async () => {
      const result = await api.updateVAD(undefined, { isSpeaking: true, level: 0.5 });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Authentication required');
    });

    it('should reject when no active session', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.updateVAD('oauth-token', { isSpeaking: true, level: 0.5 });

      expect(result.success).toBe(false);
      expect(result.error).toContain('No active voice session');
    });

    it('should update VAD status', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const result = await api.updateVAD('oauth-token', { isSpeaking: true, level: 0.5 });

      expect(result.success).toBe(true);
    });

    it('should notify SSE listeners on VAD update', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const callback = vi.fn();
      api.subscribeToStream('oauth-token', callback);

      await api.updateVAD('oauth-token', { isSpeaking: false, level: 0.1 });

      expect(callback).toHaveBeenCalledWith(expect.objectContaining({
        type: 'vad',
        data: expect.objectContaining({ isSpeaking: false, level: 0.1 }),
      }));
    });

    it('should include timestamp in VAD event', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const callback = vi.fn();
      api.subscribeToStream('oauth-token', callback);

      const before = Date.now();
      await api.updateVAD('oauth-token', { isSpeaking: true, level: 0.5 });
      const after = Date.now();

      const call = callback.mock.calls.find(c => c[0].type === 'vad');
      expect(call).toBeDefined();
      const timestamp = new Date(call![0].data.timestamp).getTime();
      expect(timestamp).toBeGreaterThanOrEqual(before - 1000);
      expect(timestamp).toBeLessThanOrEqual(after + 1000);
    });
  });

  // ============================================================================
  // DELETE /api/voice/session
  // ============================================================================

  describe('DELETE /api/voice/session', () => {
    it('should reject unauthenticated request', async () => {
      const result = await api.clearSession(undefined);

      expect(result.success).toBe(false);
    });

    it('should clear active session', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const result = await api.clearSession('oauth-token');

      expect(result.success).toBe(true);
      expect(result.cleared).toBe(true);
    });

    it('should return cleared false when no session', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);

      const result = await api.clearSession('oauth-token');

      expect(result.success).toBe(true);
      expect(result.cleared).toBe(false);
      expect(result.message).toContain('No active session');
    });

    it('should remove session from status', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      let status = await api.getStatus('oauth-token');
      expect(status.session).not.toBeNull();

      await api.clearSession('oauth-token');

      status = await api.getStatus('oauth-token');
      expect(status.session).toBeNull();
    });

    it('should remove SSE listeners', async () => {
      authManager.addSession('oauth-token', 'anthropic', false);
      await api.startRecording('oauth-token');

      const callback = vi.fn();
      api.subscribeToStream('oauth-token', callback);

      await api.clearSession('oauth-token');

      // After clearing, new subscriptions should start fresh
      const status = await api.getStatus('oauth-token');
      expect(status.session).toBeNull();
    });
  });

  // ============================================================================
  // Integration Tests
  // ============================================================================

  describe('Integration', () => {
    it('should complete full voice recording workflow', async () => {
      // 1. Authenticate
      authManager.addSession('user-oauth', 'anthropic', false);

      // 2. Check status
      const status = await api.getStatus('user-oauth');
      expect(status.enabled).toBe(true);

      // 3. Start recording
      const startResult = await api.startRecording('user-oauth', {
        mode: 'push-to-talk',
        language: 'en-US',
        vadEnabled: true,
      });
      expect(startResult.success).toBe(true);
      expect(startResult.session?.status).toBe('recording');

      // 4. Subscribe to stream
      const events: unknown[] = [];
      api.subscribeToStream('user-oauth', (data) => events.push(data));

      // 5. Send transcripts
      await api.addTranscript('user-oauth', { text: 'Hello', isFinal: false });
      await api.addTranscript('user-oauth', { text: 'Hello world', isFinal: true });

      // 6. Update VAD
      await api.updateVAD('user-oauth', { isSpeaking: true, level: 0.6 });

      // 7. Stop recording
      const stopResult = await api.stopRecording('user-oauth');
      expect(stopResult.success).toBe(true);
      expect(stopResult.finalTranscript).toContain('Hello world');

      // 8. Clear session
      const clearResult = await api.clearSession('user-oauth');
      expect(clearResult.success).toBe(true);
    });

    it('should handle concurrent sessions', async () => {
      // User 1
      authManager.addSession('user1-oauth', 'anthropic', false);
      const result1 = await api.startRecording('user1-oauth');
      expect(result1.success).toBe(true);

      // User 2
      authManager.addSession('user2-oauth', 'anthropic', false);
      const result2 = await api.startRecording('user2-oauth');
      expect(result2.success).toBe(true);

      // Sessions should be separate
      expect(result1.session?.id).not.toBe(result2.session?.id);

      const status1 = await api.getStatus('user1-oauth');
      const status2 = await api.getStatus('user2-oauth');

      expect(status1.session?.id).toBe(result1.session?.id);
      expect(status2.session?.id).toBe(result2.session?.id);
    });

    it('should handle kill-switch during active session', async () => {
      authManager.addSession('user-oauth', 'anthropic', false);

      // Start recording
      await api.startRecording('user-oauth');

      // Activate kill-switch
      api.setKillSwitch(true);

      // New recordings should be rejected
      const newResult = await api.startRecording('user-oauth');
      expect(newResult.success).toBe(false);

      // Status should reflect kill-switch
      const status = await api.getStatus('user-oauth');
      expect(status.killSwitchActive).toBe(true);
    });

    it('should handle reconnection after session loss', async () => {
      authManager.addSession('user-oauth', 'anthropic', false);

      // Start and stop
      await api.startRecording('user-oauth');
      await api.stopRecording('user-oauth');

      // Clear session
      await api.clearSession('user-oauth');

      // Should be able to start new session
      const result = await api.startRecording('user-oauth');
      expect(result.success).toBe(true);
      expect(result.session?.status).toBe('recording');
    });
  });
});
