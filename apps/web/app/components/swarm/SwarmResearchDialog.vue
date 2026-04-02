<template>
  <UModal v-model="isOpen" :ui="{ content: 'max-w-2xl' }">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-lg font-semibold flex items-center gap-2">
              <UIcon name="i-heroicons-magnifying-glass" class="text-blue-500" />
              Deep Research
            </h3>
            <p class="text-sm text-gray-400">Orchestrate comprehensive research with multiple agents</p>
          </div>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-heroicons-x-mark"
            @click="close"
          />
        </div>
      </template>

      <form @submit.prevent="startResearch" class="space-y-6">
        <!-- Research Query -->
        <UFormGroup label="Research Query" required>
          <UTextarea
            v-model="form.query"
            placeholder="What do you want to research? Be specific about the topic, scope, and desired outcomes..."
            :rows="4"
          />
        </UFormGroup>

        <!-- Research Depth -->
        <UFormGroup label="Research Depth" required>
          <div class="space-y-3">
            <URange
              v-model="form.depth"
              :min="1"
              :max="5"
              :step="1"
              class="w-full"
            />
            <div class="flex justify-between text-xs text-gray-400">
              <span>Quick (1)</span>
              <span>Standard (3)</span>
              <span>Exhaustive (5)</span>
            </div>
            <p class="text-sm text-gray-300">
              {{ depthDescriptions[form.depth] }}
            </p>
          </div>
        </UFormGroup>

        <!-- Source Selection -->
        <UFormGroup label="Data Sources">
          <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            <UButton
              v-for="source in sources"
              :key="source.value"
              :color="form.selectedSources.includes(source.value) ? 'primary' : 'neutral'"
              :variant="form.selectedSources.includes(source.value) ? 'solid' : 'soft'"
              block
              @click="toggleSource(source.value)"
            >
              <div class="flex items-center gap-2">
                <UIcon :name="source.icon" class="w-4 h-4" />
                <span class="text-sm">{{ source.label }}</span>
              </div>
            </UButton>
          </div>
        </UFormGroup>

        <!-- Focus Areas -->
        <UFormGroup label="Research Focus Areas">
          <div class="space-y-2">
            <div
              v-for="(focus, index) in form.focusAreas"
              :key="index"
              class="flex items-center gap-2"
            >
              <UInput
                v-model="form.focusAreas[index]"
                placeholder="e.g., Market trends, Technical architecture..."
                class="flex-1"
              />
              <UButton
                color="error"
                variant="ghost"
                icon="i-heroicons-trash"
                size="sm"
                @click="removeFocusArea(index)"
              />
            </div>
            <UButton
              color="neutral"
              variant="soft"
              icon="i-heroicons-plus"
              size="sm"
              @click="addFocusArea"
            >
              Add Focus Area
            </UButton>
          </div>
        </UFormGroup>

        <!-- Output Format -->
        <UFormGroup label="Output Format" required>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
            <UButton
              v-for="format in outputFormats"
              :key="format.value"
              :color="form.outputFormat === format.value ? 'primary' : 'neutral'"
              :variant="form.outputFormat === format.value ? 'solid' : 'soft'"
              block
              @click="form.outputFormat = format.value"
            >
              <div class="text-center text-sm">
                {{ format.label }}
              </div>
            </UButton>
          </div>
        </UFormGroup>

        <!-- Research Preview -->
        <div v-if="researchPreview" class="bg-gray-900 rounded-lg p-4 space-y-3">
          <h4 class="text-sm font-medium text-gray-300 flex items-center gap-2">
            <UIcon name="i-heroicons-document-text" class="text-blue-500" />
            Research Plan Preview
          </h4>

          <div class="space-y-2 text-sm">
            <div class="flex items-center justify-between">
              <span class="text-gray-400">Swarm Size</span>
              <span class="text-gray-300">{{ researchPreview.agentCount }} agents</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-gray-400">Estimated Duration</span>
              <span class="text-gray-300">{{ researchPreview.estimatedDuration }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-gray-400">Sources to Query</span>
              <span class="text-gray-300">{{ researchPreview.sourceCount }} sources</span>
            </div>
          </div>

          <div class="pt-2 border-t border-gray-800">
            <p class="text-xs text-gray-500 mb-2">Agent Roles:</p>
            <div class="flex flex-wrap gap-2">
              <UBadge
                v-for="role in researchPreview.agentRoles"
                :key="role.type"
                color="neutral"
                variant="soft"
                size="xs"
              >
                {{ role.count }}x {{ role.name }}
              </UBadge>
            </div>
          </div>
        </div>

        <!-- Error Message -->
        <UAlert
          v-if="error"
          color="error"
          variant="soft"
          icon="i-heroicons-exclamation-triangle"
          :title="error"
        />
      </form>

      <template #footer>
        <div class="flex justify-between items-center">
          <UButton
            color="secondary"
            variant="soft"
            icon="i-heroicons-eye"
            :loading="previewLoading"
            :disabled="!form.query.trim()"
            @click="generatePreview"
          >
            Preview Plan
          </UButton>
          <div class="flex gap-2">
            <UButton color="neutral" variant="soft" @click="close">
              Cancel
            </UButton>
            <UButton
              color="primary"
              :loading="starting"
              :disabled="!isValid"
              icon="i-heroicons-rocket-launch"
              @click="startResearch"
            >
              Start Research
            </UButton>
          </div>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface AgentRole {
  type: string;
  name: string;
  count: number;
}

interface ResearchPreview {
  agentCount: number;
  estimatedDuration: string;
  sourceCount: number;
  agentRoles: AgentRole[];
}

interface ResearchConfig {
  query: string;
  depth: number;
  selectedSources: string[];
  focusAreas: string[];
  outputFormat: string;
}

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  research: [config: ResearchConfig];
}>();

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const depthDescriptions: Record<number, string> = {
  1: 'Quick overview - 3-5 sources, surface-level analysis',
  2: 'Brief research - 5-10 sources, key points covered',
  3: 'Standard research - 10-20 sources, comprehensive coverage',
  4: 'Deep research - 20-50 sources, extensive analysis with cross-referencing',
  5: 'Exhaustive research - 50+ sources, maximum depth with synthesis',
};

