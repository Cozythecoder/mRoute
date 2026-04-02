/**
 * Shared Voice Mode Test Utilities
 * Mock SpeechRecognition API for testing voice functionality in Node.js environment
 */

import { vi } from 'vitest';

// ============================================================================
// Mock SpeechRecognition Types
// ============================================================================

export interface MockSpeechRecognitionEventInit {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

export interface MockSpeechRecognitionErrorEventInit {
  error: SpeechRecognitionErrorCode;
  message?: string;
}

// ============================================================================
// Mock SpeechRecognition Implementation
// ============================================================================

export class MockSpeechRecognition implements SpeechRecognition {
  continuous = false;
  grammars: SpeechGrammarList = {} as SpeechGrammarList;
  interimResults = false;
  lang = 'en-US';
  maxAlternatives = 1;
  onaudioend: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onaudiostart: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onend: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null = null;
  onnomatch: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null = null;
  onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null = null;
  onsoundend: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onsoundstart: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onspeechend: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onspeechstart: ((this: SpeechRecognition, ev: Event) => void) | null = null;
  onstart: ((this: SpeechRecognition, ev: Event) => void) | null = null;

  private _started = false;
  private _aborted = false;

  start(): void {
    this._started = true;
    this._aborted = false;
    setTimeout(() => {
      if (this.onstart) {
        this.onstart(new Event('start'));
      }
    }, 0);
  }

  stop(): void {
    this._started = false;
    setTimeout(() => {
      if (this.onend) {
        this.onend(new Event('end'));
      }
    }, 0);
  }

  abort(): void {
    this._aborted = true;
    this._started = false;
    setTimeout(() => {
      if (this.onend) {
        this.onend(new Event('end'));
      }
    }, 0);
  }

  // Test helper methods
  simulateResult(text: string, isFinal: boolean, confidence = 0.95): void {
    if (!this._started) return;

    const result: SpeechRecognitionResult = {
      isFinal,
      length: 1,
      0: {
        transcript: text,
        confidence,
      } as SpeechRecognitionAlternative,
    } as SpeechRecognitionResult;

    const results: SpeechRecognitionResultList = {
      length: 1,
      0: result,
      item: () => result,
    } as SpeechRecognitionResultList;

    const event = {
      resultIndex: 0,
      results,
      type: 'result',
      bubbles: false,
      cancelable: false,
      composed: false,
      currentTarget: this,
      defaultPrevented: false,
      eventPhase: 0,
      isTrusted: true,
      target: this,
      timeStamp: Date.now(),
      preventDefault: () => {},
      stopPropagation: () => {},
      stopImmediatePropagation: () => {},
      nativeEvent: undefined,
    } as unknown as SpeechRecognitionEvent;

    if (this.onresult) {
      this.onresult(event);
    }
  }

  simulateError(error: SpeechRecognitionErrorCode): void {
    if (!this._started) return;

    const event = {
      error,
      message: `Error: ${error}`,
      type: 'error',
      bubbles: false,
      cancelable: false,
      composed: false,
      currentTarget: this,
      defaultPrevented: false,
      eventPhase: 0,
      isTrusted: true,
      target: this,
      timeStamp: Date.now(),
      preventDefault: () => {},
      stopPropagation: () => {},
      stopImmediatePropagation: () => {},
    } as SpeechRecognitionErrorEvent;

    if (this.onerror) {
      this.onerror(event);
    }
  }

  simulateEnd(): void {
    this._started = false;
    if (this.onend) {
      this.onend(new Event('end'));
    }
  }

  get isStarted(): boolean {
    return this._started;
  }

  get isAborted(): boolean {
    return this._aborted;
  }
}

// ============================================================================
// Mock WebkitSpeechRecognition
// ============================================================================

export class MockWebkitSpeechRecognition extends MockSpeechRecognition {}

// ============================================================================
// Mock MediaRecorder
// ============================================================================

export class MockMediaRecorder implements MediaRecorder {
  mimeType = 'audio/webm';
  state: RecordingState = 'inactive';
  stream: MediaStream;
  audioBitsPerSecond = 0;
  videoBitsPerSecond = 0;

  ondataavailable: ((this: MediaRecorder, ev: BlobEvent) => void) | null = null;
  onerror: ((this: MediaRecorder, ev: Event) => void) | null = null;
  onpause: ((this: MediaRecorder, ev: Event) => void) | null = null;
  onresume: ((this: MediaRecorder, ev: Event) => void) | null = null;
  onstart: ((this: MediaRecorder, ev: Event) => void) | null = null;
  onstop: ((this: MediaRecorder, ev: Event) => void) | null = null;

  private _chunks: Blob[] = [];

  constructor(stream: MediaStream, options?: MediaRecorderOptions) {
    this.stream = stream;
    if (options?.mimeType) {
      this.mimeType = options.mimeType;
    }
  }

