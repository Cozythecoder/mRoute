<template>
  <div class="git-panel h-full flex flex-col bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
    <!-- Header -->
    <div class="flex items-center justify-between p-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
      <div class="flex items-center gap-2">
        <UIcon name="i-heroicons-code-branch" class="text-purple-500 text-lg" />
        <span class="font-semibold">Git</span>
        <UBadge
          v-if="status?.branch"
          size="xs"
          :color="status.clean ? 'success' : 'warning'"
        >
          {{ status.branch }}
        </UBadge>
      </div>
      <div class="flex items-center gap-1">
        <UButton
          v-if="status?.ahead"
          icon="i-heroicons-arrow-up"
          size="xs"
          color="primary"
          variant="ghost"
          :title="`${status.ahead} commits ahead`"
          @click="push"
        >
          {{ status.ahead }}
        </UButton>
        <UButton
          v-if="status?.behind"
          icon="i-heroicons-arrow-down"
          size="xs"
          color="warning"
          variant="ghost"
          :title="`${status.behind} commits behind`"
          @click="pull"
        >
          {{ status.behind }}
        </UButton>
        <UButton
          v-if="status?.stashed"
          icon="i-heroicons-archive-box"
          size="xs"
          color="secondary"
          variant="ghost"
          :title="`${status.stashed} stashed`"
          @click="showStash = true"
        >
          {{ status.stashed }}
        </UButton>
        <UButton
          icon="i-heroicons-arrow-path"
          size="xs"
          variant="ghost"
          :loading="loading"
          @click="refresh"
        />
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-auto">
      <!-- Loading -->
      <div v-if="loading && !status" class="flex items-center justify-center h-32">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-2xl text-gray-400" />
      </div>

      <!-- Not a git repo -->
      <div v-else-if="error && !status" class="p-4 text-center">
        <UIcon name="i-heroicons-exclamation-triangle" class="text-3xl text-gray-400 mb-2" />
        <p class="text-sm text-gray-500">{{ error }}</p>
      </div>

      <!-- Clean repo -->
      <div v-else-if="status?.clean" class="p-4 text-center">
        <UIcon name="i-heroicons-check-circle" class="text-3xl text-green-500 mb-2" />
        <p class="text-sm text-gray-500">Working tree clean</p>
        <p v-if="status?.ahead" class="text-xs text-blue-500 mt-1">
          {{ status.ahead }} commits ahead - ready to push
        </p>
      </div>

      <!-- Changes -->
      <div v-else-if="status" class="divide-y divide-gray-200 dark:divide-gray-700">
        <!-- Staged -->
        <div v-if="status.staged.length > 0" class="p-2">
          <div class="flex items-center gap-2 mb-1 px-2">
            <UIcon name="i-heroicons-plus-circle" class="text-green-500 text-xs" />
            <span class="text-xs font-medium text-gray-500 uppercase tracking-wide">Staged</span>
            <span class="text-xs text-gray-400">({{ status.staged.length }})</span>
          </div>
          <div class="space-y-0.5">
            <div
              v-for="file in status.staged"
              :key="file.path"
              class="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer group"
              @click="viewDiff(file.path, true)"
            >
              <UIcon :name="getStatusIcon(file.status)" :class="getStatusColor(file.status)" class="text-xs" />
              <span class="text-sm truncate flex-1">{{ file.path }}</span>
              <UButton
                icon="i-heroicons-minus"
                size="xs"
                color="neutral"
                variant="ghost"
                class="opacity-0 group-hover:opacity-100"
                @click.stop="unstage(file.path)"
              />
            </div>
          </div>
        </div>

        <!-- Unstaged -->
        <div v-if="status.unstaged.length > 0" class="p-2">
          <div class="flex items-center gap-2 mb-1 px-2">
            <UIcon name="i-heroicons-pencil-square" class="text-yellow-500 text-xs" />
            <span class="text-xs font-medium text-gray-500 uppercase tracking-wide">Changes</span>
            <span class="text-xs text-gray-400">({{ status.unstaged.length }})</span>
          </div>
          <div class="space-y-0.5">
            <div
              v-for="file in status.unstaged"
              :key="file.path"
              class="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer group"
              @click="viewDiff(file.path, false)"
            >
              <UIcon :name="getStatusIcon(file.status)" :class="getStatusColor(file.status)" class="text-xs" />
              <span class="text-sm truncate flex-1">{{ file.path }}</span>
              <UButton
                icon="i-heroicons-plus"
                size="xs"
                color="neutral"
                variant="ghost"
                class="opacity-0 group-hover:opacity-100"
                @click.stop="stage(file.path)"
              />
              <UButton
                icon="i-heroicons-arrow-uturn-left"
                size="xs"
                color="neutral"
                variant="ghost"
                class="opacity-0 group-hover:opacity-100"
                @click.stop="discard(file.path)"
              />
            </div>
          </div>
        </div>

        <!-- Untracked -->
        <div v-if="status.untracked.length > 0" class="p-2">
          <div class="flex items-center gap-2 mb-1 px-2">
            <UIcon name="i-heroicons-question-mark-circle" class="text-gray-400 text-xs" />
            <span class="text-xs font-medium text-gray-500 uppercase tracking-wide">Untracked</span>
            <span class="text-xs text-gray-400">({{ status.untracked.length }})</span>
          </div>
          <div class="space-y-0.5">
            <div
              v-for="file in status.untracked"
              :key="file"
              class="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer group"
            >
              <UIcon name="i-heroicons-document" class="text-gray-400 text-xs" />
              <span class="text-sm text-gray-500 truncate flex-1">{{ file }}</span>
              <UButton
                icon="i-heroicons-plus"
                size="xs"
                color="neutral"
                variant="ghost"
                class="opacity-0 group-hover:opacity-100"
                @click.stop="stage(file)"
              />
            </div>
          </div>
        </div>

        <!-- Conflicted -->
        <div v-if="status.conflicted.length > 0" class="p-2">
          <div class="flex items-center gap-2 mb-1 px-2">
            <UIcon name="i-heroicons-exclamation-triangle" class="text-red-500 text-xs" />
            <span class="text-xs font-medium text-red-500 uppercase tracking-wide">Conflicted</span>
            <span class="text-xs text-gray-400">({{ status.conflicted.length }})</span>
          </div>
          <div class="space-y-0.5">
            <div
              v-for="file in status.conflicted"
              :key="file"
              class="flex items-center gap-2 px-2 py-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20 cursor-pointer"
            >
              <UIcon name="i-heroicons-exclamation-circle" class="text-red-500 text-xs" />
              <span class="text-sm text-red-600 dark:text-red-400 truncate flex-1">{{ file }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Action Bar -->
    <div v-if="status && !status.clean" class="p-2 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
      <div class="flex gap-2">
        <UButton
          color="primary"
          size="sm"
          class="flex-1"
          :disabled="status.staged.length === 0"
          @click="showCommitDialog = true"
        >
          <UIcon name="i-heroicons-check" class="mr-1" />
          Commit
        </UButton>
        <UButton
          v-if="status.unstaged.length > 0 || status.untracked.length > 0"
          color="neutral"
          size="sm"
          @click="stageAll"
        >
          Stage All
        </UButton>
        <UButton
          v-if="status.unstaged.length > 0 || status.untracked.length > 0"
          color="neutral"
          size="sm"
          variant="ghost"
          @click="stash"
        >
          <UIcon name="i-heroicons-archive-box" />
        </UButton>
      </div>
    </div>

    <!-- Commit Dialog -->
    <GitCommitDialog
      v-model="showCommitDialog"
      :status="status"
      @commit="handleCommit"
      @close="showCommitDialog = false"
    />

    <!-- Diff Dialog -->
    <UModal v-model="showDiffDialog">
      <div class="p-4 max-w-4xl mx-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-semibold">{{ selectedFile }}</h3>
          <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" @click="showDiffDialog = false" />
        </div>
        <GitDiffViewer
          v-if="selectedDiff"
          :diff="selectedDiff.diff"
          :filename="selectedFile"
          :stats="{ additions: selectedDiff.additions, deletions: selectedDiff.deletions }"
        />
      </div>
    </UModal>

    <!-- Branch Selector -->
    <GitBranchSelector
      v-model="showBranchSelector"
      @switch="handleBranchSwitch"
      @close="showBranchSelector = false"
    />

    <!-- Stash Manager -->
    <UModal v-model="showStash">
      <div class="p-4 max-w-lg mx-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-semibold">Stashes</h3>
          <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" @click="showStash = false" />
        </div>
        <div v-if="stashes.length === 0" class="text-center py-4 text-gray-500">
          No stashes
        </div>
        <div v-else class="space-y-2">
          <div
            v-for="stash in stashes"
            :key="stash.index"
            class="flex items-center justify-between p-2 rounded border border-gray-200 dark:border-gray-700"
          >
            <div>
              <span class="font-mono text-xs text-gray-400" v-pre>stash@{{{ stash.index }}}</span>
              <p class="text-sm">{{ stash.message }}</p>
              <p class="text-xs text-gray-500">{{ stash.date }}</p>
            </div>
            <div class="flex gap-1">
              <UButton size="xs" color="neutral" @click="applyStash(stash.index)">Apply</UButton>
              <UButton size="xs" color="error" variant="ghost" @click="dropStash(stash.index)">Drop</UButton>
            </div>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Toast -->
    <UNotifications />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import GitCommitDialog from './GitCommitDialog.vue';
import GitDiffViewer from './GitDiffViewer.vue';
import GitBranchSelector from './GitBranchSelector.vue';

interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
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
  conflicted: string[];
  stashed: number;
  clean: boolean;
}

