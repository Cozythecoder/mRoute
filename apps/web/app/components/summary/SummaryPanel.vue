<template>
  <UCard :ui="{ body: '' }">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="rounded-lg bg-purple-500/10 p-2">
            <UIcon name="i-heroicons-document-text" class="h-5 w-5 text-purple-500" />
          </div>
          <div>
            <h3 class="font-semibold">Session Summary</h3>
            <p class="text-sm text-neutral-500">Overview of conversation context</p>
          </div>
        </div>
        <div class="flex gap-2">
          <UButton
            icon="i-heroicons-arrow-path"
            variant="ghost"
            color="neutral"
            :loading="isGenerating"
            @click="generateSummary"
          >
            Refresh
          </UButton>
          <UButton
            v-if="!isExpanded"
            icon="i-heroicons-chevron-down"
            variant="ghost"
            color="neutral"
            @click="isExpanded = true"
          />
          <UButton
            v-else
            icon="i-heroicons-chevron-up"
            variant="ghost"
            color="neutral"
            @click="isExpanded = false"
          />
        </div>
      </div>
    </template>

    <div class="p-4">
      <!-- Compact View -->
      <div v-if="!isExpanded" class="flex items-center gap-4 text-sm">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-chat-bubble-left-right" class="h-4 w-4 text-gray-500" />
          <span>{{ summary?.statistics.messageCount || 0 }} messages</span>
        </div>
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-document-text" class="h-4 w-4 text-gray-500" />
          <span>{{ summary?.statistics.tokenCount?.toLocaleString() || 0 }} tokens</span>
        </div>
        <div v-if="summary?.statistics.duration" class="flex items-center gap-2">
          <UIcon name="i-heroicons-clock" class="h-4 w-4 text-gray-500" />
          <span>{{ formatDuration(summary.statistics.duration) }}</span>
        </div>
      </div>

      <!-- Expanded View -->
      <div v-else-if="summary" class="space-y-6">
        <!-- Main Summary -->
        <div class="rounded-lg bg-purple-500/5 p-4">
          <p class="text-sm leading-relaxed">{{ summary.summary }}</p>
        </div>

        <!-- Key Points -->
        <div>
          <h4 class="mb-3 flex items-center gap-2 text-sm font-medium">
            <UIcon name="i-heroicons-key" class="h-4 w-4 text-yellow-500" />
            Key Points
          </h4>
          <ul class="space-y-2">
            <li
              v-for="(point, index) in summary.keyPoints"
              :key="index"
              class="flex items-start gap-3"
            >
              <div class="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-purple-500/20">
                <span class="text-xs font-medium text-purple-400">{{ index + 1 }}</span>
              </div>
              <span class="text-sm text-gray-300">{{ point }}</span>
            </li>
          </ul>
        </div>

        <!-- Actions (if any) -->
        <div v-if="summary.actions?.length">
          <h4 class="mb-3 flex items-center gap-2 text-sm font-medium">
            <UIcon name="i-heroicons-bolt" class="h-4 w-4 text-amber-500" />
            Suggested Actions
          </h4>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="(action, index) in summary.actions"
              :key="index"
              variant="soft"
              size="sm"
              @click="executeAction(action)"
            >
              {{ action }}
            </UButton>
          </div>
        </div>

        <!-- Metadata -->
        <div class="rounded-lg bg-gray-800/50 p-4">
          <div class="grid gap-4 sm:grid-cols-3">
            <div>
              <p class="text-xs text-gray-500">Type</p>
              <p class="text-sm font-medium capitalize">{{ summary.type }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">Generated</p>
              <p class="text-sm font-medium">{{ formatTime(summary.timestamp) }}</p>
            </div>
            <div>
              <p class="text-xs text-gray-500">Session ID</p>
              <p class="text-sm font-medium truncate">{{ summary.sessionId }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else class="py-8 text-center">
        <UIcon name="i-heroicons-document-text" class="mx-auto h-12 w-12 text-gray-600" />
        <p class="mt-2 text-gray-500">No summary available</p>
        <UButton
          class="mt-4"
          variant="soft"
          :loading="isGenerating"
          @click="generateSummary"
        >
          Generate Summary
        </UButton>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
interface SummaryResult {
  type: string;
  sessionId: string;
  timestamp: string;
  summary: string;
  keyPoints: string[];
  actions?: string[];
  statistics: {
    duration?: number;
    messageCount: number;
    tokenCount: number;
  };
}

const props = defineProps<{
  sessionId: string;
  type?: 'session' | 'away' | 'agent';
}>();

const isExpanded = ref(false);
const isGenerating = ref(false);
const summary = ref<SummaryResult | null>(null);

// Generate summary on mount
onMounted(() => {
  generateSummary();
});

async function generateSummary() {
  isGenerating.value = true;

  try {
    const result = await $fetch('/api/summary/generate', {
      method: 'POST',
      body: {
        type: props.type || 'session',
        sessionId: props.sessionId
      }
    });

    summary.value = result as SummaryResult;
  } catch (error) {
    console.error('Failed to generate summary:', error);
  } finally {
    isGenerating.value = false;
  }
}

function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  return `${minutes}m`;
}

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString();
}

function executeAction(action: string) {
  console.log('Executing action:', action);
  // Emit event or call API to execute action
}
</script>
