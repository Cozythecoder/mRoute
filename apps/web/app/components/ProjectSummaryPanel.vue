<template>
  <div class="project-summary space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h3 class="font-semibold text-lg">Project Summary</h3>
        <p class="text-sm text-gray-400">AI-generated overview of this project</p>
      </div>
      <UButton
        color="primary"
        icon="i-heroicons-sparkles"
        :loading="generating"
        @click="generateSummary"
      >
        Generate Summary
      </UButton>
    </div>

    <!-- Summary Content -->
    <div v-if="summary" class="space-y-4">
      <UCard>
        <div class="prose prose-invert max-w-none">
          <p>{{ summary.overview }}</p>
        </div>
      </UCard>

      <!-- Key Files -->
      <div v-if="summary.keyFiles?.length">
        <h4 class="font-medium mb-2">Key Files</h4>
        <div class="space-y-2">
          <div v-for="file in summary.keyFiles" :key="file.path" class="flex items-center gap-3 p-2 rounded-lg bg-gray-900">
            <UIcon :name="getFileIcon(file.type)" class="w-5 h-5 text-blue-500" />
            <div class="flex-1">
              <p class="font-medium text-sm">{{ file.name }}</p>
              <p class="text-xs text-gray-400">{{ file.description }}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Changes -->
      <div v-if="summary.recentChanges?.length">
        <h4 class="font-medium mb-2">Recent Changes</h4>
        <ul class="space-y-2">
          <li v-for="change in summary.recentChanges" :key="change.id" class="flex items-start gap-2 text-sm">
            <UIcon name="i-heroicons-check-circle" class="w-4 h-4 text-green-500 mt-0.5" />
            <span>{{ change.description }}</span>
          </li>
        </ul>
      </div>

      <!-- Next Steps -->
      <div v-if="summary.nextSteps?.length">
        <h4 class="font-medium mb-2">Suggested Next Steps</h4>
        <ul class="space-y-2">
          <li v-for="step in summary.nextSteps" :key="step" class="flex items-start gap-2 text-sm">
            <UIcon name="i-heroicons-arrow-right" class="w-4 h-4 text-amber-500 mt-0.5" />
            <span>{{ step }}</span>
          </li>
        </ul>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="text-center py-12 text-gray-500">
      <UIcon name="i-heroicons-document-text" class="w-16 h-16 mx-auto mb-4" />
      <p>No summary generated yet</p>
      <p class="text-sm mt-1">Click "Generate Summary" to analyze the project</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

interface ProjectSummaryData {
  overview: string;
  keyFiles: Array<{
    name: string;
    path: string;
    type: string;
    description: string;
  }>;
  recentChanges: Array<{
    id: string;
    description: string;
    timestamp: string;
  }>;
  nextSteps: string[];
}

const props = defineProps<{
  projectPath: string;
  projectId: string;
}>();

const summary = ref<ProjectSummaryData | null>(null);
const generating = ref(false);

function getFileIcon(type: string) {
  const icons: Record<string, string> = {
    js: 'i-heroicons-code-bracket',
    ts: 'i-heroicons-code-bracket',
    vue: 'i-heroicons-code-bracket',
    css: 'i-heroicons-paint-brush',
    md: 'i-heroicons-document-text',
    json: 'i-heroicons-cog-6-tooth',
    default: 'i-heroicons-document'
  };
  return icons[type] || icons.default;
}

async function generateSummary() {
  generating.value = true;
  try {
    // Mock API call - replace with actual API
    await new Promise(resolve => setTimeout(resolve, 2000));

    summary.value = {
      overview: `This is a sample project summary for ${props.projectPath}. The project contains various files and components organized in a structured manner.`,
      keyFiles: [
        { name: 'README.md', path: '/README.md', type: 'md', description: 'Project documentation' },
        { name: 'package.json', path: '/package.json', type: 'json', description: 'Dependencies and scripts' },
        { name: 'src/main.ts', path: '/src/main.ts', type: 'ts', description: 'Application entry point' }
      ],
      recentChanges: [
        { id: '1', description: 'Added new components', timestamp: new Date().toISOString() },
        { id: '2', description: 'Updated configuration', timestamp: new Date().toISOString() }
      ],
      nextSteps: [
        'Review pending pull requests',
        'Update documentation',
        'Add test coverage'
      ]
    };
  } catch (error) {
    console.error('Failed to generate summary:', error);
  } finally {
    generating.value = false;
  }
}
</script>