interface GitDiff {
  path: string;
  status: string;
  additions: number;
  deletions: number;
  diff: string;
}

interface GitStash {
  index: number;
  message: string;
  branch: string;
  date: string;
}

// State
const loading = ref(false);
const status = ref<GitStatus | null>(null);
const error = ref('');
const showCommitDialog = ref(false);
const showDiffDialog = ref(false);
const showBranchSelector = ref(false);
const showStash = ref(false);
const stashes = ref<GitStash[]>([]);
const selectedFile = ref('');
const selectedDiff = ref<GitDiff | null>(null);

const toast = useToast();

// Methods
async function fetchStatus() {
  loading.value = true;
  error.value = '';

  try {
    const response = await $fetch('/api/git/status') as { success: boolean; status: GitStatus; error?: string };
    if (response.success) {
      status.value = response.status;
    } else {
      error.value = response.error || 'Failed to get status';
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Not a git repository';
  } finally {
    loading.value = false;
  }
}

async function fetchStashes() {
  try {
    const response = await $fetch('/api/git/stash', {
      method: 'POST',
      body: { action: 'list' },
    }) as { success: boolean; stashes: GitStash[] };
    if (response.success) {
      stashes.value = response.stashes;
    }
  } catch {
    // Ignore
  }
}

async function stage(path: string) {
  try {
    await $fetch('/api/git/checkout', {
      method: 'POST',
      body: { files: [path], stage: true },
    });
    toast.add({ title: 'Staged', description: path });
    await fetchStatus();
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to stage', color: 'error' });
  }
}

async function stageAll() {
  if (!status.value) return;

  const files = [
    ...status.value.unstaged.map(f => f.path),
    ...status.value.untracked,
  ];

  if (files.length === 0) return;

  try {
    await $fetch('/api/git/checkout', {
      method: 'POST',
      body: { files, stage: true },
    });
    toast.add({ title: 'Staged', description: `${files.length} files` });
    await fetchStatus();
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to stage', color: 'error' });
  }
}

async function unstage(path: string) {
  try {
    await $fetch('/api/git/checkout', {
      method: 'POST',
      body: { files: [path], staged: true },
    });
    toast.add({ title: 'Unstaged', description: path });
    await fetchStatus();
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to unstage', color: 'error' });
  }
}

async function discard(path: string) {
  if (!confirm(`Discard changes in ${path}?`)) return;

  try {
    await $fetch('/api/git/checkout', {
      method: 'POST',
      body: { files: [path] },
    });
    toast.add({ title: 'Discarded', description: path });
    await fetchStatus();
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to discard', color: 'error' });
  }
}

async function viewDiff(path: string, staged: boolean) {
  try {
    const response = await $fetch('/api/git/diff', {
      query: { files: [path], staged },
    }) as { success: boolean; diffs: GitDiff[] };
    if (response.success && response.diffs.length > 0) {
      selectedFile.value = path;
      selectedDiff.value = response.diffs[0] ?? null;
      showDiffDialog.value = true;
    }
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to get diff', color: 'error' });
  }
}

async function handleCommit(options: { message: string; files?: string[]; generate?: boolean }) {
  try {
    const response = await $fetch('/api/git/commit', {
      method: 'POST',
      body: {
        message: options.message,
        files: options.files,
        generate: options.generate,
      },
    }) as { success: boolean; shortHash?: string; message?: string; error?: string };

    if (response.success) {
      toast.add({
        title: 'Committed',
        description: `${response.shortHash}: ${response.message}`,
        color: 'success',
      });
      showCommitDialog.value = false;
      await fetchStatus();
    } else {
      throw new Error(response.error || 'Commit failed');
    }
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to commit',
      color: 'error',
    });
  }
}

