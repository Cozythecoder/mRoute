<template>
  <UModal v-model="isOpen">
    <div class="p-4 max-w-lg mx-auto">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-semibold text-lg">Create Commit</h3>
        <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" @click="close" />
      </div>

      <!-- Commit Message -->
      <div class="mb-4">
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Commit Message
        </label>
        <UTextarea
          v-model="message"
          placeholder="Enter commit message..."
          :rows="3"
          :maxrows="6"
          autoresize
          class="w-full"
          :disabled="generating"
        />
        <div class="flex justify-between mt-1">
          <p class="text-xs text-gray-500">
            {{ message.length }} characters
          </p>
          <UButton
            size="xs"
            color="primary"
            variant="soft"
            :loading="generating"
            :disabled="!canGenerate"
            icon="i-heroicons-sparkles"
            @click="generateMessage"
          >
            {{ generating ? 'Generating...' : 'AI Generate' }}
          </UButton>
        </div>
      </div>

      <!-- Files to Commit -->
      <div class="mb-4">
        <div class="flex items-center justify-between mb-2">
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Files to Commit ({{ selectedFiles.length }})
          </label>
          <div class="flex gap-1">
            <UButton size="xs" variant="ghost" @click="selectAll">All</UButton>
            <UButton size="xs" variant="ghost" @click="selectNone">None</UButton>
          </div>
        </div>

        <div class="max-h-48 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg divide-y divide-gray-200 dark:divide-gray-700">
          <!-- Staged -->
          <div
            v-for="file in stagedFiles"
            :key="file.path"
            class="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <UCheckbox v-model="selectedFiles" :value="file.path" />
            <UIcon :name="getStatusIcon(file.status)" :class="getStatusColor(file.status)" class="text-xs" />
            <span class="text-sm truncate flex-1">{{ file.path }}</span>
            <UBadge size="xs" color="success" variant="soft">staged</UBadge>
          </div>

          <!-- Unstaged -->
          <div
            v-for="file in unstagedFiles"
            :key="file.path"
            class="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <UCheckbox v-model="selectedFiles" :value="file.path" />
            <UIcon :name="getStatusIcon(file.status)" :class="getStatusColor(file.status)" class="text-xs" />
            <span class="text-sm truncate flex-1">{{ file.path }}</span>
            <UBadge size="xs" color="warning" variant="soft">modified</UBadge>
          </div>

          <!-- Untracked -->
          <div
            v-for="file in untrackedFiles"
            :key="file"
            class="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <UCheckbox v-model="selectedFiles" :value="file" />
            <UIcon name="i-heroicons-document" class="text-gray-400 text-xs" />
            <span class="text-sm text-gray-500 truncate flex-1">{{ file }}</span>
            <UBadge size="xs" color="neutral" variant="soft">untracked</UBadge>
          </div>
        </div>
      </div>

      <!-- Options -->
      <div class="mb-4 flex items-center gap-4">
        <UCheckbox v-model="amend" label="Amend last commit" />
        <UCheckbox v-model="noVerify" label="Skip hooks" />
      </div>

      <!-- Actions -->
      <div class="flex gap-2 justify-end">
        <UButton color="neutral" variant="ghost" @click="close">
          Cancel
        </UButton>
        <UButton
          color="primary"
          :loading="committing"
          :disabled="!canCommit"
          @click="commit"
        >
          <UIcon name="i-heroicons-check" class="mr-1" />
          {{ amend ? 'Amend Commit' : 'Commit' }}
        </UButton>
      </div>

      <!-- PR Creation Option -->
      <div v-if="status?.ahead === 0" class="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <UButton
          v-if="!showPrOptions"
          color="neutral"
          variant="soft"
          size="sm"
          block
          icon="i-heroicons-arrow-top-right-on-square"
          @click="showPrOptions = true"
        >
          Commit and Create PR
        </UButton>

        <div v-else class="space-y-3">
          <h4 class="font-medium text-sm">Pull Request</h4>
          <UInput v-model="prTitle" placeholder="PR Title" />
          <UTextarea v-model="prBody" placeholder="PR Description" :rows="3" />
          <div class="flex gap-2">
            <UButton color="primary" size="sm" :loading="creatingPr" @click="commitAndCreatePr">
              Commit & Create PR
            </UButton>
            <UButton color="neutral" size="sm" variant="ghost" @click="showPrOptions = false">
              Cancel
            </UButton>
          </div>
        </div>
      </div>
    </div>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

interface GitStatus {
  branch: string;
  staged: Array<{
    path: string;
    status: 'added' | 'modified' | 'deleted' | 'renamed';
    originalPath?: string;
  }>;
  unstaged: Array<{
    path: string;
    status: 'added' | 'modified' | 'deleted' | 'renamed';
    originalPath?: string;
  }>;
  untracked: string[];
  ahead: number;
}

