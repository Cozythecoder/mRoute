<template>
  <div class="h-full flex flex-col">
    <!-- Header -->
    <div class="border-b border-gray-800 bg-gray-900/50 p-4 flex items-center justify-between">
      <div>
        <h1 class="text-xl font-semibold">Projects</h1>
        <p class="text-sm text-gray-400">Manage your workspaces and repositories</p>
      </div>
      <UButton color="primary" icon="i-heroicons-plus" @click="showCreateDialog = true">
        New Project
      </UButton>
    </div>

    <!-- Content -->
    <div class="flex-1 flex overflow-hidden">
      <!-- Project List Sidebar -->
      <div class="w-80 border-r border-gray-800 bg-gray-900/30 overflow-y-auto">
        <div class="p-4">
          <UInput
            v-model="searchQuery"
            placeholder="Search projects..."
            icon="i-heroicons-magnifying-glass"
            class="mb-4"
          />

          <div class="space-y-2">
            <div
              v-for="project in filteredProjects"
              :key="project.id"
              class="group rounded-lg border p-3 cursor-pointer transition-all"
              :class="selectedProject?.id === project.id
                ? 'border-blue-500 bg-blue-500/10'
                : 'border-gray-800 hover:border-gray-700'
              "
              @click="selectProject(project)"
            >
              <div class="flex items-start gap-3">
                <div class="h-10 w-10 rounded-lg bg-gradient-to-br flex items-center justify-center text-sm font-bold"
                  :class="getProjectGradient(project.id)"
                >
                  {{ project.name.charAt(0).toUpperCase() }}
                </div>
                <div class="flex-1 min-w-0">
                  <h3 class="font-medium truncate">{{ project.name }}</h3>
                  <p class="text-xs text-gray-400 truncate">{{ project.path }}</p>
                  <div class="flex items-center gap-2 mt-1">
                    <UBadge
                      v-if="project.gitConnected"
                      size="xs"
                      color="secondary"
                      variant="soft"
                    >
                      <UIcon name="i-heroicons-code-branch" class="w-3 h-3 mr-1" />
                      {{ project.branch }}
                    </UBadge>
                    <UBadge
                      size="xs"
                      :color="project.agentRunning ? 'success' : 'neutral'"
                      variant="soft"
                    >
                      {{ project.agentRunning ? 'Active' : 'Idle' }}
                    </UBadge>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="filteredProjects.length === 0" class="text-center py-8 text-gray-500">
              <UIcon name="i-heroicons-folder-open" class="w-12 h-12 mx-auto mb-2" />
              <p>No projects found</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Project Detail -->
      <div class="flex-1 overflow-y-auto">
        <div v-if="selectedProject" class="p-6">
          <!-- Project Header -->
          <div class="flex items-start justify-between mb-6">
            <div class="flex items-center gap-4">
              <div class="h-16 w-16 rounded-xl bg-gradient-to-br flex items-center justify-center text-2xl font-bold"
                :class="getProjectGradient(selectedProject.id)"
              >
                {{ selectedProject.name.charAt(0).toUpperCase() }}
              </div>
              <div>
                <h2 class="text-2xl font-bold">{{ selectedProject.name }}</h2>
                <p class="text-gray-400">{{ selectedProject.description || 'No description' }}</p>
                <div class="flex items-center gap-2 mt-2">
                  <UBadge size="sm" variant="soft">
                    <UIcon name="i-heroicons-folder" class="w-3 h-3 mr-1" />
                    {{ selectedProject.path }}
                  </UBadge>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UButton
                variant="soft"
                icon="i-heroicons-pencil"
                @click="editProject(selectedProject)"
              >
                Edit
              </UButton>
              <UButton
                color="error"
                variant="soft"
                icon="i-heroicons-trash"
                @click="deleteProject(selectedProject)"
              >
                Delete
              </UButton>
            </div>
          </div>

          <!-- Project Stats -->
          <div class="grid grid-cols-4 gap-4 mb-6">
            <UCard>
              <div class="flex items-center gap-3">
                <UIcon name="i-heroicons-code-branch" class="w-5 h-5 text-purple-500" />
                <div>
                  <p class="text-xs text-gray-400">Git Status</p>
                  <p class="font-medium">{{ selectedProject.branch || 'Not connected' }}</p>
                </div>
              </div>
            </UCard>
            <UCard>
              <div class="flex items-center gap-3">
                <UIcon name="i-heroicons-list-bullet" class="w-5 h-5 text-blue-500" />
                <div>
                  <p class="text-xs text-gray-400">Tasks</p>
                  <p class="font-medium">{{ selectedProject.taskCount || 0 }}</p>
                </div>
              </div>
            </UCard>
            <UCard>
              <div class="flex items-center gap-3">
                <UIcon name="i-heroicons-users" class="w-5 h-5 text-green-500" />
                <div>
                  <p class="text-xs text-gray-400">Agents</p>
                  <p class="font-medium">{{ selectedProject.agentCount || 0 }}</p>
                </div>
              </div>
            </UCard>
            <UCard>
              <div class="flex items-center gap-3">
                <UIcon name="i-heroicons-clock" class="w-5 h-5 text-amber-500" />
                <div>
                  <p class="text-xs text-gray-400">Last Active</p>
                  <p class="font-medium">{{ formatLastActive(selectedProject.lastActive) }}</p>
                </div>
              </div>
            </UCard>
          </div>

          <!-- Project Tabs -->
          <UTabs v-model="activeTab" :items="tabItems">
            <template #default="{ item }">
              <div class="mt-4">
                <!-- Research Tab -->
                <template v-if="item.key === 'research'">
                  <ProjectResearchPanel :project-path="selectedProject.path" :project-id="selectedProject.id" />
                </template>

                <!-- Git Tab -->
                <template v-else-if="item.key === 'git'">
                  <GitPanel v-if="selectedProject.gitConnected" :project-path="selectedProject.path" />
                  <div v-else class="text-center py-12">
                    <UIcon name="i-heroicons-code-branch" class="w-16 h-16 mx-auto text-gray-600 mb-4" />
                    <p class="text-gray-400 mb-4">No git repository connected</p>
                    <UButton color="primary" @click="initGit">Initialize Git</UButton>
                  </div>
                </template>

                <!-- Tasks Tab -->
                <template v-else-if="item.key === 'tasks'">
                  <TaskPanel :project-path="selectedProject.path" :project-id="selectedProject.id" />
                </template>

                <!-- Files Tab -->
                <template v-else-if="item.key === 'files'">
                  <FileBrowser :initial-path="selectedProject.path" :project-id="selectedProject.id" />
                </template>

                <!-- Agents Tab -->
                <template v-else-if="item.key === 'agents'">
                  <div class="flex items-center justify-between mb-4">
                    <h3 class="font-semibold">Project Agents</h3>
                    <UButton color="primary" icon="i-heroicons-plus" @click="spawnProjectAgent">
                      Spawn Agent
                    </UButton>
                  </div>
                  <AgentPanel
                    :agents="projectAgents"
                    :selected-agent-id="selectedAgentId"
                    @select="selectAgent"
                    @kill="killAgent"
                  />
                </template>

                <!-- Context Tab -->
                <template v-else-if="item.key === 'context'">
                  <ContextPanel :project-path="selectedProject.path" :project-id="selectedProject.id" />
                </template>

                <!-- Summary Tab -->
                <template v-else-if="item.key === 'summary'">
                  <ProjectSummaryPanel :project-path="selectedProject.path" :project-id="selectedProject.id" />
                </template>

                <!-- History Tab -->
                <template v-else-if="item.key === 'history'">
                  <ProjectActivityHistory :project-id="selectedProject.id" />
                </template>

                <!-- Settings Tab -->
                <template v-else-if="item.key === 'settings'">
                  <ProjectSettings :project="selectedProject" @save="saveProjectSettings" />
                </template>
              </div>
            </template>
          </UTabs>
        </div>

        <div v-else class="flex items-center justify-center h-full text-gray-500">
          <div class="text-center">
            <UIcon name="i-heroicons-folder" class="w-16 h-16 mx-auto mb-4" />
            <p>Select a project to view details</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Project Dialog -->
    <UModal v-model="showCreateDialog" title="Create New Project">
      <template #body>
        <div class="space-y-4">
          <UFormGroup label="Project Name" required>
            <UInput v-model="newProject.name" placeholder="My Awesome Project" />
          </UFormGroup>

          <UFormGroup label="Description">
            <UTextarea v-model="newProject.description" placeholder="Brief description..." />
          </UFormGroup>

          <UFormGroup label="Local Path" required>
            <UInput v-model="newProject.path" placeholder="/path/to/project" />
          </UFormGroup>

          <UFormGroup label="Git Repository (optional)">
            <UInput v-model="newProject.gitUrl" placeholder="https://github.com/user/repo.git" />
          </UFormGroup>
        </div>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="showCreateDialog = false">Cancel</UButton>
        <UButton color="primary" :loading="creating" @click="createProject">Create</UButton>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import GitPanel from '../components/git/GitPanel.vue';
