<template>
  <UModal v-model="isOpen" prevent-close>
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 p-2">
              <UIcon name="i-heroicons-sparkles" class="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 class="font-semibold">While You Were Away</h3>
              <p class="text-sm text-neutral-500">Session recap since your last activity</p>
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

      <div v-if="summary" class="space-y-6">
        <!-- Header Stats -->
        <div class="grid gap-4 sm:grid-cols-3">
          <div class="rounded-lg bg-blue-500/10 p-4 text-center">
            <UIcon name="i-heroicons-chat-bubble-left-right" class="mx-auto h-6 w-6 text-blue-500" />
            <p class="mt-2 text-2xl font-bold">{{ summary.statistics.messageCount }}</p>
            <p class="text-xs text-gray-500">Messages</p>
          </div>
          <div class="rounded-lg bg-purple-500/10 p-4 text-center">
            <UIcon name="i-heroicons-document-text" class="mx-auto h-6 w-6 text-purple-500" />
            <p class="mt-2 text-2xl font-bold">{{ summary.statistics.tokenCount.toLocaleString() }}</p>
            <p class="text-xs text-gray-500">Tokens</p>
          </div>
          <div class="rounded-lg bg-green-500/10 p-4 text-center">
            <UIcon name="i-heroicons-check-circle" class="mx-auto h-6 w-6 text-green-500" />
            <p class="mt-2 text-2xl font-bold">{{ summary.keyPoints.length }}</p>
            <p class="text-xs text-gray-500">Key Events</p>
          </div>
        </div>

        <!-- Summary Text -->
        <div class="rounded-lg bg-gray-800/50 p-4">
          <p class="text-sm leading-relaxed">{{ summary.summary }}</p>
        </div>

        <!-- Key Points Timeline -->
        <div>
          <h4 class="mb-4 flex items-center gap-2 font-medium">
            <UIcon name="i-heroicons-clock" class="h-4 w-4" />
            What Happened
          </h4>
          <div class="space-y-3">
            <div
              v-for="(point, index) in summary.keyPoints"
              :key="index"
              class="flex gap-4"
            >
              <div class="flex flex-col items-center">
                <div class="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/20">
                  <UIcon name="i-heroicons-check" class="h-4 w-4 text-blue-500" />
                </div>
                <div v-if="index < summary.keyPoints.length - 1" class="mt-2 h-full w-px bg-gray-700"></div>
              </div>
              <div class="flex-1 pb-4">
                <p class="text-sm text-gray-300">{{ point }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Quick Actions -->
        <div class="rounded-lg border border-gray-800 p-4">
          <h4 class="mb-3 text-sm font-medium">Quick Actions</h4>
          <div class="flex flex-wrap gap-2">
            <UButton
              size="sm"
              variant="soft"
              icon="i-heroicons-arrows-pointing-in"
              @click="compactSession"
            >
              Compact Session
            </UButton>
            <UButton
              size="sm"
              variant="soft"
              icon="i-heroicons-eye"
              @click="viewFullSummary"
            >
              View Full Summary
            </UButton>
            <UButton
              size="sm"
              variant="soft"
              icon="i-heroicons-arrow-uturn-left"
              @click="resumeSession"
            >
              Resume Session
            </UButton>
          </div>
        </div>
      </div>

      <!-- Loading State -->
      <div v-else class="py-12 text-center">
        <UIcon name="i-heroicons-arrow-path" class="mx-auto h-8 w-8 animate-spin text-gray-500" />
        <p class="mt-4 text-gray-500">Generating away summary...</p>
      </div>

      <template #footer>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="close">Dismiss</UButton>
          <UButton
            color="primary"
            icon="i-heroicons-play"
            @click="resumeSession"
          >
            Resume Session
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
interface AwaySummary {
  type: 'away';
  sessionId: string;
  timestamp: string;
  summary: string;
  keyPoints: string[];
  statistics: {
    messageCount: number;
    tokenCount: number;
  };
}

const props = defineProps<{
  modelValue: boolean;
  sessionId: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'compact': [];
  'resume': [];
  'viewSummary': [];
}>();

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

const summary = ref<AwaySummary | null>(null);

// Fetch away summary when opened
watch(isOpen, async (open) => {
  if (open) {
    await fetchAwaySummary();
  }
});

async function fetchAwaySummary() {
  try {
    const result = await $fetch('/api/summary/generate', {
      method: 'POST',
      body: {
        type: 'away',
        sessionId: props.sessionId
      }
    });

    summary.value = result as AwaySummary;
  } catch (error) {
    console.error('Failed to fetch away summary:', error);
  }
}

function close() {
  isOpen.value = false;
}

function compactSession() {
  emit('compact');
  close();
}

function viewFullSummary() {
  emit('viewSummary');
  close();
}

function resumeSession() {
  emit('resume');
  close();
}
</script>