interface Props {
  modelValue: boolean;
  status: GitStatus | null;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  commit: [options: { message: string; files?: string[]; generate?: boolean }];
  'commit-and-pr': [options: { message: string; files?: string[]; prTitle: string; prBody: string }];
}>();

const toast = useToast();

// State
const message = ref('');
const selectedFiles = ref<string[]>([]);
const amend = ref(false);
const noVerify = ref(false);
const generating = ref(false);
const committing = ref(false);
const creatingPr = ref(false);
const showPrOptions = ref(false);
const prTitle = ref('');
const prBody = ref('');

// Computed
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const stagedFiles = computed(() => props.status?.staged || []);
const unstagedFiles = computed(() => props.status?.unstaged || []);
const untrackedFiles = computed(() => props.status?.untracked || []);

const canGenerate = computed(() => {
  return (stagedFiles.value.length > 0 || unstagedFiles.value.length > 0 || untrackedFiles.value.length > 0) && !generating.value;
});

const canCommit = computed(() => {
  if (amend.value) return message.value.length > 0;
  return message.value.length > 0 && selectedFiles.value.length > 0;
});

// Methods
function selectAll() {
  selectedFiles.value = [
    ...stagedFiles.value.map(f => f.path),
    ...unstagedFiles.value.map(f => f.path),
    ...untrackedFiles.value,
  ];
}

function selectNone() {
  selectedFiles.value = [];
}

async function generateMessage() {
  generating.value = true;

  try {
    const response = await $fetch('/api/git/commit', {
      method: 'POST',
      body: {
        generate: true,
        files: selectedFiles.value,
      },
    }) as { success: boolean; message: string; error: string };

    if (response.success) {
      message.value = response.message;
      toast.add({ title: 'Generated', description: 'Commit message generated', color: 'success' });
    } else {
      throw new Error(response.error);
    }
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to generate message',
      color: 'error',
    });
  } finally {
    generating.value = false;
  }
}

function commit() {
  if (!canCommit.value) return;

  committing.value = true;

  emit('commit', {
    message: message.value,
    files: amend.value ? undefined : selectedFiles.value,
  });

  // Reset
  message.value = '';
  selectedFiles.value = [];
  amend.value = false;
  noVerify.value = false;
  committing.value = false;
  isOpen.value = false;
}

async function commitAndCreatePr() {
  if (!canCommit.value || !prTitle.value) return;

  creatingPr.value = true;

  try {
    // First commit
    const commitResponse = await $fetch('/api/git/commit', {
      method: 'POST',
      body: {
        message: message.value,
        files: selectedFiles.value,
      },
    }) as { success: boolean; error: string };

    if (!commitResponse.success) {
      throw new Error(commitResponse.error);
    }

    // Push
    await $fetch('/api/git/push', {
      method: 'POST',
      body: { setUpstream: true },
    });

    // Create PR
    const prResponse = await $fetch('/api/git/pr', {
      method: 'POST',
      body: {
        title: prTitle.value,
        body: prBody.value,
        draft: false,
      },
    }) as { success: boolean; url: string };

    if (prResponse.success) {
      toast.add({
        title: 'PR Ready',
        description: 'Open the URL to create your PR',
        color: 'success',
      });

      // Open PR URL
      window.open(prResponse.url, '_blank');
    }

    // Reset
    message.value = '';
    selectedFiles.value = [];
    prTitle.value = '';
    prBody.value = '';
    showPrOptions.value = false;
    isOpen.value = false;
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to create PR',
      color: 'error',
    });
  } finally {
    creatingPr.value = false;
  }
}

function close() {
  message.value = '';
  selectedFiles.value = [];
  amend.value = false;
  noVerify.value = false;
  showPrOptions.value = false;
  isOpen.value = false;
}

function getStatusIcon(status: string): string {
  switch (status) {
    case 'added': return 'i-heroicons-plus';
    case 'modified': return 'i-heroicons-pencil';
    case 'deleted': return 'i-heroicons-trash';
    case 'renamed': return 'i-heroicons-arrow-path';
    default: return 'i-heroicons-document';
  }
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'added': return 'text-green-500';
    case 'modified': return 'text-yellow-500';
    case 'deleted': return 'text-red-500';
    case 'renamed': return 'text-blue-500';
    default: return 'text-gray-400';
  }
}

// Auto-select staged files when opening
watch(() => props.modelValue, (open) => {
  if (open && props.status) {
    selectedFiles.value = props.status.staged.map(f => f.path);
  }
});
</script>
