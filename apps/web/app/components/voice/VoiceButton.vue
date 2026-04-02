<!--
  VoiceButton.vue - Voice mode toggle button for mRoute Web
  Supports push-to-talk and continuous recording modes
-->
<template>
  <div class="relative">
    <!-- Main Voice Button -->
    <UTooltip
      :text="tooltipText"
      :disabled="isRecording"
    >
      <UButton
        :color="buttonColor"
        :variant="buttonVariant"
        :icon="buttonIcon"
        :loading="isInitializing"
        :disabled="!isEnabled || isInitializing"
        size="lg"
        class="rounded-full transition-all duration-300"
        :class="{
          'animate-pulse': isRecording && mode === 'continuous',
          'scale-110': isRecording,
          'opacity-50': !isEnabled && !isInitializing,
        }"
        @mousedown="handlePressStart"
        @mouseup="handlePressEnd"
        @mouseleave="handlePressCancel"
        @touchstart.prevent="handlePressStart"
        @touchend.prevent="handlePressEnd"
        @click="handleClick"
      >
        <span v-if="isRecording && mode === 'push-to-talk'" class="text-xs font-medium">
          Listening...
        </span>
        <span v-else-if="isRecording && mode === 'continuous'" class="text-xs font-medium">
          Recording
        </span>
        <span v-else-if="!isEnabled" class="text-xs">
          Voice Off
        </span>
      </UButton>
    </UTooltip>

    <!-- Mode Selector (when enabled) -->
    <UDropdown
      v-if="isEnabled && !isRecording"
      :items="modeItems"
      :popper="{ placement: 'bottom' }"
    >
      <UButton
        variant="ghost"
        color="neutral"
        size="xs"
        class="absolute -bottom-6 left-1/2 -translate-x-1/2"
        :icon="mode === 'push-to-talk' ? 'i-heroicons-hand-raised' : 'i-heroicons-microphone'"
      >
        {{ modeLabel }}
      </UButton>
    </UDropdown>

    <!-- OAuth Required Dialog -->
    <UModal v-model="showOAuthDialog">
      <UCard class="max-w-md">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-shield-check" class="h-5 w-5 text-amber-500" />
            <h3 class="font-semibold">OAuth Required</h3>
          </div>
        </template>

        <p class="text-sm text-neutral-600 dark:text-neutral-400">
          Voice mode requires OAuth authentication with Claude.ai. API keys are not supported for voice features.
        </p>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton
              variant="ghost"
              color="neutral"
              @click="showOAuthDialog = false"
            >
              Cancel
            </UButton>
            <UButton
              color="primary"
              @click="handleOAuthLogin"
            >
              Sign in with Claude.ai
            </UButton>
          </div>
        </template>
      </UCard>
    </UModal>

    <!-- Kill Switch Notice -->
    <UModal v-model="showKillSwitchDialog">
      <UCard class="max-w-md">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 text-amber-500" />
            <h3 class="font-semibold">Voice Mode Unavailable</h3>
          </div>
        </template>

        <p class="text-sm text-gray-600 dark:text-gray-400">
          Voice mode is temporarily disabled. Please try again later.
        </p>

        <template #footer>
          <UButton
            block
            @click="showKillSwitchDialog = false"
          >
            OK
          </UButton>
        </template>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
interface Props {
  mode?: 'push-to-talk' | 'continuous';
  disabled?: boolean;
}

interface Emits {
  (e: 'start', mode: 'push-to-talk' | 'continuous'): void;
  (e: 'stop'): void;
  (e: 'error', error: Error): void;
  (e: 'status-change', status: VoiceStatus): void;
}

const props = withDefaults(defineProps<Props>(), {
  mode: 'push-to-talk',
  disabled: false,
});

const emit = defineEmits<Emits>();

type VoiceStatus = 'idle' | 'recording' | 'processing' | 'error';

// State
const isEnabled = ref(false);
const hasOAuth = ref(false);
const killSwitchActive = ref(false);
const isRecording = ref(false);
const isInitializing = ref(false);
const status = ref<VoiceStatus>('idle');
const mode = ref(props.mode);
const showOAuthDialog = ref(false);
const showKillSwitchDialog = ref(false);

