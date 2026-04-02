<!--
  VoiceStatus.vue - Voice recording status display for mRoute Web
  Shows recording time, transcript preview, and control buttons
-->
<template>
  <div class="voice-status">
    <UCard class="overflow-hidden">
      <!-- Header with recording indicator -->
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div
              class="relative flex items-center justify-center w-10 h-10 rounded-full"
              :class="indicatorClass"
            >
              <UIcon :name="statusIcon" class="h-5 w-5" />
              <!-- Recording pulse animation -->
              <span
                v-if="isRecording"
                class="absolute inset-0 rounded-full animate-ping opacity-75"
                :class="pulseClass"
              />
            </div>
            <div>
              <h3 class="font-semibold text-sm">{{ statusTitle }}</h3>
              <p class="text-xs text-neutral-500">{{ statusSubtitle }}</p>
            </div>
          </div>

          <!-- Recording timer -->
          <div
            v-if="isRecording || recordingDuration > 0"
            class="font-mono text-lg font-semibold"
            :class="timerClass"
          >
            {{ formattedDuration }}
          </div>
        </div>
      </template>

      <!-- Waveform visualization -->
      <VoiceWaveform
        :is-active="isActive"
        :is-recording="isRecording"
        :audio-level="audioLevel"
        :is-speaking="isSpeaking"
        :vad-enabled="vadEnabled"
        :status="status"
        :height="80"
        class="mb-4"
      />

      <!-- Transcript display -->
      <div
        v-if="showTranscript && (interimTranscript || finalTranscript)"
        class="mb-4 p-3 rounded-lg bg-neutral-50 dark:bg-neutral-800"
      >
        <div class="flex items-center gap-2 mb-2">
          <UIcon name="i-heroicons-document-text" class="h-4 w-4 text-neutral-500" />
          <span class="text-xs font-medium text-neutral-500">Transcript</span>
        </div>
        <p class="text-sm">
          <span class="text-neutral-900 dark:text-neutral-100">{{ finalTranscript }}</span>
          <span class="text-neutral-400 italic">{{ interimTranscript }}</span>
        </p>
      </div>

      <!-- Error message -->
      <UAlert
        v-if="error"
        color="error"
        icon="i-heroicons-exclamation-triangle"
        :title="error.title"
        :description="error.message"
        class="mb-4"
      />

      <!-- Controls -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <!-- Mode badge -->
          <UBadge
            :color="mode === 'push-to-talk' ? 'info' : 'secondary'"
            variant="soft"
            size="sm"
          >
            <UIcon
              :name="mode === 'push-to-talk' ? 'i-heroicons-hand-raised' : 'i-heroicons-microphone'"
              class="h-3 w-3 mr-1"
            />
            {{ modeLabel }}
          </UBadge>

          <!-- VAD badge -->
          <UBadge
            v-if="vadEnabled"
            color="success"
            variant="soft"
            size="sm"
          >
            <UIcon name="i-heroicons-signal" class="h-3 w-3 mr-1" />
            VAD
          </UBadge>
        </div>

        <div class="flex items-center gap-2">
          <!-- Cancel button (when recording) -->
          <UButton
            v-if="isRecording"
            color="error"
            variant="ghost"
            size="sm"
            icon="i-heroicons-x-mark"
            @click="handleCancel"
          >
            Cancel
          </UButton>

          <!-- Stop button (when recording) -->
          <UButton
            v-if="isRecording"
            color="warning"
            variant="solid"
            size="sm"
            icon="i-heroicons-stop"
            @click="handleStop"
          >
            Stop
          </UButton>

          <!-- Start button (when not recording) -->
          <UButton
            v-else
            :color="isEnabled ? 'primary' : 'neutral'"
            variant="solid"
            size="sm"
            :icon="isEnabled ? 'i-heroicons-microphone' : 'i-heroicons-lock-closed'"
            :disabled="!isEnabled"
            @click="handleStart"
          >
            {{ isEnabled ? 'Start Recording' : 'OAuth Required' }}
          </UButton>
        </div>
      </div>
    </UCard>

    <!-- Instructions -->
    <p
      v-if="showInstructions"
      class="mt-2 text-xs text-center text-gray-500"
    >
      {{ instructionText }}
    </p>
  </div>
</template>

<script setup lang="ts">
import VoiceWaveform from './VoiceWaveform.vue';

