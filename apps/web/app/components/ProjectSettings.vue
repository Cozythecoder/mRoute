<template>
  <div class="space-y-6">
    <!-- General Settings -->
    <UCard>
      <template #header>
        <h3 class="font-semibold">General Settings</h3>
      </template>
      <div class="space-y-4">
        <UFormGroup label="Project Name">
          <UInput v-model="form.name" />
        </UFormGroup>

        <UFormGroup label="Description">
          <UTextarea v-model="form.description" />
        </UFormGroup>

        <UFormGroup label="Project Path">
          <UInput v-model="form.path" disabled />
        </UFormGroup>
      </div>
    </UCard>

    <!-- Git Settings -->
    <UCard>
      <template #header>
        <h3 class="font-semibold">Git Configuration</h3>
      </template>
      <div class="space-y-4">
        <UFormGroup label="Remote Repository URL">
          <UInput v-model="form.gitUrl" placeholder="https://github.com/user/repo.git" />
        </UFormGroup>

        <UFormGroup label="Default Branch">
          <UInput v-model="form.defaultBranch" placeholder="main" />
        </UFormGroup>

        <UFormGroup label="Auto-commit">
          <UToggle v-model="form.autoCommit" />
          <span class="text-sm text-gray-400 ml-2">Auto-commit agent changes</span>
        </UFormGroup>
      </div>
    </UCard>

    <!-- Agent Settings -->
    <UCard>
      <template #header>
        <h3 class="font-semibold">Agent Configuration</h3>
      </template>
      <div class="space-y-4">
        <UFormGroup label="Default Model">
          <USelectMenu
            v-model="form.defaultModel"
            :options="modelOptions"
            placeholder="Select model"
          />
        </UFormGroup>

        <UFormGroup label="Agent Mode">
          <USelectMenu
            v-model="form.agentMode"
            :options="[
              { label: 'Autonomous', value: 'autonomous' },
              { label: 'Collaborative', value: 'collaborative' },
              { label: 'Review Required', value: 'review' }
            ]"
          />
        </UFormGroup>

        <UFormGroup label="Cross-repo Access">
          <div class="space-y-2">
            <label class="flex items-center gap-2">
              <UCheckbox v-model="form.allowCrossRepo" />
              <span class="text-sm">Allow agents to access other projects</span>
            </label>
          </div>
        </UFormGroup>

        <UFormGroup label="Linked Projects">
          <div class="flex flex-wrap gap-2 mb-2">
            <UBadge
              v-for="linkedId in form.linkedProjects"
              :key="linkedId"
              color="primary"
              variant="soft"
              class="cursor-pointer"
              @click="removeLinkedProject(linkedId)"
            >
              {{ getProjectName(linkedId) }}
              <UIcon name="i-heroicons-x-mark" class="ml-1" />
            </UBadge>
          </div>
          <USelectMenu
            v-model="selectedLinkProject"
            :options="availableProjects"
            placeholder="Add linked project..."
            @update:model-value="addLinkedProject"
          />
        </UFormGroup>
      </div>
    </UCard>

    <!-- Save Button -->
    <div class="flex justify-end">
      <UButton color="primary" :loading="saving" @click="save">
        Save Settings
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface Project {
  id: string;
  name: string;
  description?: string;
  path: string;
  gitUrl?: string;
  settings?: Record<string, any>;
}

const props = defineProps<{
  project: Project;
}>();

const emit = defineEmits<{
  save: [settings: any];
}>();

const saving = ref(false);
const selectedLinkProject = ref<string | null>(null);

// Mock data - would come from API
const allProjects = ref<Project[]>([]);
const modelOptions = ref([
  { label: 'Claude 3.5 Sonnet', value: 'anthropic/claude-3-5-sonnet-20241022' },
  { label: 'Claude 3 Opus', value: 'anthropic/claude-3-opus-20240229' },
  { label: 'GPT-4o', value: 'openai/gpt-4o' },
  { label: 'Ollama (local)', value: 'ollama/llama3' },
]);

const form = ref({
  name: props.project.name,
  description: props.project.description || '',
  path: props.project.path,
  gitUrl: props.project.gitUrl || '',
  defaultBranch: props.project.settings?.defaultBranch || 'main',
  autoCommit: props.project.settings?.autoCommit || false,
  defaultModel: props.project.settings?.defaultModel || '',
  agentMode: props.project.settings?.agentMode || 'collaborative',
  allowCrossRepo: props.project.settings?.allowCrossRepo || false,
  linkedProjects: props.project.settings?.linkedProjects || [],
});

const availableProjects = computed(() => {
  return allProjects.value
    .filter(p => p.id !== props.project.id && !form.value.linkedProjects.includes(p.id))
    .map(p => ({ label: p.name, value: p.id }));
});

function getProjectName(id: string) {
  const p = allProjects.value.find(p => p.id === id);
  return p?.name || id;
}

function addLinkedProject(projectId: string) {
  if (!form.value.linkedProjects.includes(projectId)) {
    form.value.linkedProjects.push(projectId);
  }
  selectedLinkProject.value = null;
}

function removeLinkedProject(projectId: string) {
  form.value.linkedProjects = form.value.linkedProjects.filter(id => id !== projectId);
}

async function save() {
  saving.value = true;
  try {
    emit('save', form.value);
  } finally {
    saving.value = false;
  }
}
</script>
