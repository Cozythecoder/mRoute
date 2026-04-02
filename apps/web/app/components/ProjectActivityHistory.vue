<template>
  <div class="project-history space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h3 class="font-semibold text-lg">Activity History</h3>
        <p class="text-sm text-gray-400">Recent actions and events in this project</p>
      </div>
      <UButton variant="soft" icon="i-heroicons-arrow-path" @click="refreshHistory">
        Refresh
      </UButton>
    </div>

    <!-- Filters -->
    <div class="flex gap-2">
      <USelectMenu
        v-model="filterType"
        :options="filterOptions"
        placeholder="All types"
        class="w-40"
      />
      <UInput v-model="searchQuery" placeholder="Search activity..." icon="i-heroicons-magnifying-glass" class="flex-1" />
    </div>

    <!-- Activity Timeline -->
    <div v-if="filteredActivities.length > 0" class="relative">
      <!-- Timeline Line -->
      <div class="absolute left-4 top-0 bottom-0 w-px bg-gray-700" />

      <div class="space-y-4">
        <div v-for="activity in filteredActivities" :key="activity.id" class="relative pl-10">
          <!-- Timeline Dot -->
          <div
            class="absolute left-2 top-2 w-5 h-5 rounded-full border-2 border-gray-900 flex items-center justify-center"
            :class="getActivityColor(activity.type)"
          >
            <UIcon :name="getActivityIcon(activity.type)" class="w-3 h-3" />
          </div>

          <!-- Activity Card -->
          <UCard class="hover:border-gray-600 transition-colors">
            <div class="flex items-start justify-between">
              <div class="flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-medium">{{ activity.title }}</span>
                  <UBadge size="xs" variant="soft" :color="getActivityBadgeColor(activity.type)">
                    {{ activity.type }}
                  </UBadge>
                </div>
                <p class="text-sm text-gray-400 mt-1">{{ activity.description }}</p>
                <div class="flex items-center gap-4 mt-2 text-xs text-gray-500">
                  <span>{{ activity.user }}</span>
                  <span>•</span>
                  <span>{{ formatTime(activity.timestamp) }}</span>
                </div>
              </div>
              <UButton
                v-if="activity.action"
                variant="ghost"
                size="xs"
                @click="activity.action.callback()"
              >
                {{ activity.action.label }}
              </UButton>
            </div>
          </UCard>
        </div>
      </div>
    </div>

    <div v-else class="text-center py-12 text-gray-500">
      <UIcon name="i-heroicons-clock" class="w-16 h-16 mx-auto mb-4" />
      <p>No activity yet</p>
    </div>

    <!-- Pagination -->
    <div v-if="activities.length > pageSize" class="flex justify-center">
      <UPagination v-model="page" :total="activities.length" :page-size="pageSize" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface ProjectActivity {
  id: string;
  type: 'git' | 'agent' | 'task' | 'file' | 'note' | 'system';
  title: string;
  description: string;
  user: string;
  timestamp: string;
  action?: {
    label: string;
    callback: () => void;
  };
}

const props = defineProps<{
  projectId: string;
}>();

const activities = ref<ProjectActivity[]>([
  {
    id: '1',
    type: 'git',
    title: 'Committed changes',
    description: 'Updated configuration files',
    user: 'Agent',
    timestamp: new Date(Date.now() - 3600000).toISOString()
  },
  {
    id: '2',
    type: 'agent',
    title: 'Agent spawned',
    description: 'Coder agent started working on feature',
    user: 'System',
    timestamp: new Date(Date.now() - 7200000).toISOString()
  },
  {
    id: '3',
    type: 'task',
    title: 'Task completed',
    description: 'Fixed bug in authentication',
    user: 'Agent',
    timestamp: new Date(Date.now() - 86400000).toISOString()
  }
]);

const filterType = ref('all');
const searchQuery = ref('');
const page = ref(1);
const pageSize = 10;

const filterOptions = [
  { label: 'All', value: 'all' },
  { label: 'Git', value: 'git' },
  { label: 'Agent', value: 'agent' },
  { label: 'Task', value: 'task' },
  { label: 'File', value: 'file' },
  { label: 'Note', value: 'note' }
];

const filteredActivities = computed(() => {
  let result = activities.value;

  if (filterType.value && filterType.value !== 'all') {
    result = result.filter(a => a.type === filterType.value);
  }

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    result = result.filter(a =>
      a.title.toLowerCase().includes(query) ||
      a.description.toLowerCase().includes(query)
    );
  }

  // Pagination
  const start = (page.value - 1) * pageSize;
  return result.slice(start, start + pageSize);
});

function getActivityColor(type: string) {
  const colors: Record<string, string> = {
    git: 'bg-purple-500',
    agent: 'bg-blue-500',
    task: 'bg-green-500',
    file: 'bg-amber-500',
    note: 'bg-pink-500',
    system: 'bg-gray-500'
  };
  return colors[type] || colors.system;
}

function getActivityIcon(type: string) {
  const icons: Record<string, string> = {
    git: 'i-heroicons-code-branch',
    agent: 'i-heroicons-users',
    task: 'i-heroicons-check-circle',
    file: 'i-heroicons-document',
    note: 'i-heroicons-document-text',
    system: 'i-heroicons-cog-6-tooth'
  };
  return icons[type] || icons.system;
}

function getActivityBadgeColor(type: string): any {
  const colors: Record<string, any> = {
    git: 'purple',
    agent: 'blue',
    task: 'green',
    file: 'amber',
    note: 'pink',
    system: 'gray'
  };
  return colors[type] || 'gray';
}

function formatTime(timestamp: string) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

function refreshHistory() {
  // Fetch fresh history
  console.log('Refreshing history...');
}
</script>

<style scoped>
.timeline-dot {
  position: absolute;
  left: 0.5rem;
  top: 0.5rem;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 9999px;
  border: 2px solid #111827;
}
</style>