interface Props {
  isEnabled?: boolean;
  isActive?: boolean;
  isRecording?: boolean;
  status?: 'idle' | 'recording' | 'processing' | 'error';
  mode?: 'push-to-talk' | 'continuous';
  audioLevel?: number;
  isSpeaking?: boolean;
  vadEnabled?: boolean;
  recordingDuration?: number; // in milliseconds
  finalTranscript?: string;
  interimTranscript?: string;
  error?: { title: string; message: string } | null;
  showTranscript?: boolean;
  showInstructions?: boolean;
}

interface Emits {
  (e: 'start'): void;
  (e: 'stop'): void;
  (e: 'cancel'): void;
}

const props = withDefaults(defineProps<Props>(), {
  isEnabled: false,
  isActive: false,
  isRecording: false,
  status: 'idle',
  mode: 'push-to-talk',
  audioLevel: 0,
  isSpeaking: false,
  vadEnabled: true,
  recordingDuration: 0,
  finalTranscript: '',
  interimTranscript: '',
  error: null,
  showTranscript: true,
  showInstructions: true,
});

const emit = defineEmits<Emits>();

// Computed
const statusTitle = computed(() => {
  switch (props.status) {
    case 'recording':
      return 'Recording Voice';
    case 'processing':
      return 'Processing...';
    case 'error':
      return 'Recording Error';
    default:
      return props.isEnabled ? 'Voice Ready' : 'Voice Unavailable';
  }
});

const statusSubtitle = computed(() => {
  switch (props.status) {
    case 'recording':
      return props.mode === 'push-to-talk'
        ? 'Hold to record, release to stop'
        : 'Recording in continuous mode';
    case 'processing':
      return 'Transcribing your voice...';
    case 'error':
      return 'Something went wrong';
    default:
      return props.isEnabled
        ? 'Click start to begin recording'
        : 'OAuth authentication required';
  }
});

const statusIcon = computed(() => {
  switch (props.status) {
    case 'recording':
      return 'i-heroicons-microphone';
    case 'processing':
      return 'i-heroicons-arrow-path';
    case 'error':
      return 'i-heroicons-exclamation-triangle';
    default:
      return props.isEnabled ? 'i-heroicons-check-circle' : 'i-heroicons-lock-closed';
  }
});

const indicatorClass = computed(() => {
  switch (props.status) {
    case 'recording':
      return 'bg-warning-100 text-warning-600 dark:bg-warning-900/30 dark:text-warning-400';
    case 'processing':
      return 'bg-info-100 text-info-600 dark:bg-info-900/30 dark:text-info-400';
    case 'error':
      return 'bg-error-100 text-error-600 dark:bg-error-900/30 dark:text-error-400';
    default:
      return props.isEnabled
        ? 'bg-success-100 text-success-600 dark:bg-success-900/30 dark:text-success-400'
        : 'bg-neutral-100 text-neutral-400';
  }
});

const pulseClass = computed(() => {
  switch (props.status) {
    case 'recording':
      return 'bg-warning-400';
    case 'error':
      return 'bg-error-400';
    default:
      return 'bg-neutral-400';
  }
});

const timerClass = computed(() => {
  if (props.status === 'recording') {
    return 'text-warning-600 dark:text-warning-400';
  }
  return 'text-neutral-500';
});

const formattedDuration = computed(() => {
  const seconds = Math.floor(props.recordingDuration / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  const milliseconds = Math.floor((props.recordingDuration % 1000) / 10);

  if (minutes > 0) {
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  }
  return `${remainingSeconds}.${milliseconds.toString().padStart(2, '0')}`;
});

const modeLabel = computed(() => {
  return props.mode === 'push-to-talk' ? 'Push to Talk' : 'Continuous';
});

const instructionText = computed(() => {
  if (!props.isEnabled) {
    return 'Voice mode requires OAuth authentication with Claude.ai';
  }
  if (props.mode === 'push-to-talk') {
    return 'Hold the spacebar or click and hold the button to record. Release to stop.';
  }
  return 'Click Start to begin continuous recording. Click Stop when finished.';
});

// Methods
function handleStart() {
  if (!props.isEnabled) return;
  emit('start');
}

function handleStop() {
  emit('stop');
}

function handleCancel() {
  emit('cancel');
}

// Expose for parent
defineExpose({
  formattedDuration,
});
</script>
