<template>
  <UModal v-model="isOpen">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="rounded-lg bg-blue-500/10 p-2">
              <UIcon name="i-heroicons-eye" class="h-5 w-5 text-blue-500" />
            </div>
            <div>
              <h3 class="font-semibold">Compaction Preview</h3>
              <p class="text-sm text-gray-500">Before and after comparison</p>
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

      <div v-if="preview" class="space-y-6">
        <!-- Stats Comparison -->
        <div class="grid gap-4 sm:grid-cols-2">
          <!-- Before -->
          <div class="rounded-lg border border-gray-800 bg-gray-900/50 p-4">
            <div class="mb-3 flex items-center gap-2">
              <UIcon name="i-heroicons-clock" class="h-4 w-4 text-gray-500" />
              <span class="font-medium">Before</span>
            </div>
            <div class="space-y-2">
              <div class="flex justify-between text-sm">
                <span class="text-gray-500">Messages</span>
                <span class="font-medium">{{ preview.before.messageCount }}</span>
              </div>
              <div class="flex justify-between text-sm">
                <span class="text-gray-500">Tokens</span>
                <span class="font-medium">{{ preview.before.tokenCount.toLocaleString() }}</span>
              </div>
              <div class="flex justify-between text-sm">
                <span class="text-gray-500">Images</span>
                <span class="font-medium">{{ preview.before.imageCount }}</span>
              </div>
            </div>
          </div>

          <!-- After -->
          <div class="rounded-lg border border-green-800/50 bg-green-900/20 p-4">
            <div class="mb-3 flex items-center gap-2">
              <UIcon name="i-heroicons-check" class="h-4 w-4 text-green-500" />
              <span class="font-medium text-green-400">After</span>
            </div>
            <div class="space-y-2">
              <div class="flex justify-between text-sm">
                <span class="text-gray-500">Messages</span>
                <span class="font-medium">{{ preview.after.messageCount }}</span>
              </div>
              <div class="flex justify-between text-sm">
                <span class="text-gray-500">Tokens</span>
                <span class="font-medium text-green-400">{{ preview.after.tokenCount.toLocaleString() }}</span>
              </div>
              <div class="flex justify-between text-sm">
                <span class="text-gray-500">Images</span>
                <span class="font-medium">{{ preview.after.imageCount }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Savings -->
        <div class="rounded-lg bg-warning-500/10 p-4">
          <div class="flex items-center gap-4">
            <div class="rounded-full bg-warning-500/20 p-3">
              <UIcon name="i-heroicons-currency-dollar" class="h-6 w-6 text-warning-500" />
            </div>
            <div class="flex-1">
              <div class="flex items-baseline gap-2">
                <span class="text-2xl font-bold text-warning-400">{{ preview.savings.percentage }}%</span>
                <span class="text-gray-400">reduction</span>
              </div>
              <p class="text-sm text-gray-500">
                Saving {{ preview.savings.tokens.toLocaleString() }} tokens
              </p>
            </div>
          </div>
        </div>

        <!-- Operations -->
        <div>
          <h4 class="mb-3 font-medium">Operations to be performed</h4>
          <ul class="space-y-2">
            <li
              v-for="(op, index) in preview.operations"
              :key="index"
              class="flex items-start gap-3"
            >
              <div class="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500/20">
                <UIcon name="i-heroicons-check" class="h-3 w-3 text-blue-500" />
              </div>
              <span class="text-sm text-gray-300">{{ op }}</span>
            </li>
          </ul>
        </div>

        <!-- Visual Comparison -->
        <div>
          <h4 class="mb-3 font-medium">Context Window</h4>
          <div class="space-y-3">
            <div>
              <div class="mb-1 flex justify-between text-xs">
                <span>Before</span>
                <span>{{ preview.before.tokenCount.toLocaleString() }} tokens</span>
              </div>
              <div class="h-4 w-full rounded-full bg-gray-800">
                <div class="h-full rounded-full bg-gray-600" style="width: 100%"></div>
              </div>
            </div>
            <div>
              <div class="mb-1 flex justify-between text-xs">
                <span class="text-green-400">After</span>
                <span class="text-green-400">{{ preview.after.tokenCount.toLocaleString() }} tokens</span>
              </div>
              <div class="h-4 w-full rounded-full bg-gray-800">
                <div
                  class="h-full rounded-full bg-green-500"
                  :style="{ width: `${(preview.after.tokenCount / preview.before.tokenCount) * 100}%` }"
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-3">
          <UButton variant="ghost" @click="close">Close</UButton>
          <UButton
            v-if="onConfirm"
            color="warning"
            icon="i-heroicons-arrows-pointing-in"
            @click="confirm"
          >
            Apply Compaction
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
interface CompactPreview {
  before: {
    tokenCount: number;
    messageCount: number;
    imageCount: number;
  };
  after: {
    tokenCount: number;
    messageCount: number;
    imageCount: number;
  };
  savings: {
    tokens: number;
    percentage: number;
  };
  operations: string[];
}

const props = defineProps<{
  modelValue: boolean;
  preview: CompactPreview | null;
  onConfirm?: () => void;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

function close() {
  isOpen.value = false;
}

function confirm() {
  props.onConfirm?.();
  close();
}
</script>
