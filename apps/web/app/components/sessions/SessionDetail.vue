<template>
  <div class="session-detail">
    <!-- Header -->
    <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2">
          <UButton
            icon="i-heroicons-arrow-left"
            variant="ghost"
            size="xs"
            @click="$emit('back')"
          />
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white truncate">
            {{ session?.title || 'Loading...' }}
          </h2>
        </div>
        <p v-if="session?.description" class="text-sm text-gray-500 dark:text-gray-400 truncate mt-1 ml-8">
          {{ session.description }}
        </p>
      </div>

      <div class="flex items-center gap-2">
        <UBadge v-if="session?.isArchived" color="neutral" size="sm">Archived</UBadge>
        <UDropdown :items="sessionActions">
          <UButton icon="i-heroicons-ellipsis-vertical" variant="ghost" size="sm" />
        </UDropdown>
      </div>
    </div>

    <!-- Session Stats -->
    <div v-if="session" class="flex items-center gap-4 px-4 py-2 bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 text-sm">
      <span class="flex items-center gap-1 text-gray-600 dark:text-gray-400">
        <UIcon name="i-heroicons-chat-bubble-left" class="text-xs" />
        {{ session.messages.length }} messages
      </span>
      <span v-if="session.metadata.totalCost > 0" class="flex items-center gap-1 text-gray-600 dark:text-gray-400">
        <UIcon name="i-heroicons-currency-dollar" class="text-xs" />
        ${{ session.metadata.totalCost.toFixed(4) }}
      </span>
      <span v-if="session.metadata.totalTokens > 0" class="flex items-center gap-1 text-gray-600 dark:text-gray-400">
        <UIcon name="i-heroicons-circle-stack" class="text-xs" />
        {{ session.metadata.totalTokens.toLocaleString() }} tokens
      </span>
      <span v-if="session.metadata.provider" class="flex items-center gap-1 text-gray-600 dark:text-gray-400">
        <UIcon name="i-heroicons-cpu-chip" class="text-xs" />
        {{ session.metadata.provider }}
        <span v-if="session.metadata.model" class="text-gray-400">/ {{ session.metadata.model }}</span>
      </span>
      <span class="flex items-center gap-1 text-gray-600 dark:text-gray-400">
        <UIcon name="i-heroicons-clock" class="text-xs" />
        {{ formatDate(session.updatedAt) }}
      </span>
    </div>

    <!-- Messages -->
    <div ref="messagesContainer" class="flex-1 overflow-y-auto p-4 space-y-4">
      <div v-if="loading" class="flex items-center justify-center py-8">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-2xl text-gray-400" />
      </div>

      <div v-else-if="error" class="p-4 text-center text-red-500">
        {{ error }}
        <UButton variant="ghost" @click="loadSession">Retry</UButton>
      </div>

      <template v-else-if="session">
        <div
          v-for="message in session.messages"
          :key="message.id"
          class="flex gap-3"
          :class="message.role === 'user' ? 'flex-row' : 'flex-row'"
        >
          <!-- Avatar -->
          <div class="flex-shrink-0">
            <div
              class="w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium"
              :class="getAvatarClass(message.role)"
            >
              <UIcon :name="getAvatarIcon(message.role)" class="w-4 h-4" />
            </div>
          </div>

          <!-- Message Content -->
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 mb-1">
              <span class="font-medium text-sm text-gray-900 dark:text-white">
                {{ getRoleLabel(message.role) }}
              </span>
              <span class="text-xs text-gray-500 dark:text-gray-400">
                {{ formatTime(message.timestamp) }}
              </span>
              <UDropdown
                v-if="message.role !== 'system'"
                :items="getMessageActions(message)"
              >
                <UButton icon="i-heroicons-ellipsis-horizontal" variant="ghost" size="xs" />
              </UDropdown>
            </div>

            <div
              class="prose prose-sm dark:prose-invert max-w-none"
              v-html="formatMessageContent(message.content)"
            />

            <!-- Message Metadata -->
            <div v-if="message.metadata" class="mt-2 text-xs text-gray-500 dark:text-gray-400 flex flex-wrap gap-2">
              <span v-if="message.metadata.tokens" class="flex items-center gap-1">
                <UIcon name="i-heroicons-circle-stack" class="w-3 h-3" />
                {{ message.metadata.tokens.total }} tokens
              </span>
              <span v-if="message.metadata.cost" class="flex items-center gap-1">
                <UIcon name="i-heroicons-currency-dollar" class="w-3 h-3" />
                ${{ message.metadata.cost.total.toFixed(6) }}
              </span>
              <span v-if="message.metadata.latency" class="flex items-center gap-1">
                <UIcon name="i-heroicons-bolt" class="w-3 h-3" />
                {{ message.metadata.latency }}ms
              </span>
              <span v-if="message.metadata.model" class="flex items-center gap-1">
                <UIcon name="i-heroicons-cpu-chip" class="w-3 h-3" />
                {{ message.metadata.model }}
              </span>
            </div>

            <!-- Tool Calls -->
            <div v-if="message.toolCalls && message.toolCalls.length > 0" class="mt-2">
              <div
                v-for="toolCall in message.toolCalls"
                :key="toolCall.id"
                class="p-2 bg-gray-100 dark:bg-gray-800 rounded text-sm"
              >
                <div class="font-medium text-gray-700 dark:text-gray-300">
                  Tool: {{ toolCall.function.name }}
                </div>
                <pre class="mt-1 text-xs text-gray-600 dark:text-gray-400 overflow-x-auto">{{ toolCall.function.arguments }}</pre>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- Input Area -->
    <div v-if="session && !session.isArchived" class="p-4 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
      <div class="flex gap-2">
        <UTextarea
          v-model="newMessage"
          placeholder="Type your message..."
          :rows="1"
          class="flex-1"
          @keydown.enter.prevent="sendMessage"
        />
        <UButton
          icon="i-heroicons-paper-airplane"
          color="primary"
          :loading="sending"
          :disabled="!newMessage.trim()"
          @click="sendMessage"
        />
      </div>
    </div>

    <!-- Rename Modal -->
    <UModal v-model="showRenameModal">
      <UCard>
        <template #header>
          <h3 class="text-lg font-semibold">Rename Session</h3>
        </template>
        <UInput v-model="newTitle" placeholder="Enter new title..." class="mt-2" />
        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" @click="showRenameModal = false">Cancel</UButton>
            <UButton color="primary" :loading="renaming" @click="confirmRename">Rename</UButton>
          </div>
        </template>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch, nextTick } from 'vue';