const sources = [
  { label: 'Web Search', value: 'web', icon: 'i-heroicons-globe-alt' },
  { label: 'Documentation', value: 'docs', icon: 'i-heroicons-document-text' },
  { label: 'Code Repos', value: 'code', icon: 'i-heroicons-code-bracket' },
  { label: 'Academic', value: 'academic', icon: 'i-heroicons-academic-cap' },
  { label: 'News', value: 'news', icon: 'i-heroicons-newspaper' },
  { label: 'Social', value: 'social', icon: 'i-heroicons-chat-bubble-left-right' },
];

const outputFormats = [
  { label: 'Report', value: 'report' },
  { label: 'Summary', value: 'summary' },
  { label: 'Slides', value: 'slides' },
  { label: 'Q&A', value: 'qa' },
];

const form = ref<ResearchConfig>({
  query: '',
  depth: 3,
  selectedSources: ['web', 'docs'],
  focusAreas: [],
  outputFormat: 'report',
});

const starting = ref(false);
const previewLoading = ref(false);
const error = ref('');
const researchPreview = ref<ResearchPreview | null>(null);

const isValid = computed(() => {
  return form.value.query.trim().length > 10 &&
         form.value.selectedSources.length > 0;
});

function toggleSource(source: string) {
  const index = form.value.selectedSources.indexOf(source);
  if (index > -1) {
    form.value.selectedSources.splice(index, 1);
  } else {
    form.value.selectedSources.push(source);
  }
}

function addFocusArea() {
  if (form.value.focusAreas.length < 5) {
    form.value.focusAreas.push('');
  }
}

function removeFocusArea(index: number) {
  form.value.focusAreas.splice(index, 1);
}

async function generatePreview() {
  if (!form.value.query.trim()) return;

  previewLoading.value = true;
  error.value = '';

  try {
    const response = await $fetch<{ preview: ResearchPreview }>('/api/swarm/research/preview', {
      method: 'POST',
      body: {
        query: form.value.query,
        depth: form.value.depth,
        sources: form.value.selectedSources,
      },
    });

    researchPreview.value = response.preview;
  } catch (err: any) {
    error.value = err.message || 'Failed to generate preview';
  } finally {
    previewLoading.value = false;
  }
}

async function startResearch() {
  if (!isValid.value) return;

  starting.value = true;
  error.value = '';

  try {
    emit('research', { ...form.value });
    close();

    // Reset form
    form.value = {
      query: '',
      depth: 3,
      selectedSources: ['web', 'docs'],
      focusAreas: [],
      outputFormat: 'report',
    };
    researchPreview.value = null;
  } catch (err: any) {
    error.value = err.message || 'Failed to start research';
  } finally {
    starting.value = false;
  }
}

function close() {
  isOpen.value = false;
  error.value = '';
}
</script>
