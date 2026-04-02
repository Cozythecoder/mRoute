<template>
  <div class="transcript-search-results">
    <div
      v-for="(result, index) in results"
      :key="result.session.id"
      class="transcript-result-item"
    >
      <!-- Session Header -->
      <div
        class="session-header"
        :class="{ selected: isSessionSelected(index) }"
        @click="toggleSession(index)"
      >
        <UIcon name="i-heroicons-chat-bubble-left-right" class="session-icon" />
        <div class="session-info">
          <span class="session-title">{{ result.session.title || 'Untitled Session' }}</span>
          <span class="session-date">{{ formatDate(result.session.startedAt) }}</span>
        </div>
        <UBadge size="xs" color="primary" variant="soft">
          {{ result.totalMatches }} matches
        </UBadge>
        <UIcon
          :name="expandedSessions.has(index) ? 'i-heroicons-chevron-down' : 'i-heroicons-chevron-right'"
          class="expand-icon"
        />
      </div>

      <!-- Message List -->
      <div v-if="expandedSessions.has(index)" class="message-list">
        <div
          v-for="(match, matchIndex) in result.matches"
          :key="match.messageId"
          class="search-result-item message-item"
          :class="{ selected: isMatchSelected(index, matchIndex) }"
          @click="$emit('select', { session: result.session, match })"
        >
          <!-- Message Header -->
          <div class="message-header">
            <UBadge
              size="xs"
              :color="getRoleColor(match.role)"
              variant="soft"
            >
              {{ match.role }}
            </UBadge>
            <span class="message-time">{{ formatTime(match.timestamp) }}</span>
          </div>

          <!-- Message Snippet -->
          <div class="message-snippet">
            <SearchHighlight
              :text="match.snippet"
              :highlight-all="true"
              :query="query"
            />
          </div>

          <!-- Score Badge -->
          <div class="message-meta">
            <UBadge size="xs" color="neutral" variant="soft">
              Score: {{ Math.round(match.score) }}
            </UBadge>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import SearchHighlight from './SearchHighlight.vue';

interface TranscriptMatch {
  messageId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  timestamp: string;
  snippet: string;
  score: number;
  metadata?: Record<string, unknown>;
}

interface TranscriptSession {
  id: string;
  title?: string;
  startedAt: string;
  endedAt?: string;
  tags?: string[];
}

interface TranscriptResult {
  session: TranscriptSession;
  matches: TranscriptMatch[];
  totalMatches: number;
  relevanceScore: number;
}

const props = defineProps<{
  results: TranscriptResult[];
  selectedIndex: number;
  query: string;
}>();

const emit = defineEmits<{
  select: [item: { session: TranscriptSession; match: TranscriptMatch }];
}>();

const expandedSessions = ref<Set<number>>(new Set([0]));

const roleColors: Record<string, 'info' | 'success' | 'neutral' | 'warning'> = {
  user: 'info',
  assistant: 'success',
  system: 'neutral',
  tool: 'warning',
};

function toggleSession(index: number) {
  if (expandedSessions.value.has(index)) {
    expandedSessions.value.delete(index);
  } else {
    expandedSessions.value.add(index);
  }
}

function getRoleColor(role: string): 'info' | 'success' | 'neutral' | 'warning' {
  return roleColors[role] || 'neutral';
}

function isSessionSelected(sessionIndex: number): boolean {
  return false;
}

function isMatchSelected(sessionIndex: number, matchIndex: number): boolean {
  let globalIndex = 0;
  for (let i = 0; i < sessionIndex; i++) {
    globalIndex += props.results[i]?.matches.length || 0;
  }
  globalIndex += matchIndex;
  return globalIndex === props.selectedIndex;
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;

  return date.toLocaleDateString();
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
</script>

<style scoped>
.transcript-search-results {
  @apply divide-y divide-gray-100 dark:divide-gray-800;
}

.transcript-result-item {
  @apply border-b border-gray-100 dark:border-gray-800 last:border-0;
}

.session-header {
  @apply flex items-center gap-3 px-4 py-3 cursor-pointer;
  @apply hover:bg-gray-50 dark:hover:bg-gray-800;
  @apply transition-colors;
}

.session-icon {
  @apply w-5 h-5 text-primary-500;
}

.session-info {
  @apply flex-1 flex flex-col;
}

.session-title {
  @apply text-sm font-medium text-gray-700 dark:text-gray-300;
}

.session-date {
  @apply text-xs text-gray-500 dark:text-gray-400;
}

.expand-icon {
  @apply w-4 h-4 text-gray-400;
}

.message-list {
  @apply border-t border-gray-100 dark:border-gray-800;
}

.message-item {
  @apply pl-12 py-3 border-b border-gray-50 dark:border-gray-800/50 last:border-0;
}

.message-header {
  @apply flex items-center gap-2 mb-2;
}

.message-time {
  @apply text-xs text-gray-400;
}

.message-snippet {
  @apply text-sm text-gray-600 dark:text-gray-400;
  @apply line-clamp-3;
}

.message-meta {
  @apply mt-2 flex gap-2;
}
</style>