interface SessionMessage {
  id: string;
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  timestamp: string;
  metadata?: {
    model?: string;
    provider?: string;
    latency?: number;
    tokens?: { prompt: number; completion: number; total: number };
    cost?: { total: number; currency: string };
    finishReason?: string;
  };
  toolCalls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  toolCallId?: string;
}

interface Session {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  messages: SessionMessage[];
  metadata: {
    provider?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    totalCost: number;
    totalTokens: number;
    messageCount: number;
    customFields?: Record<string, unknown>;
  };
  parentId?: string;
  forkCount: number;
  isArchived: boolean;
  tags: string[];
}

const props = defineProps<{
  sessionId: string;
}>();

const emit = defineEmits<{
  back: [];
  fork: [sessionId: string];
  export: [sessionId: string];
  delete: [sessionId: string];
}>();

// State
const session = ref<Session | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const sending = ref(false);
const newMessage = ref('');
const messagesContainer = ref<HTMLElement>();

// Rename state
const showRenameModal = ref(false);
const newTitle = ref('');
const renaming = ref(false);

// Actions
const sessionActions = [
  [
    {
      label: 'Fork Session',
      icon: 'i-heroicons-code-branch',
      click: () => emit('fork', props.sessionId),
    },
    {
      label: 'Export',
      icon: 'i-heroicons-arrow-down-tray',
      click: () => emit('export', props.sessionId),
    },
    {
      label: 'Rename',
      icon: 'i-heroicons-pencil',
      click: () => {
        newTitle.value = session.value?.title || '';
        showRenameModal.value = true;
      },
    },
  ],
  [
    session.value?.isArchived
      ? {
          label: 'Unarchive',
          icon: 'i-heroicons-archive-box-arrow-up',
          click: unarchiveSession,
        }
      : {
          label: 'Archive',
          icon: 'i-heroicons-archive-box',
          click: archiveSession,
        },
    {
      label: 'Delete',
      icon: 'i-heroicons-trash',
      class: 'text-red-500',
      click: confirmDelete,
    },
  ],
];