  start(timeslice?: number): void {
    this.state = 'recording';
    setTimeout(() => {
      if (this.onstart) {
        this.onstart(new Event('start'));
      }
    }, 0);
  }

  stop(): void {
    this.state = 'inactive';
    setTimeout(() => {
      if (this.onstop) {
        this.onstop(new Event('stop'));
      }
    }, 0);
  }

  pause(): void {
    this.state = 'paused';
    if (this.onpause) {
      this.onpause(new Event('pause'));
    }
  }

  resume(): void {
    this.state = 'recording';
    if (this.onresume) {
      this.onresume(new Event('resume'));
    }
  }

  requestData(): void {
    if (this.ondataavailable) {
      const blob = new Blob(this._chunks, { type: this.mimeType });
      const event = {
        data: blob,
        timecode: Date.now(),
        type: 'dataavailable',
        bubbles: false,
        cancelable: false,
        composed: false,
        currentTarget: this,
        defaultPrevented: false,
        eventPhase: 0,
        isTrusted: true,
        target: this,
        timeStamp: Date.now(),
        preventDefault: () => {},
        stopPropagation: () => {},
        stopImmediatePropagation: () => {},
      } as unknown as BlobEvent;
      this.ondataavailable(event);
    }
  }

  addChunk(data: Blob): void {
    this._chunks.push(data);
  }

  static isTypeSupported(type: string): boolean {
    return ['audio/webm', 'audio/ogg', 'audio/wav'].includes(type);
  }
}

// ============================================================================
// Mock AudioContext and Analyser
// ============================================================================

export class MockAnalyserNode implements AnalyserNode {
  fftSize = 256;
  frequencyBinCount = 128;
  maxDecibels = -30;
  minDecibels = -100;
  numberOfInputs = 1;
  numberOfOutputs = 1;
  channelCount = 2;
  channelCountMode: ChannelCountMode = 'max';
  channelInterpretation: ChannelInterpretation = 'speakers';
  smoothingTimeConstant = 0.8;

  private _frequencyData = new Uint8Array(128);
  private _timeDomainData = new Uint8Array(256);

  connect(destination: AudioNode): AudioNode {
    return destination;
  }

  disconnect(): void {}

  getFloatFrequencyData(array: Float32Array): void {
    for (let i = 0; i < array.length; i++) {
      array[i] = (this._frequencyData[i] || 0) / 255 * (this.maxDecibels - this.minDecibels) + this.minDecibels;
    }
  }

  getByteFrequencyData(array: Uint8Array): void {
    for (let i = 0; i < array.length; i++) {
      array[i] = this._frequencyData[i] || 0;
    }
  }

  getFloatTimeDomainData(array: Float32Array): void {
    for (let i = 0; i < array.length; i++) {
      array[i] = (this._timeDomainData[i] || 128 - 128) / 128;
    }
  }

  getByteTimeDomainData(array: Uint8Array): void {
    for (let i = 0; i < array.length; i++) {
      array[i] = this._timeDomainData[i] || 128;
    }
  }

  // Test helper
  setFrequencyData(data: Uint8Array): void {
    this._frequencyData = data;
  }

  setTimeDomainData(data: Uint8Array): void {
    this._timeDomainData = data;
  }

  addEventListener(): void {}
  removeEventListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}

export class MockAudioContext implements AudioContext {
  sampleRate = 48000;
  currentTime = 0;
  destination = {} as AudioDestinationNode;
  listener = {} as AudioListener;
  state: AudioContextState = 'running';
  baseLatency = 0.005;
  outputLatency = 0.01;

  private _analysers: MockAnalyserNode[] = [];

  createAnalyser(): AnalyserNode {
    const analyser = new MockAnalyserNode() as unknown as AnalyserNode;
    this._analysers.push(analyser as unknown as MockAnalyserNode);
    return analyser;
  }

  createBuffer(): AudioBuffer {
    return {} as AudioBuffer;
  }

  createBufferSource(): AudioBufferSourceNode {
    return {} as AudioBufferSourceNode;
  }

  createMediaStreamSource(stream: MediaStream): MediaStreamAudioSourceNode {
    return {
      connect: () => new MockAnalyserNode() as unknown as AudioNode,
    } as MediaStreamAudioSourceNode;
  }

  async close(): Promise<void> {
    this.state = 'closed';
  }

  async resume(): Promise<void> {
    this.state = 'running';
  }

  async suspend(): Promise<void> {
    this.state = 'suspended';
  }

  // Event handlers
  onstatechange: ((this: BaseAudioContext, ev: Event) => void) | null = null;

  addEventListener(): void {}
  removeEventListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }

  // Test helpers
  get analysers(): MockAnalyserNode[] {
    return this._analysers;
  }