// Computed
const buttonColor = computed(() => {
  if (status.value === 'error') return 'error';
  if (isRecording.value) return 'warning';
  if (!isEnabled.value) return 'neutral';
  return 'primary';
});

const buttonVariant = computed(() => {
  if (isRecording.value) return 'solid';
  return 'soft';
});

const buttonIcon = computed(() => {
  if (status.value === 'error') return 'i-heroicons-exclamation-circle';
  if (isRecording.value) return 'i-heroicons-stop';
  if (!isEnabled.value) return 'i-heroicons-microphone-slash';
  return 'i-heroicons-microphone';
});

const tooltipText = computed(() => {
  if (!isEnabled.value && !hasOAuth.value) return 'Sign in with Claude.ai to use voice';
  if (!isEnabled.value && killSwitchActive.value) return 'Voice mode temporarily disabled';
  if (isRecording.value && mode.value === 'push-to-talk') return 'Release to stop';
  if (isRecording.value && mode.value === 'continuous') return 'Click to stop';
  if (mode.value === 'push-to-talk') return 'Hold to talk';
  return 'Click to start recording';
});

const modeLabel = computed(() => {
  return mode.value === 'push-to-talk' ? 'Push to Talk' : 'Continuous';
});

const modeItems = computed(() => [
  [{
    label: 'Push to Talk',
    icon: 'i-heroicons-hand-raised',
    click: () => setMode('push-to-talk'),
  }, {
    label: 'Continuous',
    icon: 'i-heroicons-microphone',
    click: () => setMode('continuous'),
  }],
]);

// Methods
function setMode(newMode: 'push-to-talk' | 'continuous') {
  mode.value = newMode;
}

function handleClick() {
  if (!isEnabled.value) {
    if (!hasOAuth.value) {
      showOAuthDialog.value = true;
    } else if (killSwitchActive.value) {
      showKillSwitchDialog.value = true;
    }
    return;
  }

  if (mode.value === 'continuous') {
    if (isRecording.value) {
      stopRecording();
    } else {
      startRecording();
    }
  }
}

function handlePressStart() {
  if (!isEnabled.value) return;
  if (mode.value === 'push-to-talk' && !isRecording.value) {
    startRecording();
  }
}

function handlePressEnd() {
  if (!isEnabled.value) return;
  if (mode.value === 'push-to-talk' && isRecording.value) {
    stopRecording();
  }
}

function handlePressCancel() {
  if (!isEnabled.value) return;
  if (mode.value === 'push-to-talk' && isRecording.value) {
    stopRecording();
  }
}

async function startRecording() {
  try {
    isRecording.value = true;
    status.value = 'recording';
    emit('start', mode.value);
    emit('status-change', status.value);
  } catch (error) {
    status.value = 'error';
    isRecording.value = false;
    emit('error', error instanceof Error ? error : new Error(String(error)));
    emit('status-change', status.value);
  }
}

async function stopRecording() {
  try {
    status.value = 'processing';
    isRecording.value = false;
    emit('stop');
    emit('status-change', status.value);

    // Reset to idle after processing
    setTimeout(() => {
      status.value = 'idle';
      emit('status-change', status.value);
    }, 500);
  } catch (error) {
    status.value = 'error';
    emit('error', error instanceof Error ? error : new Error(String(error)));
    emit('status-change', status.value);
  }
}

async function handleOAuthLogin() {
  showOAuthDialog.value = false;
  // Navigate to login or trigger OAuth flow
  await navigateTo('/api/auth/login?provider=anthropic');
}

// Check voice status on mount
async function checkVoiceStatus() {
  try {
    isInitializing.value = true;
    interface VoiceStatusResponse {
      enabled: boolean;
      hasOAuth: boolean;
      killSwitchActive: boolean;
    }
    const response = await $fetch<VoiceStatusResponse>('/api/voice/status');

    isEnabled.value = response.enabled;
    hasOAuth.value = response.hasOAuth;
    killSwitchActive.value = response.killSwitchActive;
  } catch (error) {
    console.error('Failed to check voice status:', error);
    isEnabled.value = false;
  } finally {
    isInitializing.value = false;
  }
}

// Lifecycle
onMounted(() => {
  checkVoiceStatus();
});

// Expose for parent
defineExpose({
  isRecording,
  isEnabled,
  status,
  mode,
  startRecording,
  stopRecording,
});
</script>