function getMessageActions(message: SessionMessage) {
  return [
    [
      {
        label: 'Copy',
        icon: 'i-heroicons-clipboard',
        click: () => copyToClipboard(message.content),
      },
      {
        label: 'Delete',
        icon: 'i-heroicons-trash',
        class: 'text-red-500',
        click: () => deleteMessage(message.id),
      },
    ],
  ];
}

function getAvatarClass(role: string): string {
  switch (role) {
    case 'user':
      return 'bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300';
    case 'assistant':
      return 'bg-green-100 text-green-600 dark:bg-green-900 dark:text-green-300';
    case 'system':
      return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
    case 'tool':
      return 'bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-300';
    default:
      return 'bg-gray-100 text-gray-600';
  }
}

function getAvatarIcon(role: string): string {
  switch (role) {
    case 'user':
      return 'i-heroicons-user';
    case 'assistant':
      return 'i-heroicons-sparkles';
    case 'system':
      return 'i-heroicons-cog';
    case 'tool':
      return 'i-heroicons-wrench';
    default:
      return 'i-heroicons-user';
  }
}

function getRoleLabel(role: string): string {
  switch (role) {
    case 'user':
      return 'You';
    case 'assistant':
      return 'Assistant';
    case 'system':
      return 'System';
    case 'tool':
      return 'Tool';
    default:
      return role;
  }
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMessageContent(content: string): string {
  // Simple markdown-like formatting
  return content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
    .replace(/`([^`]+)`/g, '<code class="bg-gray-100 dark:bg-gray-800 px-1 rounded">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text);
  // Could add toast notification here
}

async function deleteMessage(messageId: string) {
  if (!confirm('Delete this message?')) return;
  // API endpoint would need to be implemented
}

async function archiveSession() {
  // API endpoint would need to be implemented
  if (session.value) {
    session.value.isArchived = true;
  }
}

async function unarchiveSession() {
  // API endpoint would need to be implemented
  if (session.value) {
    session.value.isArchived = false;
  }
}

async function confirmDelete() {
  if (!confirm(`Are you sure you want to delete "${session.value?.title}"? This cannot be undone.`)) {
    return;
  }
  emit('delete', props.sessionId);
}

async function confirmRename() {
  if (!newTitle.value.trim()) return;

  renaming.value = true;
  try {
    const response = await fetch(`/api/sessions/${props.sessionId}/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: newTitle.value }),
    });

    if (!response.ok) throw new Error('Failed to rename session');

    const updated = await response.json();
    if (session.value) {
      session.value.title = updated.title;
    }
    showRenameModal.value = false;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to rename';
  } finally {
    renaming.value = false;
  }
}

async function sendMessage() {
  if (!newMessage.value.trim() || !session.value) return;

  const content = newMessage.value.trim();
  newMessage.value = '';
  sending.value = true;

  try {
    // Add user message optimistically
    const tempMessage: SessionMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };
    session.value.messages.push(tempMessage);
    scrollToBottom();

    // Call API to chat and add assistant response
    const response = await fetch('/v1/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: session.value.messages
          .filter(m => !m.id.startsWith('temp-'))
          .map(m => ({ role: m.role, content: m.content })),
        provider: session.value.metadata.provider,
        model: session.value.metadata.model,
      }),
    });

    if (!response.ok) throw new Error('Failed to get response');

    const chatResponse = await response.json();

    // Reload session to get updated messages
    await loadSession();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to send message';
  } finally {
    sending.value = false;
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
}

async function loadSession() {
  loading.value = true;
  error.value = null;

  try {
    const response = await fetch(`/api/sessions/${props.sessionId}`);
    if (!response.ok) throw new Error('Failed to load session');

    session.value = await response.json();
    scrollToBottom();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load session';
  } finally {
    loading.value = false;
  }
}

// Watch for session ID changes
watch(() => props.sessionId, loadSession, { immediate: true });

// Expose
defineExpose({
  loadSession,
  refresh: loadSession,
});
</script>

<style scoped>
.session-detail {
  @apply flex flex-col h-full;
}
</style>
