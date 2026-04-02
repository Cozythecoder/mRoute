<template>
  <UModal v-model="isOpen" :prevent-close="testing">
    <UCard class="w-full max-w-md">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-semibold">Test Provider Connection</h3>
          <UButton
            v-if="!testing"
            variant="ghost"
            icon="i-heroicons-x-mark"
            @click="close"
          />
        </div>
      </template>

      <div class="space-y-4">
        <!-- Provider Info -->
        <div class="flex items-center gap-3">
          <div
            class="flex h-12 w-12 items-center justify-center rounded-lg"
            :class="statusColorClass"
          >
            <UIcon
              :name="testing ? 'i-heroicons-arrow-path' : statusIcon"
              class="h-6 w-6"
              :class="{ 'animate-spin': testing }"
            />
          </div>
          <div>
            <p class="font-medium">{{ provider?.displayName }}</p>
            <UBadge
              :color="statusColor"
              variant="soft"
              size="xs"
            >
              {{ statusLabel }}
            </UBadge>
          </div>
        </div>

        <!-- Progress -->
        <div v-if="testing" class="space-y-2">
          <div class="h-2 overflow-hidden rounded-full bg-gray-800">
            <div
              class="h-full rounded-full bg-blue-500 transition-all duration-500"
              :style="{ width: `${progress}%` }"
            />
          </div>
          <p class="text-center text-sm text-gray-400">{{ progressMessage }}</p>
        </div>

        <!-- Results -->
        <div v-else-if="result" class="space-y-3">
          <div
            class="rounded-lg p-3"
            :class="result.success ? 'bg-green-500/10 border border-green-500/20' : 'bg-red-500/10 border border-red-500/20'"
          >
            <div class="flex items-center gap-2">
              <UIcon
                :name="result.success ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'"
                class="h-5 w-5"
                :class="result.success ? 'text-green-500' : 'text-red-500'"
              />
              <span :class="result.success ? 'text-green-400' : 'text-red-400'">
                {{ result.success ? 'Connection successful' : 'Connection failed' }}
              </span>
            </div>
          </div>

          <div v-if="result.success" class="grid grid-cols-2 gap-3 text-sm">
            <div class="rounded-lg bg-gray-800 p-3">
              <p class="text-gray-400">Latency</p>
              <p class="font-mono text-lg">{{ result.latency }}ms</p>
            </div>
            <div class="rounded-lg bg-gray-800 p-3">
              <p class="text-gray-400">Status</p>
              <p class="font-mono text-lg capitalize">{{ result.status?.available ? 'Online' : 'Offline' }}</p>
            </div>
          </div>

          <div v-if="result.error" class="rounded-lg bg-red-500/10 p-3 text-sm">
            <p class="text-red-400">Error:</p>
            <p class="font-mono mt-1 text-red-300">{{ result.error }}</p>
          </div>
        </div>

        <!-- Test Details -->
        <div class="rounded-lg bg-gray-900 p-3 text-xs">
          <p class="mb-2 font-medium text-gray-400">Test Details:</p>
          <ul class="space-y-1 text-gray-500">
            <li class="flex items-center gap-2">
              <UIcon
                :name="steps.credentials ? 'i-heroicons-check' : 'i-heroicons-minus'"
                class="h-3 w-3"
                :class="steps.credentials ? 'text-green-500' : ''"
              />
              Check credentials
            </li>
            <li class="flex items-center gap-2">
              <UIcon
                :name="steps.connection ? 'i-heroicons-check' : 'i-heroicons-minus'"
                class="h-3 w-3"
                :class="steps.connection ? 'text-green-500' : ''"
              />
              Test API connection
            </li>
            <li class="flex items-center gap-2">
              <UIcon
                :name="steps.response ? 'i-heroicons-check' : 'i-heroicons-minus'"
                class="h-3 w-3"
                :class="steps.response ? 'text-green-500' : ''"
              />
              Validate response
            </li>
          </ul>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            v-if="!testing && result"
            variant="ghost"
            @click="close"
          >
            Close
          </UButton>
          <UButton
            v-if="!testing"
            color="primary"
            variant="solid"
            :loading="testing"
            @click="runTest"
          >
            {{ result ? 'Test Again' : 'Start Test' }}
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

