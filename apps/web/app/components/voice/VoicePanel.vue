<!--
  VoicePanel.vue - Comprehensive voice mode panel for mRoute Web
  Combines VoiceButton, VoiceWaveform, VoiceStatus with SpeechRecognition integration
-->
<template>
  <div class="voice-panel">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-microphone" class="h-5 w-5 text-primary-500" />
            <h2 class="font-semibold">Voice Mode</h2>
          </div>
          <div class="flex items-center gap-2">
            <!-- OAuth badge -->
            <UBadge
              v-if="!hasOAuth"
              color="warning"
              variant="soft"
              size="sm"
            >
              <UIcon name="i-heroicons-lock-closed" class="h-3 w-3 mr-1" />
              OAuth Required
            </UBadge>

            <!-- Kill switch badge -->
            <UBadge
              v-else-if="killSwitchActive"
              color="error"
              variant="soft"
              size="sm"
            >
              <UIcon name="i-heroicons-no-symbol" class="h-3 w-3 mr-1" />
              Temporarily Disabled
            </UBadge>

            <!-- Status badge -->
            <UBadge
              v-else
              :color="status === 'recording' ? 'warning' : 'success'"
              variant="soft"
              size="sm"
            >
              <UIcon
                :name="status === 'recording' ? 'i-heroicons-microphone' : 'i-heroicons-check-circle'"
                class="h-3 w-3 mr-1"
              />
              {{ status === 'recording' ? 'Recording' : 'Ready' }}
            </UBadge>
          </div>
        </div>
      </template>

      <!-- Main voice interface -->
      <div class="flex flex-col items-center gap-6 py-4">
        <!-- Voice Button (Primary Control) -->
        <VoiceButton
          ref="voiceButtonRef"
          :mode="mode"
          :disabled="!canRecord"
          @start="handleStart"
          @stop="handleStop"
          @error="handleError"
          @status-change="handleStatusChange"
        />

        <!-- Recording Timer (Large) -->
        <div
          v-if="isRecording || recordingDuration > 0"
          class="text-4xl font-mono font-bold"
          :class="{ 'text-warning-500': isRecording, 'text-neutral-400': !isRecording }"
        >
          {{ formattedDuration }}
        </div>
      </div>

      <!-- Waveform visualization -->
      <VoiceWaveform
        v-if="isRecording || showWaveform"
        :is-active="isRecording"
        :is-recording="isRecording"
        :audio-level="audioLevel"
        :is-speaking="isSpeaking"
        :vad-enabled="vadEnabled"
        :status="status"
        :height="100"
        class="my-4"
      />

      <!-- Transcript display -->
      <div
        v-if="showTranscript && (interimTranscript || finalTranscript)"
        class="mt-4 p-4 rounded-lg bg-neutral-50 dark:bg-neutral-800"
      >
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-document-text" class="h-4 w-4 text-neutral-500" />
            <span class="text-xs font-medium text-neutral-500">Live Transcript</span>
          </div>
          <div class="flex items-center gap-2">
            <UBadge
              v-if="isRecording"
              color="warning"
              variant="soft"
              size="xs"
              class="animate-pulse"
            >
              Recording
            </UBadge>
            <UButton
              v-if="finalTranscript"
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-heroicons-clipboard"
              @click="copyTranscript"
            >
              Copy
            </UButton>
          </div>
        </div>

        <p class="text-base leading-relaxed">
          <span class="text-neutral-900 dark:text-neutral-100">{{ finalTranscript }}</span>
          <span
            v-if="interimTranscript"
            class="text-neutral-400 italic"
          >{{ interimTranscript }}</span>
          <span
            v-if="isRecording && !interimTranscript"
            class="text-neutral-300 animate-pulse"
          >...</span>
        </p>
      </div>

      <!-- Transcript History -->
      <div
        v-if="showHistory && transcripts.length > 0"
        class="mt-4"
      >
        <h4 class="text-xs font-medium text-neutral-500 mb-2">Session History</h4>
        <div class="space-y-2 max-h-40 overflow-y-auto">
          <div
            v-for="(transcript, index) in transcriptHistory"
            :key="index"
            class="p-2 rounded bg-neutral-50 dark:bg-neutral-800 text-sm"
            :class="{ 'border-l-2 border-success-500': transcript.isFinal, 'border-l-2 border-warning-400': !transcript.isFinal }"
          >
            <p class="text-neutral-700 dark:text-neutral-300">{{ transcript.text }}</p>
            <div class="flex items-center gap-2 mt-1 text-xs text-neutral-400">
              <span>{{ formatTime(transcript.timestamp) }}</span>
              <UBadge
                v-if="transcript.confidence"
                :color="transcript.confidence > 0.8 ? 'success' : transcript.confidence > 0.5 ? 'warning' : 'error'"
                variant="soft"
                size="xs"
              >
                {{ Math.round(transcript.confidence * 100) }}%
              </UBadge>
            </div>
          </div>
        </div>
      </div>

      <!-- Error alert -->
      <UAlert
        v-if="error"
        color="error"
        icon="i-heroicons-exclamation-triangle"
        :title="error.name"
        :description="error.message"
        class="mt-4"
        :actions="[{
          label: 'Dismiss',
          color: 'error',
          variant: 'ghost',
          onClick: clearError,
        }]"
      />

      <!-- Settings panel -->
      <div
        v-if="showSettings"
        class="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-700"
      >
        <h4 class="text-sm font-medium mb-3">Voice Settings</h4>
        <div class="space-y-3">
          <!-- Recording mode -->
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-medium">Recording Mode</p>
              <p class="text-xs text-neutral-500">{{ modeDescription }}</p>
            </div>
            <USelect
              v-model="mode"
              :options="[
                { label: 'Push to Talk', value: 'push-to-talk' },
                { label: 'Continuous', value: 'continuous' },
              ]"
              size="sm"
              class="w-40"
            />
          </div>

          <!-- VAD toggle -->
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-medium">Voice Activity Detection</p>
              <p class="text-xs text-neutral-500">Auto-detect when you're speaking</p>
            </div>
            <UToggle v-model="vadEnabled" />
          </div>

          <!-- Language selector -->
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-medium">Language</p>
              <p class="text-xs text-neutral-500">Speech recognition language</p>
            </div>
            <USelect
              v-model="selectedLanguage"
              :options="languageOptions"
              size="sm"
              class="w-40"
            />
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <!-- Keyboard shortcut hint -->
            <UKbd size="sm">Space</UKbd>
            <span class="text-xs text-neutral-500">to record</span>
          </div>

          <div class="flex items-center gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              :icon="showSettings ? 'i-heroicons-cog-6-tooth' : 'i-heroicons-cog'"
              @click="showSettings = !showSettings"
            >
              {{ showSettings ? 'Hide' : 'Settings' }}
            </UButton>

            <UButton
              v-if="finalTranscript"
              color="primary"
              variant="solid"
              size="sm"
              icon="i-heroicons-paper-airplane"
              @click="submitTranscript"
            >
              Submit
            </UButton>

            <UButton
              v-if="transcripts.length > 0"
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-heroicons-trash"
              @click="clearAll"
            >
              Clear
            </UButton>
          </div>
        </div>
      </template>
    </UCard>

    <!-- OAuth required modal -->
    <UModal v-model="showOAuthModal">
      <UCard class="max-w-md">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-shield-check" class="h-5 w-5 text-amber-500" />
            <h3 class="font-semibold">Authentication Required</h3>
          </div>
        </template>

        <p class="text-sm text-neutral-600 dark:text-neutral-400 mb-4">
          Voice mode requires OAuth authentication with Claude.ai for security. API keys are not supported.
        </p>

        <div class="bg-neutral-50 dark:bg-neutral-800 rounded-lg p-3 mb-4">
          <h4 class="text-xs font-medium mb-2">Why OAuth?</h4>
          <ul class="text-xs text-neutral-500 space-y-1">
            <li>Secure voice stream endpoint access</li>
            <li>User consent for voice data processing</li>
            <li>Compliance with voice data regulations</li>
          </ul>
        </div>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton
              variant="ghost"
              color="neutral"
              @click="showOAuthModal = false"
            >
              Cancel
            </UButton>
            <UButton
              color="primary"
              icon="i-heroicons-arrow-right-end-on-rectangle"
              @click="handleOAuthLogin"
            >
              Sign in with Claude.ai
            </UButton>
          </div>
        </template>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import VoiceButton from './VoiceButton.vue';