import TaskPanel from '../components/tasks/TaskPanel.vue';
import FileBrowser from '../components/files/FileBrowser.vue';
import AgentPanel from '../components/agents/AgentPanel.vue';
import ContextPanel from '../components/context/ContextPanel.vue';
import ProjectResearchPanel from '../components/ProjectResearchPanel.vue';
import ProjectSummaryPanel from '../components/ProjectSummaryPanel.vue';
import ProjectActivityHistory from '../components/ProjectActivityHistory.vue';
import ProjectSettings from '../components/ProjectSettings.vue';

definePageMeta({
  layout: 'default'
});

// Types
interface Project {
  id: string;
  name: string;
  description?: string;
  path: string;
  gitUrl?: string;
  gitConnected?: boolean;
  branch?: string;
  agentRunning?: boolean;
  taskCount?: number;
  agentCount?: number;
  lastActive?: string;
  settings?: Record<string, any>;
}

// State
const projects = ref<Project[]>([]);
const selectedProject = ref<Project | null>(null);
const selectedAgentId = ref<string | null>(null);
const searchQuery = ref('');
const activeTab = ref('git');
const showCreateDialog = ref(false);
const creating = ref(false);
const projectAgents = ref<any[]>([]);

const newProject = ref({
  name: '',
  description: '',
  path: '',
  gitUrl: ''
});

