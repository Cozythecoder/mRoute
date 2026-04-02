<template>
  <UModal v-model="isOpen">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="rounded-lg bg-amber-500/10 p-2">
              <UIcon name="i-heroicons-arrows-pointing-in" class="h-5 w-5 text-amber-500" />
            </div>
            <div>
              <h3 class="font-semibold">Session Compaction</h3>
              <p class="text-sm text-gray-500">Manage context window and memory</p>
            </div>
          </div>
          <UButton
            icon="i-heroicons-x-mark"
            variant="ghost"
            color="neutral"
            @click="close"
          />
        </div>
      </template>

      <div class="space-y-6">
        <!-- Strategy Selection -->
        <div>
          <label class="mb-2 block text-sm font-medium">Compaction Strategy</label>
          <USelectMenu
            v-model="selectedStrategy"
            :options="strategyOptions"
            placeholder="Select strategy"
            class="w-full"
          />
        </div>

        <!-- Strategy Details -->
        <div v-if="selectedStrategyInfo" class="rounded-lg bg-gray-800/50 p-4">
          <h4 class="mb-2 font-medium">{{ selectedStrategyInfo.name }}</h4>
          <p class="mb-3 text-sm text-gray-400">{{ selectedStrategyInfo.description }}</p>
          <div class="flex flex-wrap gap-2">
            <UBadge
              v-for="feature in selectedStrategyInfo.features"
              :key="feature"
              variant="soft"
              size="xs"
            >
              {{ feature }}
            </UBadge>
          </div>
        </div>

        <!-- Token Budget -->
        <div>
          <div class="mb-2 flex items-center justify-between">
            <label class="text-sm font-medium">Token Budget</label>
            <span class="text-sm text-gray-500">{{ tokenBudget.toLocaleString() }} tokens</span>
          </div>
          <URange v-model="tokenBudget" :min="1000" :max="128000" :step="1000" />
          <div class="mt-1 flex justify-between text-xs text-gray-500">
            <span>1K</span>
            <span>128K</span>
          </div>
        </div>

        <!-- Preserve Recent Messages -->
        <div>
          <div class="mb-2 flex items-center justify-between">
            <label class="text-sm font-medium">Preserve Recent Messages</label>
            <span class="text-sm text-gray-500">{{ preserveRecent }} messages</span>
          </div>
          <URange v-model="preserveRecent" :min="1" :max="20" :step="1" />
        </div>

        <!-- Options -->
        <div class="space-y-3">
          <UCheckbox v-model="stripImages" label="Strip images for PTL (Performance)" />
          <UCheckbox v-model="dryRun" label="Dry run (preview only)" />
        </div>

        <!-- Pre/Post Hooks -->
        <div class="space-y-3">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-bolt" class="h-4 w-4 text-yellow-500" />
            <span class="font-medium">Hooks</span>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UInput
              v-model="preCompactHook"
              placeholder="Pre-compact hook command"
              icon="i-heroicons-play"
            />
            <UInput
              v-model="postCompactHook"
              placeholder="Post-compact hook command"
              icon="i-heroicons-arrow-path"
            />
          </div>
        </div>

        <!-- Progress -->
        <div v-if="isCompacting" class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-sm">Compacting session...</span>
            <span class="text-sm font-medium">{{ progress }}%</span>
          </div>
          <UProgress :value="progress" />
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="close">Cancel</UButton>
          <UButton
            v-if="dryRun"
            color="warning"
            icon="i-heroicons-eye"
            :loading="isPreviewing"
            @click="previewCompaction"
          >
            Preview
          </UButton>
          <UButton
            color="warning"
            icon="i-heroicons-arrows-pointing-in"
            :loading="isCompacting"
            :disabled="isCompacting"
            @click="runCompaction"
          >
            {{ dryRun ? 'Preview & Compact' : 'Compact' }}
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
interface CompactStrategy {
  id: string;
  name: string;
  description: string;
  features: string[];
}

interface StrategiesResponse {
  strategies: CompactStrategy[];
  defaultStrategy: string;
}

interface StrategyOption extends CompactStrategy {
  label: string;
  value: string;
}

const props = defineProps<{
  modelValue: boolean;
  sessionId: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'preview': [data: unknown];
  'compact': [data: unknown];
}>();

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

const strategies = ref<StrategiesResponse | null>(null);

const selectedStrategy = ref('session-memory');
const tokenBudget = ref(32000);
const preserveRecent = ref(5);
const stripImages = ref(true);
const dryRun = ref(false);
const preCompactHook = ref('');
const postCompactHook = ref('');
const isCompacting = ref(false);
const isPreviewing = ref(false);
const progress = ref(0);

async function loadStrategies() {
  const response = await fetch('/api/compact/strategies');
  if (!response.ok) {
    throw new Error(`Failed to load compaction strategies: ${response.status}`);
  }
  const data = await response.json() as StrategiesResponse;
  strategies.value = data;
  if (data.defaultStrategy) {
    selectedStrategy.value = data.defaultStrategy;
  }
}

const strategyOptions = computed(() => {
  if (!strategies.value?.strategies) return [];
  return strategies.value.strategies.map((s: CompactStrategy) => ({
    ...s,
    label: s.name,
    value: s.id,
    description: s.description
  }));
});

const selectedStrategyInfo = computed(() => {
  return strategies.value?.strategies?.find((s: CompactStrategy) => s.id === selectedStrategy.value);
});

function close() {
  isOpen.value = false;
  resetForm();
}

function resetForm() {
  progress.value = 0;
  isCompacting.value = false;
  isPreviewing.value = false;
}

async function previewCompaction() {
  isPreviewing.value = true;

  try {
    const response = await fetch('/api/compact/preview', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        strategy: selectedStrategy.value,
        sessionId: props.sessionId,
        tokenBudget: tokenBudget.value,
        preserveRecent: preserveRecent.value,
        stripImages: stripImages.value
      })
    });
    if (!response.ok) {
      throw new Error(`Preview failed: ${response.status}`);
    }
    const preview = await response.json() as unknown;

    emit('preview', preview);
  } catch (error) {
    console.error('Preview failed:', error);
  } finally {
    isPreviewing.value = false;
  }
}

async function runCompaction() {
  isCompacting.value = true;
  progress.value = 0;

  // Simulate progress
  const progressInterval = setInterval(() => {
    if (progress.value < 90) {
      progress.value += Math.random() * 15;
    }
  }, 200);

  try {
    const response = await fetch('/api/compact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        strategy: selectedStrategy.value,
        sessionId: props.sessionId,
        tokenBudget: tokenBudget.value,
        preserveRecent: preserveRecent.value,
        stripImages: stripImages.value,
        hooks: {
          preCompact: preCompactHook.value ? [preCompactHook.value] : [],
          postCompact: postCompactHook.value ? [postCompactHook.value] : []
        }
      })
    });
    if (!response.ok) {
      throw new Error(`Compaction failed: ${response.status}`);
    }
    const result = await response.json() as unknown;

    progress.value = 100;
    emit('compact', result);

    // Close after brief delay to show completion
    setTimeout(() => {
      close();
    }, 1000);
  } catch (error) {
    console.error('Compaction failed:', error);
  } finally {
    clearInterval(progressInterval);
    isCompacting.value = false;
  }
}

onMounted(() => {
  loadStrategies().catch((error) => {
    console.error('Failed to load compaction strategies:', error);
  });
});
</script>