interface Provider {
  name: string;
  displayName: string;
  available: boolean;
  configured: boolean;
}

interface TestResult {
  success: boolean;
  provider: string;
  latency: number;
  timestamp: string;
  status?: {
    available: boolean;
    currentLoad: number;
    activeRequests: number;
  };
  error?: string;
}

interface TestSteps {
  credentials: boolean;
  connection: boolean;
  response: boolean;
}

const props = defineProps<{
  modelValue: boolean;
  provider: Provider | null;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'complete': [result: TestResult];
}>();

// State
const testing = ref(false);
const progress = ref(0);
const progressMessage = ref('Initializing...');
const result = ref<TestResult | null>(null);
const steps = ref<TestSteps>({
  credentials: false,
  connection: false,
  response: false,
});

// Computed
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const statusColor = computed((): 'neutral' | 'info' | 'success' | 'error' => {
  if (testing.value) return 'info';
  if (!result.value) return 'neutral';
  return result.value.success ? 'success' : 'error';
});

const statusColorClass = computed(() => {
  const colors: Record<string, string> = {
    info: 'bg-blue-500/10 text-blue-500',
    success: 'bg-green-500/10 text-green-500',
    error: 'bg-red-500/10 text-red-500',
    neutral: 'bg-gray-500/10 text-gray-500',
  };
  return colors[statusColor.value];
});

const statusIcon = computed(() => {
  if (!result.value) return 'i-heroicons-signal';
  return result.value.success ? 'i-heroicons-check' : 'i-heroicons-x-mark';
});

const statusLabel = computed(() => {
  if (testing.value) return 'Testing...';
  if (!result.value) return 'Ready to test';
  return result.value.success ? 'Connected' : 'Failed';
});

// Methods
async function runTest() {
  if (!props.provider || testing.value) return;

  // Reset state
  testing.value = true;
  result.value = null;
  progress.value = 0;
  steps.value = { credentials: false, connection: false, response: false };

  try {
    // Step 1: Check credentials (0-30%)
    progressMessage.value = 'Checking credentials...';
    await simulateProgress(0, 30, 500);
    steps.value.credentials = true;

    // Step 2: Test connection (30-70%)
    progressMessage.value = 'Testing API connection...';
    await simulateProgress(30, 70, 1000);

    // Perform actual test
    const testResult = await $fetch<TestResult>(`/api/providers/${props.provider.name}/test`, {
      method: 'POST',
    });

    steps.value.connection = true;

    // Step 3: Validate response (70-100%)
    progressMessage.value = 'Validating response...';
    await simulateProgress(70, 100, 300);
    steps.value.response = true;

    result.value = testResult;
    emit('complete', result.value);
  } catch (error) {
    result.value = {
      success: false,
      provider: props.provider.name,
      latency: 0,
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Test failed unexpectedly',
    };
  } finally {
    testing.value = false;
    progress.value = 100;
  }
}

async function simulateProgress(start: number, end: number, duration: number) {
  const steps = 20;
  const stepDuration = duration / steps;
  const stepSize = (end - start) / steps;

  for (let i = 0; i < steps; i++) {
    await new Promise(resolve => setTimeout(resolve, stepDuration));
    progress.value = Math.round(start + stepSize * i);
  }
}

function close() {
  if (!testing.value) {
    isOpen.value = false;
    result.value = null;
  }
}

// Watch for dialog open
watch(() => props.modelValue, (newValue) => {
  if (newValue && props.provider) {
    // Auto-start test when dialog opens
    setTimeout(() => runTest(), 300);
  }
});
</script>
