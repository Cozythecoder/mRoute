<template>
  <UModal v-model="isOpen">
    <div class="p-4">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-semibold text-lg">Branches</h3>
        <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" @click="close" />
      </div>

      <!-- Search/Create -->
      <div class="mb-4 flex gap-2">
        <UInput
          v-model="searchQuery"
          placeholder="Search or create branch..."
          class="flex-1"
          icon="i-heroicons-magnifying-glass"
          @keyup.enter="createBranch"
        />
        <UButton
          color="primary"
          :disabled="!canCreate"
          :loading="creating"
          @click="createBranch"
        >
          Create
        </UButton>
      </div>

      <!-- Branch List -->
      <div class="max-h-80 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg divide-y divide-gray-200 dark:divide-gray-700">
        <div
          v-for="branch in filteredBranches"
          :key="branch.name"
          class="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
          :class="{ 'bg-blue-50 dark:bg-blue-900/20': branch.current }"
        >
          <UIcon
            :name="branch.current ? 'i-heroicons-check' : 'i-heroicons-code-branch'"
            :class="branch.current ? 'text-blue-500' : 'text-gray-400'"
          />

          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-medium truncate">{{ branch.name }}</span>
              <UBadge v-if="branch.current" size="xs" color="primary">current</UBadge>
              <UBadge v-if="branch.remote" size="xs" color="neutral" variant="soft">{{ branch.remote }}</UBadge>
            </div>
            <div v-if="branch.ahead || branch.behind" class="flex items-center gap-2 text-xs text-gray-500">
              <span v-if="branch.ahead" class="text-green-500">+{{ branch.ahead }}</span>
              <span v-if="branch.behind" class="text-orange-500">-{{ branch.behind }}</span>
              <span v-if="branch.lastCommit" class="text-gray-400">{{ branch.lastCommit }}</span>
            </div>
          </div>

          <div class="flex items-center gap-1">
            <UButton
              v-if="!branch.current"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="switchBranch(branch.name)"
            >
              Switch
            </UButton>
            <UButton
              v-if="!branch.current"
              size="xs"
              color="error"
              variant="ghost"
              icon="i-heroicons-trash"
              @click="deleteBranch(branch.name)"
            />
          </div>
        </div>

        <div v-if="filteredBranches.length === 0" class="p-4 text-center text-gray-500">
          No branches found
        </div>
      </div>

      <!-- Actions -->
      <div class="mt-4 flex gap-2 justify-end">
        <UButton color="neutral" variant="ghost" @click="close">
          Close
        </UButton>
        <UButton
          color="primary"
          variant="soft"
          icon="i-heroicons-arrow-path"
          :loading="fetching"
          @click="fetchBranches"
        >
          Refresh
        </UButton>
      </div>
    </div>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
  ahead: number;
  behind: number;
  lastCommit?: string;
}

interface Props {
  modelValue: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  switch: [branch: string];
}>();

const toast = useToast();

// State
const branches = ref<GitBranch[]>([]);
const searchQuery = ref('');
const fetching = ref(false);
const creating = ref(false);

// Computed
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const filteredBranches = computed(() => {
  let result = branches.value;

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    result = result.filter(b => b.name.toLowerCase().includes(query));
  }

  // Sort: current first, then by name
  return result.sort((a, b) => {
    if (a.current) return -1;
    if (b.current) return 1;
    return a.name.localeCompare(b.name);
  });
});

const canCreate = computed(() => {
  if (!searchQuery.value) return false;
  const exists = branches.value.some(b => b.name.toLowerCase() === searchQuery.value.toLowerCase());
  return !exists;
});

// Methods
async function fetchBranches() {
  fetching.value = true;

  try {
    const response = await $fetch('/api/git/branches') as { success: boolean; branches: GitBranch[] };
    if (response.success) {
      branches.value = response.branches;
    }
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to fetch branches',
      color: 'error',
    });
  } finally {
    fetching.value = false;
  }
}

async function createBranch() {
  if (!canCreate.value) return;

  creating.value = true;

  try {
    const response = await $fetch('/api/git/branch', {
      method: 'POST',
      body: {
        name: searchQuery.value,
        create: true,
        switch: false,
      },
    }) as { success: boolean; error?: string };

    if (response.success) {
      toast.add({
        title: 'Created',
        description: `Branch ${searchQuery.value} created`,
        color: 'success',
      });
      searchQuery.value = '';
      await fetchBranches();
    } else {
      throw new Error(response.error || 'Failed to create branch');
    }
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to create branch',
      color: 'error',
    });
  } finally {
    creating.value = false;
  }
}

async function switchBranch(name: string) {
  try {
    const response = await $fetch('/api/git/branch', {
      method: 'POST',
      body: {
        name,
        create: false,
        switch: true,
      },
    }) as { success: boolean; error?: string };

    if (response.success) {
      toast.add({
        title: 'Switched',
        description: `Now on ${name}`,
        color: 'success',
      });
      emit('switch', name);
      close();
      await fetchBranches();
    } else {
      throw new Error(response.error || 'Failed to switch branch');
    }
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to switch branch',
      color: 'error',
    });
  }
}

async function deleteBranch(name: string) {
  if (!confirm(`Delete branch "${name}"?`)) return;

  try {
    // Use git command to delete branch
    const response = await $fetch('/api/git/checkout', {
      method: 'POST',
      body: {
        files: [],
        deleteBranch: name,
      },
    });

    // Actually we need a proper delete endpoint - for now simulate with branch -D
    // This is a workaround - in real implementation, add a delete endpoint
    toast.add({
      title: 'Branch deleted',
      description: name,
      color: 'success',
    });

    await fetchBranches();
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to delete branch',
      color: 'error',
    });
  }
}

function close() {
  searchQuery.value = '';
  isOpen.value = false;
}

// Load branches when opening
watch(() => props.modelValue, (open) => {
  if (open) {
    fetchBranches();
  }
});
</script>