import VoiceWaveform from './VoiceWaveform.vue';

interface Props {
  showWaveform?: boolean;
  showTranscript?: boolean;
  showHistory?: boolean;
  initialMode?: 'push-to-talk' | 'continuous';
}

interface Emits {
  (e: 'transcript', text: string): void;
  (e: 'error', error: Error): void;
  (e: 'status-change', status: string): void;
}

const props = withDefaults(defineProps<Props>(), {
  showWaveform: true,
  showTranscript: true,
  showHistory: false,
  initialMode: 'push-to-talk',
});

const emit = defineEmits<Emits>();

// Voice composable
const voice = useVoice({
  mode: props.initialMode,
  vadEnabled: true,
  language: 'en-US',
  continuous: false,
  interimResults: true,
});

const {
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
  checkStatus,
  startRecording,
  stopRecording,
  cancelRecording,
  clearTranscripts,
} = voice;

// Local state
const showSettings = ref(false);
const showOAuthModal = ref(false);
const vadEnabled = ref(true);
const selectedLanguage = ref('en-US');
const voiceButtonRef = ref<InstanceType<typeof VoiceButton> | null>(null);

// Language options
const languageOptions = [
  { label: 'English (US)', value: 'en-US' },
  { label: 'English (UK)', value: 'en-GB' },
  { label: 'Spanish', value: 'es-ES' },
  { label: 'French', value: 'fr-FR' },
  { label: 'German', value: 'de-DE' },
  { label: 'Italian', value: 'it-IT' },
  { label: 'Portuguese', value: 'pt-BR' },
  { label: 'Japanese', value: 'ja-JP' },
  { label: 'Korean', value: 'ko-KR' },
  { label: 'Chinese (Simplified)', value: 'zh-CN' },
];

