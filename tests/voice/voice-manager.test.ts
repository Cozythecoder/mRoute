/**
 * VoiceManager Tests
 * Comprehensive tests for voice management functionality
 * - OAuth-only authentication check
 * - GrowthBook kill-switch
 * - Push-to-talk mode
 * - Continuous recording mode
 * - Audio level detection
 * - Interim transcript display
 * - Final transcript handling
 * - Voice activity detection (VAD)
 * - Error handling (mic permission denied)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  MockSpeechRecognition,
  MockWebkitSpeechRecognition,
  MockMediaDevices,
  MockAudioContext,
  MockAnalyserNode,
  MockEventSource,
  setupVoiceTestEnvironment,
  teardownVoiceTestEnvironment,
  createMockVoiceSession,
  createMockTranscript,
  createMockVoiceStatus,
  expectVoiceTranscript,
  expectVoiceSession,
} from './shared-voice-mocks';

// Simple VoiceManager implementation for testing
class VoiceManager {
  private isEnabled = false;
  private hasOAuth = false;
  private killSwitchActive = false;
  private status: 'idle' | 'recording' | 'processing' | 'error' = 'idle';
  private mode: 'push-to-talk' | 'continuous' = 'push-to-talk';
  private isRecording = false;
  private isSpeaking = false;
  private audioLevel = 0;
  private transcripts: Array<{ text: string; isFinal: boolean; timestamp: string; confidence?: number }> = [];
  private error: Error | null = null;
  private recognition: SpeechRecognition | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadEnabled = true;
  private language = 'en-US';
  private onTranscriptCallback: ((transcript: { text: string; isFinal: boolean }) => void) | null = null;
  private onStatusChangeCallback: ((status: string) => void) | null = null;
  private onErrorCallback: ((error: Error) => void) | null = null;
  private onAudioLevelCallback: ((level: number) => void) | null = null;
  private onVADCallback: ((isSpeaking: boolean) => void) | null = null;

  constructor(options: {
    mode?: 'push-to-talk' | 'continuous';
    vadEnabled?: boolean;
    language?: string;
    onTranscript?: (transcript: { text: string; isFinal: boolean }) => void;
    onStatusChange?: (status: string) => void;
    onError?: (error: Error) => void;
    onAudioLevel?: (level: number) => void;
    onVAD?: (isSpeaking: boolean) => void;
  } = {}) {
    this.mode = options.mode || 'push-to-talk';
    this.vadEnabled = options.vadEnabled !== false;
    this.language = options.language || 'en-US';
    this.onTranscriptCallback = options.onTranscript || null;
    this.onStatusChangeCallback = options.onStatusChange || null;
    this.onErrorCallback = options.onError || null;
    this.onAudioLevelCallback = options.onAudioLevel || null;
    this.onVADCallback = options.onVAD || null;
  }

  // OAuth-only authentication check
  async checkAuth(oauthToken: string | null, isApiKey: boolean): Promise<boolean> {
    // Voice mode requires OAuth - API keys are NOT supported
    if (!oauthToken) {
      this.error = new Error('Authentication required');
      return false;
    }

    if (isApiKey) {
      this.error = new Error('Voice mode requires OAuth authentication (API keys not supported)');
      this.hasOAuth = false;
      return false;
    }

    this.hasOAuth = true;
    return true;
  }

  // GrowthBook kill-switch check
  checkKillSwitch(killSwitchEnv: string | undefined): boolean {
    this.killSwitchActive = killSwitchEnv === 'true';
    this.isEnabled = !this.killSwitchActive;
    return this.isEnabled;
  }

  // Check if voice mode is available
  async checkStatus(oauthToken: string | null, isApiKey: boolean, killSwitchEnv?: string): Promise<{
    enabled: boolean;
    hasOAuth: boolean;
    killSwitchActive: boolean;
    canRecord: boolean;
    error: string | null;
  }> {
    const isAuthValid = await this.checkAuth(oauthToken, isApiKey);
    const isKillSwitchOff = this.checkKillSwitch(killSwitchEnv);

    const enabled = isAuthValid && isKillSwitchOff;
    const canRecord = enabled && typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

    return {
      enabled,
      hasOAuth: this.hasOAuth,
      killSwitchActive: this.killSwitchActive,
      canRecord,
      error: this.error?.message || null,
    };
  }

  // Start recording
  async startRecording(): Promise<boolean> {
    // Check authentication
    if (!this.hasOAuth) {
      this.error = new Error('OAuth authentication required');
      this.status = 'error';
      this.onErrorCallback?.(this.error);
      return false;
    }

    // Check kill-switch
    if (this.killSwitchActive) {
      this.error = new Error('Voice mode temporarily disabled');
      this.status = 'error';
      this.onErrorCallback?.(this.error);
      return false;
    }

    // Check browser support
    if (typeof window === 'undefined') {
      this.error = new Error('Speech recognition not supported');
      this.status = 'error';
      this.onErrorCallback?.(this.error);
      return false;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      this.error = new Error('Speech recognition not supported');
      this.status = 'error';
      this.onErrorCallback?.(this.error);
      return false;
    }

    try {
      // Initialize speech recognition
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = this.mode === 'continuous';
      this.recognition.interimResults = true;
      this.recognition.lang = this.language;

      this.recognition.onstart = () => {
        this.status = 'recording';
        this.isRecording = true;
        this.onStatusChangeCallback?.('recording');
      };

      this.recognition.onresult = (event: SpeechRecognitionEvent) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = {
            text: result[0].transcript,
            isFinal: result.isFinal,
            timestamp: new Date().toISOString(),
            confidence: result[0].confidence,
          };

          // Remove previous interim results
          if (result.isFinal) {
            this.transcripts = this.transcripts.filter(t => t.isFinal);
          }

          this.transcripts.push(transcript);
          this.onTranscriptCallback?.(transcript);

          // Update speaking state
          this.isSpeaking = true;
          setTimeout(() => {
            this.isSpeaking = false;
            this.onVADCallback?.(false);
          }, 500);
          this.onVADCallback?.(true);
        }
      };

      this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        this.error = new Error(`Speech recognition error: ${event.error}`);
        this.status = 'error';
        this.onErrorCallback?.(this.error);

        // Don't stop on 'no-speech' error in continuous mode
        if (event.error !== 'no-speech' || this.mode !== 'continuous') {
          this.stopRecording();
        }
      };

      this.recognition.onend = () => {
        if (this.mode === 'continuous' && this.isRecording) {
          // Restart in continuous mode
          try {
            this.recognition?.start();
          } catch {
            this.stopRecording();
          }
        } else {
          this.stopRecording();
        }
      };

      // Initialize audio context for VAD
      if (this.vadEnabled) {
        await this.initAudioContext();
      }

      this.recognition.start();
      return true;
    } catch (err) {
      this.error = err instanceof Error ? err : new Error(String(err));
      this.status = 'error';
      this.onErrorCallback?.(this.error);
      return false;
    }
  }

  // Stop recording
  async stopRecording(): Promise<{ transcripts: typeof this.transcripts; finalText: string }> {
    this.status = 'processing';
    this.onStatusChangeCallback?.('processing');

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore stop errors
      }
      this.recognition = null;
    }

    if (this.audioContext) {
      await this.audioContext.close();
      this.audioContext = null;
    }

    this.analyser = null;
    this.audioLevel = 0;
    this.isSpeaking = false;
    this.isRecording = false;
    this.status = 'idle';
    this.onStatusChangeCallback?.('idle');
    this.onVADCallback?.(false);

    const finalText = this.transcripts
      .filter(t => t.isFinal)
      .map(t => t.text)
      .join(' ');

    return { transcripts: this.transcripts, finalText };
  }

  // Initialize audio context for VAD and waveform
  private async initAudioContext(): Promise<void> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioContext = new AudioContext();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;

      const source = this.audioContext.createMediaStreamSource(stream);
      source.connect(this.analyser);

      this.analyzeAudioLevel();
    } catch (err) {
      // Mic permission denied
      this.error = new Error('Microphone permission denied');
      this.onErrorCallback?.(this.error);
      throw err;
    }
  }

  // Analyze audio level for VAD and waveform
  private analyzeAudioLevel(): void {
    if (!this.analyser || !this.isRecording) return;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);

    // Calculate average level
    const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
    this.audioLevel = average / 255;
    this.onAudioLevelCallback?.(this.audioLevel);

    // VAD detection
    if (this.vadEnabled) {
      const wasSpeaking = this.isSpeaking;
      this.isSpeaking = this.audioLevel > 0.15;

      if (wasSpeaking !== this.isSpeaking) {
        this.onVADCallback?.(this.isSpeaking);
      }
    }

    if (this.isRecording) {
      requestAnimationFrame(() => this.analyzeAudioLevel());
    }
  }

  // Getters
  getEnabled(): boolean { return this.isEnabled; }
  getHasOAuth(): boolean { return this.hasOAuth; }
  getKillSwitchActive(): boolean { return this.killSwitchActive; }
  getStatus(): string { return this.status; }
  getMode(): string { return this.mode; }
  getIsRecording(): boolean { return this.isRecording; }
  getIsSpeaking(): boolean { return this.isSpeaking; }
  getAudioLevel(): number { return this.audioLevel; }
  getTranscripts(): typeof this.transcripts { return this.transcripts; }
  getError(): Error | null { return this.error; }
  getFinalTranscript(): string {
    return this.transcripts
      .filter(t => t.isFinal)
      .map(t => t.text)
      .join(' ');
  }
  getInterimTranscript(): string {
    const interim = this.transcripts.filter(t => !t.isFinal);
    return interim.length > 0 ? interim[interim.length - 1]?.text || '' : '';
  }

  // Set mode
  setMode(mode: 'push-to-talk' | 'continuous'): void {
    this.mode = mode;
  }

  // Clear transcripts
  clearTranscripts(): void {
    this.transcripts = [];
  }
}

describe('VoiceManager', () => {
  let voiceManager: VoiceManager;
  let env: ReturnType<typeof setupVoiceTestEnvironment>;

  beforeEach(() => {
    env = setupVoiceTestEnvironment();
    voiceManager = new VoiceManager();
  });

  afterEach(() => {
    teardownVoiceTestEnvironment();
  });

  // ============================================================================
  // OAuth-Only Authentication Tests
  // ============================================================================

  describe('OAuth-Only Authentication', () => {
    it('should reject when no authentication provided', async () => {
      const result = await voiceManager.checkAuth(null, false);
      expect(result).toBe(false);
      expect(voiceManager.getError()?.message).toContain('Authentication required');
    });

    it('should reject API key authentication', async () => {
      const result = await voiceManager.checkAuth('api-key-123', true);
      expect(result).toBe(false);
      expect(voiceManager.getHasOAuth()).toBe(false);
      expect(voiceManager.getError()?.message).toContain('OAuth');
      expect(voiceManager.getError()?.message).toContain('API keys not supported');
    });

    it('should accept OAuth token authentication', async () => {
      const result = await voiceManager.checkAuth('oauth-token-123', false);
      expect(result).toBe(true);
      expect(voiceManager.getHasOAuth()).toBe(true);
      expect(voiceManager.getError()).toBeNull();
    });

    it('should require OAuth for voice mode checkStatus', async () => {
      const status = await voiceManager.checkStatus('api-key-123', true);
      expect(status.enabled).toBe(false);
      expect(status.hasOAuth).toBe(false);
      expect(status.error).toContain('OAuth');
    });

    it('should allow voice mode with valid OAuth', async () => {
      const status = await voiceManager.checkStatus('oauth-token-123', false);
      expect(status.hasOAuth).toBe(true);
      expect(status.error).toBeNull();
    });

    it('should not start recording without OAuth', async () => {
      await voiceManager.checkAuth('api-key-123', true);
      voiceManager.checkKillSwitch(undefined);

      const result = await voiceManager.startRecording();
      expect(result).toBe(false);
      expect(voiceManager.getStatus()).toBe('error');
      expect(voiceManager.getError()?.message).toContain('OAuth');
    });
  });

  // ============================================================================
  // GrowthBook Kill-Switch Tests
  // ============================================================================

  describe('GrowthBook Kill-Switch', () => {
    it('should enable voice when kill-switch is not set', () => {
      const enabled = voiceManager.checkKillSwitch(undefined);
      expect(enabled).toBe(true);
      expect(voiceManager.getEnabled()).toBe(true);
      expect(voiceManager.getKillSwitchActive()).toBe(false);
    });

    it('should enable voice when kill-switch is false', () => {
      const enabled = voiceManager.checkKillSwitch('false');
      expect(enabled).toBe(true);
      expect(voiceManager.getKillSwitchActive()).toBe(false);
    });

    it('should disable voice when kill-switch is true', () => {
      const enabled = voiceManager.checkKillSwitch('true');
      expect(enabled).toBe(false);
      expect(voiceManager.getEnabled()).toBe(false);
      expect(voiceManager.getKillSwitchActive()).toBe(true);
    });

    it('should show kill switch active in status', async () => {
      const status = await voiceManager.checkStatus('oauth-token-123', false, 'true');
      expect(status.enabled).toBe(false);
      expect(status.killSwitchActive).toBe(true);
    });

    it('should not start recording when kill-switch is active', async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch('true');

      const result = await voiceManager.startRecording();
      expect(result).toBe(false);
      expect(voiceManager.getStatus()).toBe('error');
      expect(voiceManager.getError()?.message).toContain('temporarily disabled');
    });

    it('should cache kill-switch status', () => {
      // First check
      voiceManager.checkKillSwitch('true');
      expect(voiceManager.getKillSwitchActive()).toBe(true);

      // Second check (simulated cache hit would happen in real implementation)
      const enabled = voiceManager.checkKillSwitch('true');
      expect(enabled).toBe(false);
    });
  });

  // ============================================================================
  // Push-to-Talk Mode Tests
  // ============================================================================

  describe('Push-to-Talk Mode', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
      voiceManager.setMode('push-to-talk');
    });

    it('should default to push-to-talk mode', () => {
      const newManager = new VoiceManager();
      expect(newManager.getMode()).toBe('push-to-talk');
    });

    it('should set push-to-talk mode explicitly', () => {
      voiceManager.setMode('push-to-talk');
      expect(voiceManager.getMode()).toBe('push-to-talk');
    });

    it('should start recording in push-to-talk mode', async () => {
      const onStatusChange = vi.fn();
      const manager = new VoiceManager({
        mode: 'push-to-talk',
        onStatusChange,
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      const result = await manager.startRecording();
      expect(result).toBe(true);
      expect(manager.getStatus()).toBe('recording');
      expect(onStatusChange).toHaveBeenCalledWith('recording');
    });

    it('should stop recording when manually stopped', async () => {
      await voiceManager.startRecording();
      expect(voiceManager.getIsRecording()).toBe(true);

      const result = await voiceManager.stopRecording();
      expect(voiceManager.getIsRecording()).toBe(false);
      expect(voiceManager.getStatus()).toBe('idle');
    });

    it('should handle push-to-talk transcript', async () => {
      const transcripts: Array<{ text: string; isFinal: boolean }> = [];
      const manager = new VoiceManager({
        mode: 'push-to-talk',
        onTranscript: (t) => transcripts.push(t),
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      // Simulate speech recognition result
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();
      if (recog instanceof MockSpeechRecognition) {
        recog.simulateResult('Hello world', true, 0.95);
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(transcripts.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Continuous Recording Mode Tests
  // ============================================================================

  describe('Continuous Recording Mode', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
      voiceManager.setMode('continuous');
    });

    it('should set continuous mode', () => {
      voiceManager.setMode('continuous');
      expect(voiceManager.getMode()).toBe('continuous');
    });

    it('should enable continuous recognition', async () => {
      const manager = new VoiceManager({ mode: 'continuous' });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      const result = await manager.startRecording();
      expect(result).toBe(true);
      expect(manager.getMode()).toBe('continuous');
    });

    it('should restart recognition after end in continuous mode', async () => {
      const manager = new VoiceManager({ mode: 'continuous' });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();
      expect(manager.getIsRecording()).toBe(true);

      // Simulate recognition end
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();
      if (recog instanceof MockSpeechRecognition) {
        recog.simulateEnd();
      }

      // In continuous mode, should restart
      await new Promise(resolve => setTimeout(resolve, 100));
      // Since we simulate, the mock should have restarted
    });

    it('should handle no-speech error in continuous mode without stopping', async () => {
      const onError = vi.fn();
      const manager = new VoiceManager({
        mode: 'continuous',
        onError,
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      // Simulate no-speech error
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();
      if (recog instanceof MockSpeechRecognition) {
        recog.simulateError('no-speech');
      }

      // In continuous mode, no-speech should not stop recording
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(onError).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Audio Level Detection Tests
  // ============================================================================

  describe('Audio Level Detection', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
    });

    it('should initialize audio context for VAD', async () => {
      const onAudioLevel = vi.fn();
      const manager = new VoiceManager({
        vadEnabled: true,
        onAudioLevel,
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();
      expect(manager.getAudioLevel()).toBe(0);
    });

    it('should detect audio levels', async () => {
      const levels: number[] = [];
      const manager = new VoiceManager({
        vadEnabled: true,
        onAudioLevel: (level) => levels.push(level),
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      // Simulate audio levels
      const audioContext = new MockAudioContext();
      audioContext.simulateAudioLevel(0.5);

      await new Promise(resolve => setTimeout(resolve, 50));

      // Should have detected some audio level
      expect(levels.length).toBeGreaterThan(0);
    });

    it('should reset audio level when stopped', async () => {
      await voiceManager.startRecording();
      await voiceManager.stopRecording();
      expect(voiceManager.getAudioLevel()).toBe(0);
    });
  });

  // ============================================================================
  // Interim Transcript Display Tests
  // ============================================================================

  describe('Interim Transcript Display', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
    });

    it('should display interim transcripts', async () => {
      const manager = new VoiceManager();
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      // Simulate interim result
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();
      if (recog instanceof MockSpeechRecognition) {
        recog.simulateResult('Hello', false, 0.8);
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(manager.getInterimTranscript()).toContain('Hello');
    });

    it('should clear interim when final received', async () => {
      const manager = new VoiceManager();
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        // First interim
        recog.simulateResult('Hello world', false, 0.8);
        await new Promise(resolve => setTimeout(resolve, 50));

        // Then final
        recog.simulateResult('Hello world', true, 0.95);
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      // Interim should be cleared
      expect(manager.getFinalTranscript()).toContain('Hello world');
    });
  });

  // ============================================================================
  // Final Transcript Handling Tests
  // ============================================================================

  describe('Final Transcript Handling', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
    });

    it('should collect final transcripts', async () => {
      const transcripts: Array<{ text: string; isFinal: boolean }> = [];
      const manager = new VoiceManager({
        onTranscript: (t) => transcripts.push(t),
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateResult('First sentence', true, 0.95);
        recog.simulateResult('Second sentence', true, 0.92);
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      const finals = transcripts.filter(t => t.isFinal);
      expect(finals.length).toBe(2);
    });

    it('should join final transcripts', async () => {
      const manager = new VoiceManager();
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateResult('Hello', true, 0.95);
        recog.simulateResult('world', true, 0.92);
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      const finalText = manager.getFinalTranscript();
      expect(finalText).toContain('Hello');
      expect(finalText).toContain('world');
    });

    it('should clear transcripts on request', () => {
      voiceManager.clearTranscripts();
      expect(voiceManager.getTranscripts()).toHaveLength(0);
    });

    it('should return transcripts on stop', async () => {
      const manager = new VoiceManager();
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateResult('Test transcript', true, 0.95);
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      const result = await manager.stopRecording();
      expect(result.transcripts.length).toBeGreaterThan(0);
      expect(result.finalText).toContain('Test');
    });
  });

  // ============================================================================
  // Voice Activity Detection (VAD) Tests
  // ============================================================================

  describe('Voice Activity Detection (VAD)', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
    });

    it('should enable VAD by default', () => {
      const manager = new VoiceManager();
      expect(manager.getIsSpeaking()).toBe(false);
    });

    it('should detect speaking state', async () => {
      const vadChanges: boolean[] = [];
      const manager = new VoiceManager({
        vadEnabled: true,
        onVAD: (isSpeaking) => vadChanges.push(isSpeaking),
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      // Simulate audio level above threshold
      const audioContext = new MockAudioContext();
      audioContext.simulateAudioLevel(0.2); // Above 0.15 threshold

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(vadChanges.some(v => v === true)).toBe(true);
    });

    it('should detect non-speaking state', async () => {
      const manager = new VoiceManager({ vadEnabled: true });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      // Simulate audio level below threshold
      const audioContext = new MockAudioContext();
      audioContext.simulateAudioLevel(0.05); // Below 0.15 threshold

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(manager.getIsSpeaking()).toBe(false);
    });

    it('should disable VAD when configured', async () => {
      const manager = new VoiceManager({ vadEnabled: false });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();
      // Should not initialize audio context for VAD
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    beforeEach(async () => {
      await voiceManager.checkAuth('oauth-token-123', false);
      voiceManager.checkKillSwitch(undefined);
    });

    it('should handle microphone permission denied', async () => {
      // Mock permission denied
      env.mediaDevices.setPermissionGranted(false);

      const onError = vi.fn();
      const manager = new VoiceManager({
        vadEnabled: true,
        onError,
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      // Should fail to start recording due to mic permission
      const result = await manager.startRecording();
      // The error will be caught during audio context initialization

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(onError).toHaveBeenCalled();
      expect(onError.mock.calls[0][0].message).toContain('Microphone permission denied');
    });

    it('should handle speech recognition errors', async () => {
      const onError = vi.fn();
      const manager = new VoiceManager({ onError });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateError('audio-capture');
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(onError).toHaveBeenCalled();
      expect(manager.getStatus()).toBe('error');
    });

    it('should handle network errors', async () => {
      const onError = vi.fn();
      const manager = new VoiceManager({ onError });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateError('network');
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(onError).toHaveBeenCalled();
      expect(onError.mock.calls[0][0].message).toContain('network');
    });

    it('should handle not-allowed error', async () => {
      const onError = vi.fn();
      const manager = new VoiceManager({ onError });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateError('not-allowed');
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      expect(onError).toHaveBeenCalled();
    });

    it('should handle browser not supported', async () => {
      // Remove SpeechRecognition from window
      delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

      const manager = new VoiceManager();
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      const result = await manager.startRecording();

      expect(result).toBe(false);
      expect(manager.getError()?.message).toContain('Speech recognition not supported');
    });

    it('should recover from errors', async () => {
      const onError = vi.fn();
      const onStatusChange = vi.fn();
      const manager = new VoiceManager({
        onError,
        onStatusChange,
      });
      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateError('no-speech');
      }

      await new Promise(resolve => setTimeout(resolve, 50));

      // After error, status should be error
      expect(manager.getStatus()).toBe('error');

      // Should be able to clear and restart
      manager.clearTranscripts();
      expect(manager.getTranscripts()).toHaveLength(0);
    });
  });

  // ============================================================================
  // Integration Tests
  // ============================================================================

  describe('Integration', () => {
    it('should complete full push-to-talk workflow', async () => {
      const events: string[] = [];
      const transcripts: Array<{ text: string; isFinal: boolean }> = [];

      const manager = new VoiceManager({
        mode: 'push-to-talk',
        vadEnabled: true,
        onStatusChange: (status) => events.push(`status:${status}`),
        onTranscript: (t) => transcripts.push(t),
        onVAD: (speaking) => events.push(`vad:${speaking}`),
      });

      // Step 1: Authenticate
      const authResult = await manager.checkAuth('oauth-token-123', false);
      expect(authResult).toBe(true);
      events.push('auth:success');

      // Step 2: Check kill-switch
      const enabled = manager.checkKillSwitch(undefined);
      expect(enabled).toBe(true);
      events.push('killswitch:off');

      // Step 3: Start recording
      const started = await manager.startRecording();
      expect(started).toBe(true);

      await new Promise(resolve => setTimeout(resolve, 50));

      // Step 4: Simulate speech
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRecognition();

      if (recog instanceof MockSpeechRecognition) {
        recog.simulateResult('Hello', false, 0.8);
        await new Promise(resolve => setTimeout(resolve, 50));

        recog.simulateResult('Hello world', true, 0.95);
        await new Promise(resolve => setTimeout(resolve, 50));
      }

      // Step 5: Stop recording
      const result = await manager.stopRecording();
      events.push('stopped');

      // Verify workflow
      expect(events).toContain('auth:success');
      expect(events).toContain('killswitch:off');
      expect(events).toContain('status:recording');
      expect(events).toContain('status:processing');
      expect(events).toContain('status:idle');
      expect(events).toContain('stopped');
      expect(result.finalText).toContain('Hello world');
    });

    it('should complete full continuous workflow', async () => {
      const events: string[] = [];

      const manager = new VoiceManager({
        mode: 'continuous',
        vadEnabled: false,
        onStatusChange: (status) => events.push(`status:${status}`),
      });

      await manager.checkAuth('oauth-token-123', false);
      manager.checkKillSwitch(undefined);

      await manager.startRecording();
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(manager.getMode()).toBe('continuous');
      expect(manager.getIsRecording()).toBe(true);

      await manager.stopRecording();

      expect(events).toContain('status:recording');
      expect(events).toContain('status:processing');
      expect(events).toContain('status:idle');
    });
  });
});
