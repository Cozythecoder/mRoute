<template>
  <div class="tool-panel">
    <!-- Header -->
    <div class="tool-panel-header">
      <h2 class="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
        <UIcon name="i-heroicons-wrench-screwdriver" class="w-6 h-6" />
        Tools
      </h2>
      <UInput
        v-model="searchQuery"
        placeholder="Search tools..."
        icon="i-heroicons-magnifying-glass"
        class="w-64"
      />
    </div>

    <!-- Category Tabs -->
    <UTabs v-model="selectedCategory" :items="categoryTabs" class="mt-4">
      <template #default="{ item }">
        <span class="flex items-center gap-2">
          <UIcon :name="getCategoryIcon(item.value)" class="w-4 h-4" />
          {{ item.label }}
        </span>
      </template>
    </UTabs>

    <!-- Tools Grid -->
    <div class="tools-grid mt-4">
      <UCard
        v-for="tool in filteredTools"
        :key="tool.name"
        class="tool-card cursor-pointer hover:shadow-lg transition-shadow"
        @click="selectTool(tool)"
      >
        <div class="flex items-start gap-3">
          <div class="tool-icon" :class="getToolIconClass(tool.category)">
            <UIcon :name="getToolIcon(tool.category)" class="w-6 h-6" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <h3 class="font-semibold text-gray-900 dark:text-white truncate">
                {{ tool.name }}
              </h3>
              <UBadge
                v-if="tool.requiresApproval"
                color="warning"
                size="xs"
                variant="soft"
              >
                Approval
              </UBadge>
              <UBadge
                v-if="tool.dangerous"
                color="error"
                size="xs"
                variant="soft"
              >
                Dangerous
              </UBadge>
            </div>
            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
              {{ tool.description }}
            </p>
            <div class="flex items-center gap-2 mt-2">
              <UBadge color="neutral" size="xs" variant="soft">
                {{ tool.category }}
              </UBadge>
              <span
                v-if="tool.aliases?.length"
                class="text-xs text-gray-400"
              >
                aka: {{ tool.aliases.join(', ') }}
              </span>
            </div>
          </div>
        </div>
      </UCard>
    </div>

    <!-- Empty State -->
    <div v-if="filteredTools.length === 0" class="text-center py-12">
      <UIcon name="i-heroicons-magnifying-glass" class="w-12 h-12 text-gray-300 mx-auto" />
      <p class="text-gray-500 mt-2">No tools found matching your search</p>
    </div>

    <!-- Tool Execution Dialog -->
    <ToolExecutionDialog
      v-if="selectedTool"
      :tool="selectedTool"
      :open="isExecutionDialogOpen"
      @close="closeExecutionDialog"
      @execute="executeTool"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

// Inline type definitions to avoid module resolution issues
type ToolCategory = 'file' | 'search' | 'web' | 'agent' | 'task' | 'memory' | 'system';

interface ToolDefinition {
  name: string;
  description: string;
  category: ToolCategory;
  inputSchema: unknown;
  requiresApproval: boolean;
  dangerous: boolean;
}

// Extend ToolDefinition with optional extra properties
type ToolWithDetails = ToolDefinition & {
  aliases?: string[];
  deprecated?: boolean;
  experimental?: boolean;
}

// State
const tools = ref<ToolWithDetails[]>([]);
const searchQuery = ref('');
const selectedCategory = ref<ToolCategory | 'all'>('all');
const selectedTool = ref<ToolWithDetails | null>(null);
const isExecutionDialogOpen = ref(false);
const isLoading = ref(false);

// Category tabs
const categoryTabs = computed(() => [
  { label: 'All', value: 'all' },
  { label: 'File', value: 'file' },
  { label: 'Search', value: 'search' },
  { label: 'Web', value: 'web' },
  { label: 'Agent', value: 'agent' },
  { label: 'Task', value: 'task' },
  { label: 'Memory', value: 'memory' },
  { label: 'System', value: 'system' },
]);

// Filtered tools based on search and category
const filteredTools = computed(() => {
  let filtered = tools.value;

  // Filter by category
  if (selectedCategory.value !== 'all') {
    filtered = filtered.filter((tool: ToolWithDetails) => tool.category === selectedCategory.value);
  }

  // Filter by search query
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    filtered = filtered.filter((tool: ToolWithDetails) =>
      tool.name.toLowerCase().includes(query) ||
      tool.description.toLowerCase().includes(query) ||
      tool.aliases?.some((alias: string) => alias.toLowerCase().includes(query))
    );
  }

  return filtered;
});

// Fetch tools on mount
onMounted(async () => {
  await fetchTools();
});

async function fetchTools() {
  isLoading.value = true;
  try {
    const response = await fetch('/api/tools/list');
    const data = await response.json();
    if (data.success) {
      tools.value = data.data.tools;
    }
  } catch (error) {
    console.error('Failed to fetch tools:', error);
  } finally {
    isLoading.value = false;
  }
}

function selectTool(tool: ToolWithDetails) {
  selectedTool.value = tool;
  isExecutionDialogOpen.value = true;
}

function closeExecutionDialog() {
  isExecutionDialogOpen.value = false;
  selectedTool.value = null;
}

async function executeTool(toolName: string, input: unknown) {
  try {
    const response = await fetch('/api/tools/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tool: toolName,
        input,
      }),
    });

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Tool execution failed:', error);
    throw error;
  }
}

// Icon helpers
function getCategoryIcon(category: string): string {
  const icons: Record<string, string> = {
    all: 'i-heroicons-squares-2x2',
    file: 'i-heroicons-document',
    search: 'i-heroicons-magnifying-glass',
    web: 'i-heroicons-globe-alt',
    agent: 'i-heroicons-robot-face',
    task: 'i-heroicons-check-circle',
    memory: 'i-heroicons-brain',
    system: 'i-heroicons-cog',
  };
  return icons[category] || 'i-heroicons-wrench';
}

function getToolIcon(category: string): string {
  const icons: Record<string, string> = {
    file: 'i-heroicons-document-text',
    search: 'i-heroicons-magnifying-glass',
    web: 'i-heroicons-globe-alt',
    agent: 'i-heroicons-robot-face',
    task: 'i-heroicons-check-circle',
    memory: 'i-heroicons-brain',
    system: 'i-heroicons-cog-6-tooth',
  };
  return icons[category] || 'i-heroicons-wrench';
}

function getToolIconClass(category: string): string {
  const classes: Record<string, string> = {
    file: 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300',
    search: 'bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-300',
    web: 'bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-300',
    agent: 'bg-orange-100 text-orange-600 dark:bg-orange-900 dark:text-orange-300',
    task: 'bg-yellow-100 text-yellow-600 dark:bg-yellow-900 dark:text-yellow-300',
    memory: 'bg-pink-100 text-pink-600 dark:bg-pink-900 dark:text-pink-300',
    system: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300',
  };
  return classes[category] || 'bg-gray-100 text-gray-600';
}
</script>

<style scoped>
.tool-panel {
  @apply p-4;
}

.tool-panel-header {
  @apply flex items-center justify-between;
}

.tools-grid {
  @apply grid gap-4;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
}

.tool-card {
  @apply transition-all duration-200;
}

.tool-card:hover {
  @apply transform scale-[1.02];
}

.tool-icon {
  @apply p-2 rounded-lg flex-shrink-0;
}

:deep(.u-tabs) {
  @apply border-b border-gray-200 dark:border-gray-700;
}
</style>
