<!--
  VoiceWaveform.vue - Audio waveform visualization for mRoute Web Voice Mode
  Shows real-time audio levels and voice activity detection
-->
<template>
  <div class="voice-waveform">
    <!-- Canvas for waveform visualization -->
    <canvas
      ref="canvasRef"
      class="w-full rounded-lg"
      :class="{
        'opacity-50': !isActive,
        'opacity-100': isActive,
      }"
      :style="{ height: `${height}px` }"
    />

    <!-- Status overlay -->
    <div
      v-if="showStatus"
      class="absolute inset-0 flex items-center justify-center pointer-events-none"
    >
      <div class="flex items-center gap-2 px-3 py-1 rounded-full bg-black/50 text-white text-sm">
        <UIcon
          :name="statusIcon"
          class="h-4 w-4"
          :class="{ 'animate-pulse': isRecording }"
        />
        <span>{{ statusText }}</span>
      </div>
    </div>

    <!-- VAD indicator -->
    <div
      v-if="vadEnabled && isActive"
      class="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
      :class="vadIndicatorClass"
    >
      <UIcon
        :name="isSpeaking ? 'i-heroicons-speaker-wave' : 'i-heroicons-speaker-x-mark'"
        class="h-3 w-3"
      />
      {{ isSpeaking ? 'Speaking' : 'Silent' }}
    </div>

    <!-- Level meter (vertical bar) -->
    <div
      v-if="showLevelMeter && isActive"
      class="absolute left-2 top-2 bottom-2 w-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden"
    >
      <div
        class="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-green-500 via-yellow-500 to-red-500 transition-all duration-75"
        :style="{ height: `${audioLevel * 100}%` }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  isActive?: boolean;
  isRecording?: boolean;
  audioLevel?: number; // 0-1
  isSpeaking?: boolean;
  vadEnabled?: boolean;
  width?: number;
  height?: number;
  barCount?: number;
  showStatus?: boolean;
  showLevelMeter?: boolean;
  status?: 'idle' | 'recording' | 'processing' | 'error';
}

const props = withDefaults(defineProps<Props>(), {
  isActive: false,
  isRecording: false,
  audioLevel: 0,
  isSpeaking: false,
  vadEnabled: true,
  width: 300,
  height: 60,
  barCount: 50,
  showStatus: true,
  showLevelMeter: true,
  status: 'idle',
});

// Refs
const canvasRef = ref<HTMLCanvasElement | null>(null);
const animationId = ref<number | null>(null);

// Audio data history for visualization
const audioHistory = ref<number[]>([]);
const maxHistory = 100;

// Computed
const statusText = computed(() => {
  switch (props.status) {
    case 'recording':
      return 'Recording...';
    case 'processing':
      return 'Processing...';
    case 'error':
      return 'Error';
    default:
      return props.isActive ? 'Ready' : 'Inactive';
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
      return props.isActive ? 'i-heroicons-check-circle' : 'i-heroicons-pause-circle';
  }
});

const vadIndicatorClass = computed(() => {
  if (props.isSpeaking) {
    return 'bg-green-500/20 text-green-700 dark:text-green-300';
  }
  return 'bg-gray-500/20 text-gray-700 dark:text-gray-300';
});

// Waveform animation
function drawWaveform() {
  const canvas = canvasRef.value;
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Set canvas size
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const width = rect.width;
  const height = rect.height;
  const centerY = height / 2;

  // Clear canvas
  ctx.clearRect(0, 0, width, height);

  // Draw background
  ctx.fillStyle = props.isRecording
    ? 'rgba(245, 158, 11, 0.1)' // Amber for recording
    : 'rgba(107, 114, 128, 0.1)'; // Gray for idle
  ctx.fillRect(0, 0, width, height);

  // Update audio history
  const targetLevel = props.isActive ? props.audioLevel : 0;
  audioHistory.value.push(targetLevel);
  if (audioHistory.value.length > maxHistory) {
    audioHistory.value.shift();
  }

  // Draw waveform bars
  const barWidth = width / props.barCount;
  const gap = 1;

  for (let i = 0; i < props.barCount; i++) {
    const historyIndex = Math.floor((i / props.barCount) * audioHistory.value.length);
    const level = audioHistory.value[historyIndex] || 0;

    // Smooth the level
    const smoothedLevel = level * 0.7 + 0.1;

    const barHeight = Math.max(2, smoothedLevel * (height - 10));
    const x = i * barWidth + gap;
    const y = centerY - barHeight / 2;

    // Color based on level and state
    if (props.status === 'error') {
      ctx.fillStyle = 'rgb(239, 68, 68)'; // Red
    } else if (props.isRecording) {
      // Gradient from amber to red based on level
      const intensity = Math.min(1, level * 2);
      ctx.fillStyle = `rgb(${245 + intensity * 10}, ${158 - intensity * 50}, ${11 + intensity * 100})`;
    } else if (props.isSpeaking) {
      ctx.fillStyle = 'rgb(34, 197, 94)'; // Green for voice activity
    } else {
      ctx.fillStyle = 'rgb(156, 163, 175)'; // Gray
    }

    // Draw rounded bar
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth - gap * 2, barHeight, 2);
    ctx.fill();
  }

  // Draw center line
  ctx.strokeStyle = props.isRecording
    ? 'rgba(245, 158, 11, 0.3)'
    : 'rgba(107, 114, 128, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, centerY);
  ctx.lineTo(width, centerY);
  ctx.stroke();

  // Animation loop
  animationId.value = requestAnimationFrame(drawWaveform);
}

// Add some noise to simulate audio when recording
function simulateAudioInput() {
  if (!props.isRecording || !props.isActive) return;

  // Simulate varying audio levels
  const baseLevel = props.isSpeaking ? 0.6 : 0.1;
  const noise = Math.random() * 0.3;
  const simulatedLevel = Math.min(1, baseLevel + noise);

  // Update parent via event (in real implementation, this would come from microphone)
  // emit('update:audioLevel', simulatedLevel);
}

// Lifecycle
onMounted(() => {
  // Initialize audio history
  audioHistory.value = new Array(maxHistory).fill(0);

  // Start animation
  drawWaveform();

  // Start simulation if in demo mode
  if (props.isRecording) {
    const interval = setInterval(simulateAudioInput, 50);
    onUnmounted(() => clearInterval(interval));
  }
});

onUnmounted(() => {
  if (animationId.value) {
    cancelAnimationFrame(animationId.value);
  }
});

// Watch for state changes
watch(() => props.isActive, (newVal) => {
  if (!newVal) {
    audioHistory.value.fill(0);
  }
});

// Expose for parent
defineExpose({
  canvas: canvasRef,
  clear: () => {
    audioHistory.value.fill(0);
  },
});
</script>

<style scoped>
.voice-waveform {
  position: relative;
}
</style>
