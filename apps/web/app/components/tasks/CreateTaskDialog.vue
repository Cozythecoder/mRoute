<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from 'reka-ui';
import { ref, computed } from 'vue';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'created'): void;
}>();

const taskTypes = [
  { label: 'Bash Command', value: 'local_bash' },
  { label: 'Local Agent', value: 'local_agent' },
  { label: 'Remote Agent', value: 'remote_agent' },
  { label: 'Swarm Teammate', value: 'in_process_teammate' },
  { label: 'Workflow', value: 'local_workflow' },
  { label: 'MCP Monitor', value: 'monitor_mcp' },
  { label: 'Dream (Memory)', value: 'dream' },
];

const form = ref({
  type: 'local_bash',
  name: '',
  description: '',
  command: '',
  cwd: '',
  isBackground: false,
  autoStart: true,
});

const tagsInput = ref('');
const loading = ref(false);

const isValid = computed(() => {
  if (!form.value.name) return false;
  if (form.value.type === 'local_bash' && !form.value.command) return false;
  return true;
});

const close = () => {
  emit('update:open', false);
  resetForm();
};

const resetForm = () => {
  form.value = {
    type: 'local_bash',
    name: '',
    description: '',
    command: '',
    cwd: '',
    isBackground: false,
    autoStart: true,
  };
  tagsInput.value = '';
};

const createTask = async () => {
  if (!isValid.value) return;

  loading.value = true;
  try {
    const tags = tagsInput.value
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);

    const payload: Record<string, unknown> = {
      type: form.value.type,
      name: form.value.name,
      description: form.value.description || undefined,
      isBackground: form.value.isBackground,
      autoStart: form.value.autoStart,
    };

    if (form.value.type === 'local_bash') {
      payload.command = form.value.command;
    }

    if (form.value.cwd) {
      payload.cwd = form.value.cwd;
    }

    if (tags.length > 0) {
      payload.tags = tags;
    }

    await $fetch('/api/tasks', {
      method: 'POST',
      body: payload
    });

    emit('created');
    close();
  } catch (error) {
    console.error('Failed to create task:', error);
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="max-w-lg bg-[var(--surface-primary)] border border-[var(--border)] text-[var(--text-primary)]"
    >
      <div class="p-6 pb-0">
        <div class="flex items-center justify-between">
          <DialogTitle class="text-lg font-semibold">Create New Task</DialogTitle>
          <button
            type="button"
            class="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
            @click="close"
          >
            <UIcon name="i-heroicons-x-mark" class="h-5 w-5" />
          </button>
        </div>
        <DialogDescription class="text-sm text-[var(--text-secondary)]">
          Configure and launch a new task
        </DialogDescription>
      </div>

      <form class="space-y-4 p-6" @submit.prevent="createTask">
        <!-- Task Type -->
        <div>
          <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Task Type</label>
          <select
            v-model="form.type"
            class="w-full px-3 py-2 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[var(--accent-primary)]"
            required
          >
            <option
              v-for="type in taskTypes"
              :key="type.value"
              :value="type.value"
            >
              {{ type.label }}
            </option>
          </select>
        </div>

        <!-- Task Name -->
        <div>
          <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Name</label>
          <input
            v-model="form.name"
            type="text"
            placeholder="Task name"
            class="w-full px-3 py-2 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
            required
          />
        </div>

        <!-- Description -->
        <div>
          <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
            Description <span class="text-[var(--text-tertiary)]">(optional)</span>
          </label>
          <textarea
            v-model="form.description"
            placeholder="Task description"
            rows="2"
            class="w-full px-3 py-2 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
          />
        </div>

        <!-- Command (for local_bash tasks) -->
        <div v-if="form.type === 'local_bash'">
          <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Command</label>
          <input
            v-model="form.command"
            type="text"
            placeholder="e.g., ls -la"
            class="w-full px-3 py-2 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)] font-mono"
            required
          />
          <p class="mt-1 text-xs text-[var(--text-tertiary)]">Shell command to execute</p>
        </div>

        <!-- Working Directory -->
        <div>
          <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
            Working Directory <span class="text-[var(--text-tertiary)]">(optional)</span>
          </label>
          <input
            v-model="form.cwd"
            type="text"
            placeholder="e.g., /home/user/project"
            class="w-full px-3 py-2 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>

        <!-- Checkboxes -->
        <div class="flex flex-wrap gap-4">
          <label class="flex items-center gap-2 cursor-pointer">
            <input
              v-model="form.isBackground"
              type="checkbox"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
            />
            <span class="text-sm text-[var(--text-secondary)]">Run in background</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input
              v-model="form.autoStart"
              type="checkbox"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--accent-primary)] focus:ring-[var(--accent-primary)]"
            />
            <span class="text-sm text-[var(--text-secondary)]">Start immediately</span>
          </label>
        </div>

        <!-- Tags -->
        <div>
          <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
            Tags <span class="text-[var(--text-tertiary)]">(comma-separated)</span>
          </label>
          <input
            v-model="tagsInput"
            type="text"
            placeholder="e.g., build, deploy, test"
            class="w-full px-3 py-2 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] text-[var(--text-primary)] text-sm placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
      </form>

      <div class="p-6 pt-0 flex justify-end gap-2">
        <button
          type="button"
          class="px-4 py-2 rounded-md text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
          @click="close"
        >
          Cancel
        </button>
        <button
          type="submit"
          class="px-4 py-2 rounded-md text-sm font-medium bg-[var(--accent-primary)] text-[var(--surface-primary)] hover:bg-[var(--accent-primary)]/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          :disabled="!isValid || loading"
          @click="createTask"
        >
          <UIcon v-if="loading" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin mr-1" />
          Create Task
        </button>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