async function push() {
  try {
    const response = await $fetch('/api/git/push', { method: 'POST' }) as { success: boolean };
    if (response.success) {
      toast.add({ title: 'Pushed', description: 'Changes pushed to remote', color: 'success' });
      await fetchStatus();
    }
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to push', color: 'error' });
  }
}

async function pull() {
  // Pull not directly implemented - would need more complex handling
  toast.add({ title: 'Pull', description: 'Use git pull in terminal', color: 'info' });
}

async function stash() {
  try {
    const response = await $fetch('/api/git/stash', {
      method: 'POST',
      body: { action: 'push', includeUntracked: true },
    }) as { success: boolean };
    if (response.success) {
      toast.add({ title: 'Stashed', description: 'Changes stashed', color: 'success' });
      await fetchStatus();
    }
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to stash', color: 'error' });
  }
}

async function applyStash(index: number) {
  try {
    await $fetch('/api/git/stash', {
      method: 'POST',
      body: { action: 'apply', index },
    });
    toast.add({ title: 'Applied', description: `Stash ${index}`, color: 'success' });
    await fetchStatus();
    await fetchStashes();
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to apply stash', color: 'error' });
  }
}

async function dropStash(index: number) {
  if (!confirm(`Drop stash@{${index}}?`)) return;

  try {
    await $fetch('/api/git/stash', {
      method: 'POST',
      body: { action: 'drop', index },
    });
    toast.add({ title: 'Dropped', description: `Stash ${index}`, color: 'success' });
    await fetchStashes();
  } catch (err) {
    toast.add({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to drop stash', color: 'error' });
  }
}

function handleBranchSwitch(branch: string) {
  toast.add({ title: 'Switched', description: `Now on ${branch}`, color: 'success' });
  fetchStatus();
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

function refresh() {
  fetchStatus();
  fetchStashes();
}

// Lifecycle
onMounted(() => {
  fetchStatus();
  fetchStashes();
});
</script>
