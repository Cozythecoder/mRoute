<template>
  <div class="tool-result">
    <!-- Success State -->
    <UAlert
      v-if="isSuccess"
      color="success"
      icon="i-heroicons-check-circle"
      title="Success"
      class="mb-4"
    />

    <!-- Error State -->
    <UAlert
      v-if="isError"
      color="error"
      icon="i-heroicons-x-circle"
      :title="errorTitle"
      :description="errorMessage"
      class="mb-4"
    />

    <!-- Result Content -->
    <div v-if="hasResult && resultData" class="result-content">
      <!-- File Content -->
      <div v-if="resultType === 'file'" class="file-result">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-document-text" class="w-5 h-5 text-blue-500" />
            <span class="font-medium">{{ (resultData as FileResultData).path }}</span>
          </div>
          <div class="text-sm text-gray-500">
            {{ (resultData as FileResultData).linesRead }} / {{ (resultData as FileResultData).totalLines }} lines
          </div>
        </div>
        <pre class="code-block">{{ (resultData as FileResultData).content }}</pre>
      </div>

      <!-- File List -->
      <div v-else-if="resultType === 'file_list'" class="file-list-result">
        <div class="flex items-center justify-between mb-2">
          <span class="font-medium">{{ (resultData as FileListResultData).total }} files found</span>
          <span v-if="(resultData as FileListResultData).truncated" class="text-sm text-yellow-600">
            (truncated)
          </span>
        </div>
        <ul class="file-list">
          <li
            v-for="file in (resultData as FileListResultData).files"
            :key="file.path"
            class="file-item"
          >
            <UIcon
              :name="file.type === 'directory' ? 'i-heroicons-folder' : 'i-heroicons-document'"
              class="w-4 h-4 flex-shrink-0"
              :class="file.type === 'directory' ? 'text-yellow-500' : 'text-gray-400'"
            />
            <span class="flex-1 truncate">{{ file.path }}</span>
            <span v-if="file.size" class="text-xs text-gray-500">
              {{ formatBytes(file.size) }}
            </span>
          </li>
        </ul>
      </div>

      <!-- Search Results -->
      <div v-else-if="resultType === 'search_results'" class="search-results">
        <div class="flex items-center justify-between mb-2">
          <span class="font-medium">
            {{ (resultData as SearchResultsData).matches?.length || 0 }} matches in {{ (resultData as SearchResultsData).totalFilesSearched }} files
          </span>
          <UBadge v-if="(resultData as SearchResultsData).truncated" color="warning" size="xs">Truncated</UBadge>
        </div>
        <div class="matches-list">
          <div
            v-for="(match, index) in (resultData as SearchResultsData).matches"
            :key="index"
            class="match-item"
          >
            <div class="match-header">
              <span class="font-medium text-blue-600">{{ match.path }}</span>
              <span class="text-sm text-gray-500">Line {{ match.line }}, Col {{ match.column }}</span>
            </div>
            <div class="match-context">
              <div
                v-for="(line, lineIndex) in match.beforeContext"
                :key="`before-${lineIndex}`"
                class="context-line"
              >
                <span class="line-number">{{ match.line - match.beforeContext.length + lineIndex }}</span>
                <span class="line-content">{{ line }}</span>
              </div>
              <div class="match-line">
                <span class="line-number">{{ match.line }}</span>
                <span class="line-content highlight">{{ match.match }}</span>
              </div>
              <div
                v-for="(line, lineIndex) in match.afterContext"
                :key="`after-${lineIndex}`"
                class="context-line"
              >
                <span class="line-number">{{ match.line + lineIndex + 1 }}</span>
                <span class="line-content">{{ line }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Web Content -->
      <div v-else-if="resultType === 'web_content' || resultType === 'web_search'" class="web-result">
        <div v-if="(resultData as WebResultData).title" class="mb-2">
          <h4 class="font-medium">{{ (resultData as WebResultData).title }}</h4>
        </div>
        <div v-if="(resultData as WebResultData).url" class="text-sm text-blue-500 mb-2">
          <a :href="(resultData as WebResultData).url" target="_blank" rel="noopener">{{ (resultData as WebResultData).url }}</a>
        </div>

        <!-- Web Search Results -->
        <div v-if="resultType === 'web_search' && (resultData as WebResultData).results" class="search-results-list">
          <div
            v-for="(result, index) in (resultData as WebResultData).results"
            :key="index"
            class="search-result-item"
          >
            <a :href="result.url" target="_blank" class="result-title">{{ result.title }}</a>
            <p class="result-snippet">{{ result.snippet }}</p>
            <span class="result-url">{{ result.url }}</span>
          </div>
        </div>

        <!-- Web Content -->
        <div v-else-if="(resultData as WebResultData).content" class="web-content">
          <pre class="content-block">{{ (resultData as WebResultData).content }}</pre>
        </div>
      </div>

      <!-- Task Results -->
      <div v-else-if="resultType?.startsWith('task_')" class="task-result">
        <div class="flex items-center gap-2 mb-2">
          <UIcon name="i-heroicons-check-circle" class="w-5 h-5 text-green-500" />
          <span class="font-medium">
            {{ (resultData as TaskResultData).taskId ? `Task ${(resultData as TaskResultData).taskId}` : 'Task operation completed' }}
          </span>
        </div>
        <div v-if="(resultData as TaskResultData).subject" class="text-gray-700">{{ (resultData as TaskResultData).subject }}</div>
        <div v-if="(resultData as TaskResultData).status" class="mt-1">
          <UBadge :color="getTaskStatusColor((resultData as TaskResultData).status!)">{{ (resultData as TaskResultData).status }}</UBadge>
        </div>
        <div v-if="(resultData as TaskResultData).changes?.length" class="mt-2">
          <p class="text-sm text-gray-500">Changes:</p>
          <ul class="list-disc list-inside text-sm">
            <li v-for="change in (resultData as TaskResultData).changes" :key="change">{{ change }}</li>
          </ul>
        </div>
      </div>

      <!-- Todo Results -->
      <div v-else-if="resultType === 'todo_update'" class="todo-result">
        <div class="flex items-center gap-2 mb-2">
          <UIcon name="i-heroicons-clipboard-document-check" class="w-5 h-5 text-blue-500" />
          <span class="font-medium">{{ (resultData as TodoResultData).todos?.length || 0 }} todos updated</span>
        </div>
        <div v-if="(resultData as TodoResultData).todos?.length" class="todo-list">
          <div
            v-for="todo in (resultData as TodoResultData).todos"
            :key="todo.id"
            class="todo-item"
          >
            <UIcon
              :name="getTodoStatusIcon(todo.status)"
              class="w-4 h-4"
              :class="getTodoStatusColor(todo.status)"
            />
            <span class="flex-1">{{ todo.content }}</span>
            <UBadge v-if="todo.priority" :color="getPriorityColor(todo.priority)" size="xs">
              {{ todo.priority }}
            </UBadge>
          </div>
        </div>
      </div>

      <!-- Notebook Results -->
      <div v-else-if="resultType === 'notebook_edit'" class="notebook-result">
        <div class="flex items-center gap-2 mb-2">
          <UIcon name="i-heroicons-book-open" class="w-5 h-5 text-purple-500" />
          <span class="font-medium">Notebook edited</span>
        </div>
        <p class="text-sm text-gray-500">{{ (resultData as NotebookResultData).notebookPath }}</p>
        <p class="text-sm">
          Cell {{ (resultData as NotebookResultData).cellNumber }} {{ (resultData as NotebookResultData).editMode }}d
        </p>
        <p class="text-sm text-gray-500">
          {{ (resultData as NotebookResultData).previousCellCount }} → {{ (resultData as NotebookResultData).newCellCount }} cells
        </p>
      </div>

      <!-- Agent Results -->
      <div v-else-if="resultType === 'agent_result'" class="agent-result">
        <div class="flex items-center gap-2 mb-2">
          <UIcon name="i-heroicons-robot-face" class="w-5 h-5 text-orange-500" />
          <span class="font-medium">Agent Response</span>
        </div>
        <p class="text-sm text-gray-500 mb-2">Model: {{ (resultData as AgentResultData).model }}</p>
        <div class="agent-response">{{ (resultData as AgentResultData).response }}</div>
      </div>

      <!-- Skill Results -->
      <div v-else-if="resultType === 'skill_result'" class="skill-result">
        <div class="flex items-center gap-2 mb-2">
          <UIcon name="i-heroicons-sparkles" class="w-5 h-5 text-yellow-500" />
          <span class="font-medium">Skill: {{ (resultData as SkillResultData).skillName }}</span>
        </div>
        <pre v-if="(resultData as SkillResultData).output" class="code-block">{{ (resultData as SkillResultData).output }}</pre>
      </div>

      <!-- JSON/Generic Result -->
      <div v-else class="generic-result">
        <pre class="json-block">{{ formattedResult }}</pre>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="empty-result text-center text-gray-500 py-4">
      No result data available
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

// Type definitions for result data
interface FileResultData {
  type: 'file';
  path: string;
  content: string;
  linesRead: number;
  totalLines: number;
}

interface FileListResultData {
  type: 'file_list';
  total: number;
  truncated: boolean;
  files: Array<{
    path: string;
    type: 'file' | 'directory';
    size?: number;
  }>;
}

interface SearchMatch {
  path: string;
  line: number;
  column: number;
  match: string;
  beforeContext: string[];
  afterContext: string[];
}

interface SearchResultsData {
  type: 'search_results';
  matches: SearchMatch[];
  totalFilesSearched: number;
  truncated: boolean;
}

interface WebResultData {
  type: 'web_content' | 'web_search';
  title?: string;
  url?: string;
  content?: string;
  results?: Array<{
    title: string;
    url: string;
    snippet: string;
  }>;
}

interface TodoItem {
  id: string;
  content: string;
  status: string;
  priority?: string;
}

interface TodoResultData {
  type: 'todo_update';
  todos: TodoItem[];
}

interface NotebookResultData {
  type: 'notebook_edit';
  notebookPath: string;
  cellNumber: number;
  editMode: string;
  previousCellCount: number;
  newCellCount: number;
}

interface TaskResultData {
  type: string;
  taskId?: string;
  subject?: string;
  status?: string;
  changes?: string[];
}

interface AgentResultData {
  type: 'agent_result';
  model: string;
  response: string;
}

interface SkillResultData {
  type: 'skill_result';
  skillName: string;
  output?: string;
}

type ResultData = FileResultData | FileListResultData | SearchResultsData | WebResultData | TodoResultData | NotebookResultData | TaskResultData | AgentResultData | SkillResultData | Record<string, unknown>;

interface Props {
  result: unknown;
}

const props = defineProps<Props>();

// Computed properties for result parsing
const resultData = computed<ResultData | null>(() => {
  if (!props.result) return null;

  if (typeof props.result === 'object' && props.result !== null) {
    return props.result as ResultData;
  }

  return { value: props.result } as Record<string, unknown>;
});

const resultType = computed<string | undefined>(() => {
  if (!resultData.value) return undefined;
  return resultData.value.type as string | undefined;
});

const isSuccess = computed(() => {
  if (typeof props.result === 'object' && props.result !== null) {
    return (props.result as any).success === true;
  }
  return false;
});

const isError = computed(() => {
  if (typeof props.result === 'object' && props.result !== null) {
    return (props.result as any).success === false || (props.result as any).error !== undefined;
  }
  return false;
});

const hasResult = computed(() => {
  if (!resultData.value) return false;
  return Object.keys(resultData.value).length > 0;
});

const errorTitle = computed(() => {
  if (!isError.value) return '';
  const error = (props.result as any)?.error;
  return error?.code || 'Error';
});

const errorMessage = computed(() => {
  if (!isError.value) return '';
  const error = (props.result as any)?.error;
  return error?.message || 'An unknown error occurred';
});

const formattedResult = computed(() => {
  if (!props.result) return '';
  try {
    return JSON.stringify(props.result, null, 2);
  } catch {
    return String(props.result);
  }
});

// Helper functions
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function getTaskStatusColor(status: string): "neutral" | "primary" | "secondary" | "success" | "info" | "warning" | "error" {
  const colors: Record<string, "neutral" | "primary" | "secondary" | "success" | "info" | "warning" | "error"> = {
    pending: 'neutral',
    in_progress: 'info',
    completed: 'success',
    cancelled: 'error',
    failed: 'error',
  };
  return colors[status] || 'neutral';
}

function getTodoStatusIcon(status: string): string {
  const icons: Record<string, string> = {
    in_progress: 'i-heroicons-play',
    done: 'i-heroicons-check-circle',
    skipped: 'i-heroicons-forward',
    blocked: 'i-heroicons-lock-closed',
  };
  return icons[status] || 'i-heroicons-question-mark-circle';
}

function getTodoStatusColor(status: string): string {
  const colors: Record<string, string> = {
    in_progress: 'text-blue-500',
    done: 'text-green-500',
    skipped: 'text-yellow-500',
    blocked: 'text-red-500',
  };
  return colors[status] || 'text-gray-500';
}

function getPriorityColor(priority: string): "neutral" | "primary" | "secondary" | "success" | "info" | "warning" | "error" {
  const colors: Record<string, "neutral" | "primary" | "secondary" | "success" | "info" | "warning" | "error"> = {
    low: 'neutral',
    medium: 'warning',
    high: 'error',
  };
  return colors[priority] || 'neutral';
}
</script>

<style scoped>
.tool-result {
  @apply space-y-4;
}

.result-content {
  @apply space-y-4;
}

.code-block {
  @apply bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto text-sm font-mono;
  max-height: 400px;
  overflow-y: auto;
}

.content-block {
  @apply bg-gray-50 dark:bg-gray-800 p-4 rounded-lg text-sm whitespace-pre-wrap;
  max-height: 300px;
  overflow-y: auto;
}

.json-block {
  @apply bg-gray-50 dark:bg-gray-800 p-4 rounded-lg text-sm font-mono overflow-x-auto;
  max-height: 400px;
  overflow-y: auto;
}

/* File list styles */
.file-list {
  @apply space-y-1 max-h-60 overflow-y-auto;
}

.file-item {
  @apply flex items-center gap-2 p-2 rounded hover:bg-gray-50 dark:hover:bg-gray-800;
}

/* Search results styles */
.matches-list {
  @apply space-y-4 max-h-96 overflow-y-auto;
}

.match-item {
  @apply border-l-2 border-blue-500 pl-4;
}

.match-header {
  @apply flex items-center justify-between mb-1;
}

.match-context {
  @apply bg-gray-50 dark:bg-gray-800 rounded p-2 font-mono text-sm;
}

.context-line {
  @apply flex gap-4;
}

.line-number {
  @apply text-gray-400 w-12 text-right flex-shrink-0 select-none;
}

.line-content {
  @apply text-gray-700 dark:text-gray-300;
}

.line-content.highlight {
  @apply bg-yellow-200 dark:bg-yellow-900 px-1 rounded;
}

.match-line {
  @apply flex gap-4 bg-yellow-50 dark:bg-yellow-900/20 -mx-2 px-2;
}

/* Web search results */
.search-results-list {
  @apply space-y-3;
}

.search-result-item {
  @apply p-3 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800;
}

.result-title {
  @apply text-blue-600 font-medium hover:underline block;
}

.result-snippet {
  @apply text-sm text-gray-600 dark:text-gray-400 mt-1;
}

.result-url {
  @apply text-xs text-green-600 block mt-1;
}

/* Todo list */
.todo-list {
  @apply space-y-2;
}

.todo-item {
  @apply flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800 rounded;
}

/* Agent response */
.agent-response {
  @apply bg-gray-50 dark:bg-gray-800 p-4 rounded-lg whitespace-pre-wrap;
}
</style>