  simulateAudioLevel(level: number): void {
    const data = new Uint8Array(128);
    for (let i = 0; i < 128; i++) {
      data[i] = Math.floor(level * 255);
    }
    this._analysers.forEach(a => a.setFrequencyData(data));
  }
}

// ============================================================================
// Mock MediaDevices
// ============================================================================

export class MockMediaDevices implements MediaDevices {
  private _permissionGranted = true;

  async getUserMedia(constraints?: MediaStreamConstraints): Promise<MediaStream> {
    if (!this._permissionGranted) {
      const error = new DOMException('Permission denied', 'NotAllowedError');
      throw error;
    }

    const tracks: MediaStreamTrack[] = [];

    if (constraints?.audio) {
      tracks.push({
        kind: 'audio',
        id: 'audio-track-1',
        enabled: true,
        muted: false,
        readyState: 'live',
        label: 'Mock Microphone',
        stop: vi.fn(),
      } as unknown as MediaStreamTrack);
    }

    if (constraints?.video) {
      tracks.push({
        kind: 'video',
        id: 'video-track-1',
        enabled: true,
        muted: false,
        readyState: 'live',
        label: 'Mock Camera',
        stop: vi.fn(),
      } as unknown as MediaStreamTrack);
    }

    return {
      active: tracks.length > 0,
      id: `stream-${Date.now()}`,
      getTracks: () => tracks,
      getAudioTracks: () => tracks.filter(t => t.kind === 'audio'),
      getVideoTracks: () => tracks.filter(t => t.kind === 'video'),
      addTrack: vi.fn(),
      removeTrack: vi.fn(),
      clone: vi.fn().mockReturnValue(this),
    } as unknown as MediaStream;
  }

  enumerateDevices(): Promise<MediaDeviceInfo[]> {
    return Promise.resolve([
      {
        deviceId: 'default',
        groupId: 'default',
        kind: 'audioinput',
        label: 'Default Microphone',
        toJSON: () => ({}),
      } as MediaDeviceInfo,
    ]);
  }

  getDisplayMedia(): Promise<MediaStream> {
    return this.getUserMedia({ video: true });
  }

  // Test helpers
  setPermissionGranted(granted: boolean): void {
    this._permissionGranted = granted;
  }
}

// ============================================================================
// Mock EventSource (SSE)
// ============================================================================

export class MockEventSource implements EventSource {
  url: string;
  withCredentials = false;
  readyState = EventSource.CONNECTING;
  CONNECTING = 0;
  OPEN = 1;
  CLOSED = 2;

  onopen: ((this: EventSource, ev: Event) => void) | null = null;
  onmessage: ((this: EventSource, ev: MessageEvent) => void) | null = null;
  onerror: ((this: EventSource, ev: Event) => void) | null = null;

  private _listeners: Map<string, Array<(ev: Event) => void>> = new Map();
  private _closed = false;

  constructor(url: string | URL, eventSourceInitDict?: EventSourceInit) {
    this.url = url.toString();

    // Simulate connection
    setTimeout(() => {
      if (!this._closed) {
        this.readyState = EventSource.OPEN;
        if (this.onopen) {
          this.onopen(new Event('open'));
        }
      }
    }, 10);
  }

  close(): void {
    this._closed = true;
    this.readyState = EventSource.CLOSED;
  }

  addEventListener(type: string, listener: (ev: Event) => void): void {
    const listeners = this._listeners.get(type) || [];
    listeners.push(listener);
    this._listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: (ev: Event) => void): void {
    const listeners = this._listeners.get(type) || [];
    const index = listeners.indexOf(listener);
    if (index > -1) {
      listeners.splice(index, 1);
    }
    this._listeners.set(type, listeners);
  }

  dispatchEvent(event: Event): boolean {
    const listeners = this._listeners.get(event.type) || [];
    listeners.forEach(listener => listener(event));
    return true;
  }

  // Test helpers
  simulateMessage(data: unknown): void {
    const event = {
      data: JSON.stringify(data),
      type: 'message',
      lastEventId: '',
      bubbles: false,
      cancelable: false,
      composed: false,
      currentTarget: this,
      defaultPrevented: false,
      eventPhase: 0,
      isTrusted: true,
      target: this,
      timeStamp: Date.now(),
      preventDefault: () => {},
      stopPropagation: () => {},
      stopImmediatePropagation: () => {},
    } as unknown as MessageEvent;

    if (this.onmessage) {
      this.onmessage(event);
    }
  }

  simulateError(): void {
    if (this.onerror) {
      this.onerror(new Event('error'));
    }
  }
}

// ============================================================================
// Setup/Teardown Helpers
// ============================================================================