const tabItems = [
  { key: 'research', label: 'Research', icon: 'i-heroicons-magnifying-glass' },
  { key: 'git', label: 'Git', icon: 'i-heroicons-code-branch' },
  { key: 'tasks', label: 'Tasks', icon: 'i-heroicons-list-bullet' },
  { key: 'files', label: 'Files', icon: 'i-heroicons-folder' },
  { key: 'agents', label: 'Agents', icon: 'i-heroicons-users' },
  { key: 'context', label: 'Context', icon: 'i-heroicons-window' },
  { key: 'summary', label: 'Summary', icon: 'i-heroicons-document-text' },
  { key: 'history', label: 'History', icon: 'i-heroicons-clock' },
  { key: 'settings', label: 'Settings', icon: 'i-heroicons-cog-6-tooth' },
];

// Computed
const filteredProjects = computed(() => {
  if (!searchQuery.value) return projects.value;
  const query = searchQuery.value.toLowerCase();
  return projects.value.filter(p =>
    p.name.toLowerCase().includes(query) ||
    p.path.toLowerCase().includes(query)
  );
});

// Methods
function getProjectGradient(id: string) {
  const gradients = [
    'from-blue-500 to-purple-600',
    'from-green-500 to-teal-600',
    'from-orange-500 to-red-600',
    'from-pink-500 to-rose-600',
    'from-cyan-500 to-blue-600',
    'from-violet-500 to-purple-600',
  ];
  const index = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return gradients[index % gradients.length];
}

function formatLastActive(date?: string) {
  if (!date) return 'Never';
  const d = new Date(date);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

async function fetchProjects() {
  try {
    const data = await $fetch<{ projects?: Project[] }>('/api/projects/list');
    projects.value = data.projects || [];
  } catch (error) {
    console.error('Failed to fetch projects:', error);
  }
}

function selectProject(project: Project) {
  selectedProject.value = project;
  selectedAgentId.value = null;
  fetchProjectAgents(project.id);
}

async function fetchProjectAgents(projectId: string) {
  try {
    const data = await $fetch<{ success: boolean; agents?: any[] }>(`/api/projects/${projectId}/agents`);
    projectAgents.value = data.agents || [];
  } catch (error) {
    console.error('Failed to fetch project agents:', error);
  }
}

async function createProject() {
  creating.value = true;
  try {
    const data = await $fetch<{ success: boolean; project: Project }>('/api/projects/create', {
      method: 'POST',
      body: newProject.value
    });

    if (data.success) {
      showCreateDialog.value = false;
      await fetchProjects();
      selectProject(data.project);
    }
  } catch (error) {
    console.error('Failed to create project:', error);
  } finally {
    creating.value = false;
  }
}

function editProject(project: Project) {
  // TODO: Open edit dialog
}

async function deleteProject(project: Project) {
  if (!confirm(`Delete project "${project.name}"?`)) return;

  try {
    await $fetch(`/api/projects/${project.id}`, {
      method: 'DELETE'
    });
    await fetchProjects();
    if (selectedProject.value?.id === project.id) {
      selectedProject.value = null;
    }
  } catch (error) {
    console.error('Failed to delete project:', error);
  }
}

function initGit() {
  if (!selectedProject.value) return;
  // TODO: Initialize git for project
}

function spawnProjectAgent() {
  if (!selectedProject.value) return;
  // TODO: Spawn agent for this project
}

function selectAgent(agent: any) {
  selectedAgentId.value = agent.id;
}

async function killAgent(agentId: string) {
  try {
    await $fetch(`/api/agents/${agentId}/kill`, {
      method: 'POST',
      body: { force: false, reason: 'User requested' }
    });
    if (selectedProject.value) {
      await fetchProjectAgents(selectedProject.value.id);
    }
  } catch (error) {
    console.error('Failed to kill agent:', error);
  }
}

function saveProjectSettings(settings: any) {
  // TODO: Save project settings
}

onMounted(() => {
  fetchProjects();
});
</script>
