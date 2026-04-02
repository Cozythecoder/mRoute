/**
 * useVoice.ts - Composable for managing Web Speech API and voice mode
 * Handles browser SpeechRecognition, audio visualization, and server communication
 */

export type VoiceMode = 'push-to-talk' | 'continuous';
export type VoiceStatus = 'idle' | 'recording' | 'processing' | 'error';

export interface VoiceTranscript {
  text: string;
  isFinal: boolean;
  timestamp: string;
  confidence?: number;
}

export interface VoiceState {
  isEnabled: boolean;
  hasOAuth: boolean;
  killSwitchActive: boolean;
  status: VoiceStatus;
  mode: VoiceMode;
  isRecording: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  transcripts: VoiceTranscript[];
  error: Error | null;
}

export interface UseVoiceOptions {
  mode?: VoiceMode;
  vadEnabled?: boolean;
  language?: string;
  continuous?: boolean;
  interimResults?: boolean;
  maxDuration?: number; // Maximum recording duration in ms
}

// Web Speech API type declarations
interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((this: SpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((this: SpeechRecognition, ev: Event) => void) | null;
  start(): void;
  stop(): void;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
}

// Extend Window for Web Speech API
declare global {
  interface Window {
    SpeechRecognition: SpeechRecognitionConstructor;
    webkitSpeechRecognition: SpeechRecognitionConstructor;
  }
}

export function useVoice(options: UseVoiceOptions = {}) {
  const {
    mode: initialMode = 'push-to-talk',
    vadEnabled = true,
    language = 'en-US',
    continuous = false,
    interimResults = true,
    maxDuration = 60000, // 1 minute max
  } = options;

  // State
  const isEnabled = ref(false);
  const hasOAuth = ref(false);
  const killSwitchActive = ref(false);
  const status = ref<VoiceStatus>('idle');
  const mode = ref<VoiceMode>(initialMode);
  const isRecording = ref(false);
  const isSpeaking = ref(false);
  const audioLevel = ref(0);
  const transcripts = ref<VoiceTranscript[]>([]);
  const error = ref<Error | null>(null);
  const recordingDuration = ref(0);
  const sessionId = ref<string | null>(null);

  // Internal refs
  const recognition = ref<SpeechRecognition | null>(null);
  const mediaRecorder = ref<MediaRecorder | null>(null);
  const audioContext = ref<AudioContext | null>(null);
  const analyser = ref<AnalyserNode | null>(null);
  const recordingTimer = ref<ReturnType<typeof setTimeout> | null>(null);
  const durationTimer = ref<ReturnType<typeof setInterval> | null>(null);
  const sseConnection = ref<EventSource | null>(null);

  // Computed
  const finalTranscript = computed(() => {
    return transcripts.value
      .filter((t: VoiceTranscript) => t.isFinal)
      .map((t: VoiceTranscript) => t.text)
      .join(' ');
  });

  const interimTranscript = computed(() => {
    const interim = transcripts.value.filter((t: VoiceTranscript) => !t.isFinal);
    return interim.length > 0 ? interim[interim.length - 1]?.text || '' : '';
  });

  const isSupported = computed(() => {
    return typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  });

  const canRecord = computed(() => {
    return isEnabled.value && hasOAuth.value && !killSwitchActive.value && isSupported.value;
  });

  // Check voice status from server
  async function checkStatus(): Promise<void> {
    try {
      interface VoiceStatusResponse {
        enabled: boolean;
        hasOAuth: boolean;
        killSwitchActive: boolean;
        session?: {
          id: string;
        };
      }
      const response = await $fetch<VoiceStatusResponse>('/api/voice/status');
      isEnabled.value = response.enabled;
      hasOAuth.value = response.hasOAuth;
      killSwitchActive.value = response.killSwitchActive;

      if (response.session) {
        sessionId.value = response.session.id;
      }
    } catch (err) {
      console.error('Failed to check voice status:', err);
      isEnabled.value = false;
      error.value = err instanceof Error ? err : new Error(String(err));
    }
  }

  // Initialize SpeechRecognition
  function initSpeechRecognition(): SpeechRecognition | null {
    if (typeof window === 'undefined') return null;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    const recog = new SpeechRecognition();
    recog.continuous = mode.value === 'continuous' || continuous;
    recog.interimResults = interimResults;
    recog.lang = language;

    recog.onstart = () => {
      status.value = 'recording';
      isRecording.value = true;
      startDurationTimer();
    };

    recog.onresult = (event: SpeechRecognitionEvent) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result || !result[0]) continue;

        const transcript: VoiceTranscript = {
          text: result[0].transcript,
          isFinal: result.isFinal,
          timestamp: new Date().toISOString(),
          confidence: result[0].confidence,
        };

        // Remove previous interim results for this segment
        if (result.isFinal) {
          transcripts.value = transcripts.value.filter((t: VoiceTranscript) => t.isFinal);
        }

        transcripts.value.push(transcript);

        // Send to server for processing
        sendTranscriptToServer(transcript);
      }

      // Update speaking state based on results
      isSpeaking.value = true;
      setTimeout(() => {
        isSpeaking.value = false;
      }, 500);
    };

    recog.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error('Speech recognition error:', event.error);
      error.value = new Error(`Speech recognition error: ${event.error}`);
      status.value = 'error';

      // Don't stop on 'no-speech' error in continuous mode
      if (event.error !== 'no-speech' || mode.value !== 'continuous') {
        stopRecording();
      }
    };

    recog.onend = () => {
      if (mode.value === 'continuous' && isRecording.value) {
        // Restart in continuous mode
        try {
          recog.start();
        } catch {
          stopRecording();
        }
      } else {
        stopRecording();
      }
    };

    return recog;
  }

  // Initialize audio context for visualization
  async function initAudioContext(): Promise<void> {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioContext.value = new AudioContext();
      analyser.value = audioContext.value.createAnalyser();
      analyser.value.fftSize = 256;

      const source = audioContext.value.createMediaStreamSource(stream);
      source.connect(analyser.value);

      // Start analyzing audio levels
      analyzeAudioLevel();
    } catch (err) {
      console.warn('Failed to initialize audio context:', err);
    }
  }

  // Analyze audio level for visualization
  function analyzeAudioLevel(): void {
    if (!analyser.value || !isRecording.value) return;

    const dataArray = new Uint8Array(analyser.value.frequencyBinCount);
    analyser.value.getByteFrequencyData(dataArray);

    // Calculate average level
    const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
    audioLevel.value = average / 255;

    // VAD simulation
    if (vadEnabled && audioLevel.value > 0.15) {
      isSpeaking.value = true;
    } else if (vadEnabled) {
      isSpeaking.value = false;
    }

    requestAnimationFrame(analyzeAudioLevel);
  }

  // Start duration timer
  function startDurationTimer(): void {
    recordingDuration.value = 0;
    durationTimer.value = setInterval(() => {
      recordingDuration.value += 100;

      // Auto-stop if max duration reached
      if (recordingDuration.value >= maxDuration) {
        stopRecording();
      }
    }, 100);
  }

  // Stop duration timer
  function stopDurationTimer(): void {
    if (durationTimer.value) {
      clearInterval(durationTimer.value);
      durationTimer.value = null;
    }
  }

  // Send transcript to server
  async function sendTranscriptToServer(transcript: VoiceTranscript): Promise<void> {
    try {
      await $fetch('/api/voice/transcript', {
        method: 'POST',
        body: {
          text: transcript.text,
          isFinal: transcript.isFinal,
          confidence: transcript.confidence,
        },
      });
    } catch (err) {
      console.error('Failed to send transcript:', err);
    }
  }

  // Connect to SSE stream
  function connectSSEStream(): void {
    if (typeof window === 'undefined') return;
    const eventSource = new EventSource('/api/voice/stream');

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);

      if (data.type === 'vad') {
        isSpeaking.value = data.data.isSpeaking;
        audioLevel.value = data.data.level;
      } else if (data.type === 'transcript') {
        transcripts.value.push(data.data);
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
    };

    sseConnection.value = eventSource;
  }

  // Disconnect SSE stream
  function disconnectSSEStream(): void {
    if (sseConnection.value) {
      sseConnection.value.close();
      sseConnection.value = null;
    }
  }

  // Start recording
  async function startRecording(): Promise<void> {
    if (!canRecord.value) {
      throw new Error('Voice recording not available');
    }

    try {
      error.value = null;
      transcripts.value = [];

      // Notify server
      await $fetch('/api/voice/start', {
        method: 'POST',
        body: {
          mode: mode.value,
          vadEnabled,
          language,
        },
      });

      // Initialize speech recognition
      recognition.value = initSpeechRecognition();
      if (!recognition.value) {
        throw new Error('Speech recognition not supported');
      }

      // Initialize audio context
      await initAudioContext();

      // Start recognition
      recognition.value.start();

      // Connect SSE for server-side events
      connectSSEStream();

    } catch (err) {
      error.value = err instanceof Error ? err : new Error(String(err));
      status.value = 'error';
      throw err;
    }
  }

  // Stop recording
  async function stopRecording(): Promise<unknown> {
    try {
      status.value = 'processing';
      stopDurationTimer();
      disconnectSSEStream();

      // Stop speech recognition
      if (recognition.value) {
        try {
          recognition.value.stop();
        } catch {
          // Ignore stop errors
        }
        recognition.value = null;
      }

      // Stop audio context
      if (audioContext.value) {
        await audioContext.value.close();
        audioContext.value = null;
      }

      analyser.value = null;
      audioLevel.value = 0;
      isSpeaking.value = false;

      // Notify server
      const response = await $fetch('/api/voice/stop', {
        method: 'POST',
      });

      isRecording.value = false;
      status.value = 'idle';

      return response;
    } catch (err) {
      error.value = err instanceof Error ? err : new Error(String(err));
      status.value = 'error';
      throw err;
    }
  }

  // Cancel recording
  async function cancelRecording(): Promise<void> {
    transcripts.value = [];
    recordingDuration.value = 0;
    await stopRecording();
  }

  // Set recording mode
  function setMode(newMode: VoiceMode): void {
    mode.value = newMode;
  }

  // Clear transcripts
  function clearTranscripts(): void {
    transcripts.value = [];
  }

  // Cleanup
  function cleanup(): void {
    stopRecording();
    disconnectSSEStream();
    stopDurationTimer();

    if (sseConnection.value) {
      sseConnection.value.close();
    }
  }

  // Lifecycle
  onUnmounted(cleanup);

  return {
    // State
    isEnabled,
    hasOAuth,
    killSwitchActive,
    status,
    mode,
    isRecording,
    isSpeaking,
    audioLevel,
    transcripts,
    finalTranscript,
    interimTranscript,
    error,
    recordingDuration,
    isSupported,
    canRecord,

    // Methods
    checkStatus,
    startRecording,
    stopRecording,
    cancelRecording,
    setMode,
    clearTranscripts,
    cleanup,
  };
}

export type UseVoiceReturn = ReturnType<typeof useVoice>;