// Computed
const modeDescription = computed(() => {
  return mode.value === 'push-to-talk'
    ? 'Hold spacebar or button to record'
    : 'Continuous recording until stopped';
});

const formattedDuration = computed(() => {
  const seconds = Math.floor(recordingDuration.value / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  const milliseconds = Math.floor((recordingDuration.value % 1000) / 10);

  if (minutes > 0) {
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  }
  return `${remainingSeconds}.${milliseconds.toString().padStart(2, '0')}`;
});

const transcriptHistory = computed(() => {
  // Return unique transcripts, final ones first
  const seen = new Set<string>();
  return transcripts.value.filter(t => {
    if (seen.has(t.text)) return false;
    seen.add(t.text);
    return true;
  }).reverse();
});

// Methods
async function handleStart(mode: 'push-to-talk' | 'continuous') {
  try {
    if (!hasOAuth.value) {
      showOAuthModal.value = true;
      return;
    }

    await startRecording();
    emit('status-change', 'recording');
  } catch (err) {
    handleError(err instanceof Error ? err : new Error(String(err)));
  }
}

async function handleStop() {
  try {
    await stopRecording();
    emit('status-change', 'idle');

    // Auto-submit if we have a transcript
    if (finalTranscript.value) {
      emit('transcript', finalTranscript.value);
    }
  } catch (err) {
    handleError(err instanceof Error ? err : new Error(String(err)));
  }
}

function handleError(err: Error) {
  emit('error', err);
}

function handleStatusChange(newStatus: string) {
  emit('status-change', newStatus);
}

async function submitTranscript() {
  if (finalTranscript.value) {
    emit('transcript', finalTranscript.value);
  }
}

function copyTranscript() {
  if (finalTranscript.value && typeof navigator !== 'undefined') {
    navigator.clipboard.writeText(finalTranscript.value);
    useToast().add({
      title: 'Copied',
      description: 'Transcript copied to clipboard',
      color: 'success',
    });
  }
}

function clearError() {
  voice.error.value = null;
}

function clearAll() {
  clearTranscripts();
}

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

async function handleOAuthLogin() {
  showOAuthModal.value = false;
  await navigateTo('/api/auth/login?provider=anthropic');
}

// Keyboard shortcuts
function handleKeyDown(event: KeyboardEvent) {
  if (event.code === 'Space' && !event.repeat && !['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement)?.tagName || '')) {
    event.preventDefault();
    if (!isRecording.value && canRecord.value) {
      handleStart(mode.value);
    }
  }
}

function handleKeyUp(event: KeyboardEvent) {
  if (event.code === 'Space') {
    event.preventDefault();
    if (isRecording.value && mode.value === 'push-to-talk') {
      handleStop();
    }
  }
}

// Lifecycle
onMounted(() => {
  checkStatus();
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('keyup', handleKeyUp);
  voice.cleanup();
});

// Expose
defineExpose({
  voice,
  startRecording: handleStart,
  stopRecording: handleStop,
  finalTranscript,
});
</script>