export interface VoiceTestEnvironment {
  speechRecognition: typeof MockSpeechRecognition;
  mediaDevices: MockMediaDevices;
  audioContext: MockAudioContext;
  eventSource: typeof MockEventSource;
}

export function setupVoiceTestEnvironment(): VoiceTestEnvironment {
  // Mock global SpeechRecognition
  (globalThis as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;
  (globalThis as unknown as Record<string, unknown>).webkitSpeechRecognition = MockWebkitSpeechRecognition;

  // Mock navigator.mediaDevices
  const mockMediaDevices = new MockMediaDevices();
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      mediaDevices: mockMediaDevices,
    },
    writable: true,
    configurable: true,
  });

  // Mock AudioContext
  (globalThis as unknown as Record<string, unknown>).AudioContext = MockAudioContext;
  (globalThis as unknown as Record<string, unknown>).webkitAudioContext = MockAudioContext;

  // Mock EventSource
  (globalThis as unknown as Record<string, unknown>).EventSource = MockEventSource;

  // Mock localStorage
  const mockStorage: Record<string, string> = {};
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => mockStorage[key] || null,
      setItem: (key: string, value: string) => {
        mockStorage[key] = value;
      },
      removeItem: (key: string) => {
        delete mockStorage[key];
      },
    },
    writable: true,
    configurable: true,
  });

  // Mock Blob
  (globalThis as unknown as Record<string, unknown>).Blob = class MockBlob {
    constructor(public parts: unknown[], public options: { type?: string } = {}) {}
    size = 0;
    type = this.options?.type || '';
  };

  return {
    speechRecognition: MockSpeechRecognition,
    mediaDevices: mockMediaDevices,
    audioContext: new MockAudioContext(),
    eventSource: MockEventSource,
  };
}

export function teardownVoiceTestEnvironment(): void {
  delete (globalThis as unknown as Record<string, unknown>).SpeechRecognition;
  delete (globalThis as unknown as Record<string, unknown>).webkitSpeechRecognition;
  delete (globalThis as unknown as Record<string, unknown>).AudioContext;
  delete (globalThis as unknown as Record<string, unknown>).webkitAudioContext;
  delete (globalThis as unknown as Record<string, unknown>).EventSource;
}

// ============================================================================
// Test Data Factories
// ============================================================================

export function createMockVoiceSession(overrides: Partial<{
  id: string;
  status: 'idle' | 'recording' | 'processing' | 'error';
  mode: 'push-to-talk' | 'continuous';
  vadEnabled: boolean;
  language: string;
}> = {}) {
  return {
    id: overrides.id ?? `voice_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`,
    status: overrides.status ?? 'idle',
    mode: overrides.mode ?? 'push-to-talk',
    vadEnabled: overrides.vadEnabled ?? true,
    language: overrides.language ?? 'en-US',
  };
}

export function createMockTranscript(overrides: Partial<{
  text: string;
  isFinal: boolean;
  confidence: number;
  timestamp: string;
}> = {}) {
  return {
    text: overrides.text ?? 'Hello world',
    isFinal: overrides.isFinal ?? true,
    confidence: overrides.confidence ?? 0.95,
    timestamp: overrides.timestamp ?? new Date().toISOString(),
  };
}

export function createMockVoiceStatus(overrides: Partial<{
  enabled: boolean;
  hasOAuth: boolean;
  killSwitchActive: boolean;
  authenticated: boolean;
  supportedModes: string[];
  features: {
    vad: boolean;
    interimResults: boolean;
    waveform: boolean;
    streaming: boolean;
  };
}> = {}) {
  return {
    enabled: overrides.enabled ?? true,
    hasOAuth: overrides.hasOAuth ?? true,
    killSwitchActive: overrides.killSwitchActive ?? false,
    authenticated: overrides.authenticated ?? true,
    supportedModes: overrides.supportedModes ?? ['push-to-talk', 'continuous'],
    features: overrides.features ?? {
      vad: true,
      interimResults: true,
      waveform: true,
      streaming: true,
    },
  };
}

// ============================================================================
// Assertion Helpers
// ============================================================================

export function expectVoiceTranscript(transcript: { text: string; isFinal: boolean }): void {
  expect(transcript).toHaveProperty('text');
  expect(transcript).toHaveProperty('isFinal');
  expect(typeof transcript.text).toBe('string');
  expect(typeof transcript.isFinal).toBe('boolean');
}

export function expectVoiceSession(session: {
  id: string;
  status: string;
  mode: string;
}): void {
  expect(session).toHaveProperty('id');
  expect(session).toHaveProperty('status');
  expect(session).toHaveProperty('mode');
  expect(typeof session.id).toBe('string');
  expect(['idle', 'recording', 'processing', 'error']).toContain(session.status);
  expect(['push-to-talk', 'continuous']).toContain(session.mode);
}
