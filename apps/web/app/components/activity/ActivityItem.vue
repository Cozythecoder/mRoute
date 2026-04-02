<template>
  <div
    class="activity-item"
    :class="[itemClasses, { 'expanded': isExpanded, 'compact': compact }]"
    @click="toggleExpand"
  >
    <!-- Main row -->
    <div class="item-main">
      <!-- Icon -->
      <div class="item-icon" :class="iconClass">
        <UIcon :name="iconName" class="icon-svg" />
      </div>

      <!-- Content -->
      <div class="item-content">
        <div class="item-header">
          <span class="item-type">{{ formatType(activity.type) }}</span>
          <span class="item-time" :title="fullTimestamp">{{ relativeTime }}</span>
        </div>

        <p class="item-message">{{ activity.message }}</p>

        <!-- Status badge -->
        <div class="item-badges">
          <UBadge
            :color="statusColor"
            :variant="statusVariant"
            size="xs"
            class="status-badge"
          >
            {{ formatStatus(activity.status) }}
          </UBadge>

          <UBadge
            v-if="activity.metadata?.agentName"
            color="neutral"
            variant="soft"
            size="xs"
          >
            {{ activity.metadata.agentName }}
          </UBadge>

          <UBadge
            v-if="activity.metadata?.providerName"
            color="neutral"
            variant="soft"
            size="xs"
          >
            {{ activity.metadata.providerName }}
          </UBadge>
        </div>
      </div>

      <!-- Expand indicator -->
      <UIcon
        name="i-heroicons-chevron-down"
        class="expand-icon"
        :class="{ 'expanded': isExpanded }"
      />
    </div>

    <!-- Expanded details -->
    <Transition name="expand">
      <div v-if="isExpanded && activity.metadata" class="item-details">
        <div class="details-content">
          <!-- Activity ID -->
          <div class="detail-row">
            <span class="detail-label">ID:</span>
            <code class="detail-value">{{ activity.id }}</code>
          </div>

          <!-- Timestamp -->
          <div class="detail-row">
            <span class="detail-label">Time:</span>
            <span class="detail-value">{{ fullTimestamp }}</span>
          </div>

          <!-- User -->
          <div class="detail-row">
            <span class="detail-label">User:</span>
            <span class="detail-value">{{ activity.user }}@{{ activity.hostname }}</span>
          </div>

          <!-- Agent details -->
          <template v-if="isAgentActivity">
            <div v-if="activity.metadata.agentId" class="detail-row">
              <span class="detail-label">Agent ID:</span>
              <NuxtLink
                v-if="activity.metadata.agentId"
                :to="`/agents?id=${activity.metadata.agentId}`"
                class="detail-link"
              >
                {{ activity.metadata.agentId }}
              </NuxtLink>
            </div>
            <div v-if="activity.metadata.agentType" class="detail-row">
              <span class="detail-label">Type:</span>
              <span class="detail-value">{{ activity.metadata.agentType }}</span>
            </div>
            <div v-if="activity.metadata.pid" class="detail-row">
              <span class="detail-label">PID:</span>
              <span class="detail-value">{{ activity.metadata.pid }}</span>
            </div>
          </template>

          <!-- Provider details -->
          <template v-if="isProviderActivity">
            <div v-if="activity.metadata.providerUrl" class="detail-row">
              <span class="detail-label">URL:</span>
              <span class="detail-value">{{ activity.metadata.providerUrl }}</span>
            </div>
            <div v-if="activity.metadata.modelCount" class="detail-row">
              <span class="detail-label">Models:</span>
              <span class="detail-value">{{ activity.metadata.modelCount }}</span>
            </div>
          </template>

          <!-- File details -->
          <template v-if="isFileActivity">
            <div v-if="activity.metadata.filePath" class="detail-row">
              <span class="detail-label">File:</span>
              <code class="detail-value file-path">{{ activity.metadata.filePath }}</code>
            </div>
            <div v-if="activity.metadata.changeType" class="detail-row">
              <span class="detail-label">Change:</span>
              <span class="detail-value">{{ activity.metadata.changeType }}</span>
            </div>
            <div v-if="activity.metadata.linesChanged" class="detail-row">
              <span class="detail-label">Lines:</span>
              <span class="detail-value">{{ activity.metadata.linesChanged }}</span>
            </div>
          </template>

          <!-- Chat details -->
          <template v-if="isChatActivity">
            <div v-if="activity.metadata.model" class="detail-row">
              <span class="detail-label">Model:</span>
              <span class="detail-value">{{ activity.metadata.model }}</span>
            </div>
            <div v-if="activity.metadata.provider" class="detail-row">
              <span class="detail-label">Provider:</span>
              <span class="detail-value">{{ activity.metadata.provider }}</span>
            </div>
            <div v-if="activity.metadata.tokenCount" class="detail-row">
              <span class="detail-label">Tokens:</span>
              <span class="detail-value">{{ activity.metadata.tokenCount }}</span>
            </div>
          </template>

          <!-- Tool details -->
          <template v-if="isToolActivity">
            <div v-if="activity.metadata.toolName" class="detail-row">
              <span class="detail-label">Tool:</span>
              <span class="detail-value">{{ activity.metadata.toolName }}</span>
            </div>
            <div v-if="activity.metadata.toolArgs" class="detail-row">
              <span class="detail-label">Args:</span>
              <pre class="detail-code">{{ JSON.stringify(activity.metadata.toolArgs, null, 2) }}</pre>
            </div>
          </template>

          <!-- Command details -->
          <template v-if="isCommandActivity">
            <div v-if="activity.metadata.command" class="detail-row">
              <span class="detail-label">Command:</span>
              <code class="detail-code">{{ activity.metadata.command }}</code>
            </div>
            <div v-if="activity.metadata.workingDir" class="detail-row">
              <span class="detail-label">Working Dir:</span>
              <code class="detail-value">{{ activity.metadata.workingDir }}</code>
            </div>
          </template>

          <!-- Duration -->
          <div v-if="activity.metadata.duration" class="detail-row">
            <span class="detail-label">Duration:</span>
            <span class="detail-value">{{ formatDuration(activity.metadata.duration) }}</span>
          </div>

          <!-- Error -->
          <div v-if="activity.metadata.error" class="detail-row error-row">
            <span class="detail-label">Error:</span>
            <span class="detail-value error-text">{{ activity.metadata.error }}</span>
          </div>

          <!-- Output/Result preview -->
          <div v-if="activity.metadata.output || activity.metadata.result" class="detail-row">
            <span class="detail-label">Output:</span>
            <pre class="detail-output">{{ activity.metadata.output || activity.metadata.result }}</pre>
          </div>

          <!-- Logs link -->
          <div v-if="hasLogs" class="detail-actions">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-heroicons-document-text"
              @click.stop="viewLogs"
            >
              View Logs
            </UButton>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import type { SystemActivity, ActivityType, ActivityStatus } from '~/types/activity';

interface Props {
  activity: SystemActivity;
  compact?: boolean;
}

const props = defineProps<Props>();

const isExpanded = ref(false);

function toggleExpand() {
  isExpanded.value = !isExpanded.value;
}

const itemClasses = computed(() => {
  const typeClass = `type-${props.activity.type}`;
  const statusClass = `status-${props.activity.status}`;
  return [typeClass, statusClass];
});

const iconName = computed(() => {
  const icons: Record<ActivityType | string, string> = {
    workflow_run: 'i-heroicons-play-circle',
    agent_spawn: 'i-heroicons-user-plus',
    agent_complete: 'i-heroicons-check-circle',
    agent_error: 'i-heroicons-exclamation-circle',
    agent_kill: 'i-heroicons-x-circle',
    provider_connect: 'i-heroicons-plug',
    provider_disconnect: 'i-heroicons-plug',
    provider_error: 'i-heroicons-signal-slash',
    file_edit: 'i-heroicons-pencil-square',
    file_write: 'i-heroicons-document-plus',
    file_approve: 'i-heroicons-check',
    chat_message: 'i-heroicons-chat-bubble-left',
    tool_call: 'i-heroicons-wrench',
    tool_result: 'i-heroicons-clipboard-document-check',
    command_execute: 'i-heroicons-command-line',
    bridge_start: 'i-heroicons-wifi',
    bridge_stop: 'i-heroicons-wifi-slash',
    skill_execute: 'i-heroicons-bolt',
    memory_extract: 'i-heroicons-brain',
    memory_promote: 'i-heroicons-star',
    permission_request: 'i-heroicons-shield-exclamation',
    permission_decision: 'i-heroicons-shield-check',
    pr_review: 'i-heroicons-eye',
    pr_comment: 'i-heroicons-chat-bubble-left-ellipsis',
  };
  return icons[props.activity.type] || 'i-heroicons-information-circle';
});

const iconClass = computed(() => {
  const classes: Record<ActivityType | string, string> = {
    workflow_run: 'bg-blue-500/20 text-blue-400',
    agent_spawn: 'bg-indigo-500/20 text-indigo-400',
    agent_complete: 'bg-emerald-500/20 text-emerald-400',
    agent_error: 'bg-rose-500/20 text-rose-400',
    agent_kill: 'bg-orange-500/20 text-orange-400',
    provider_connect: 'bg-cyan-500/20 text-cyan-400',
    provider_disconnect: 'bg-gray-500/20 text-gray-400',
    provider_error: 'bg-red-500/20 text-red-400',
    file_edit: 'bg-amber-500/20 text-amber-400',
    file_write: 'bg-violet-500/20 text-violet-400',
    file_approve: 'bg-emerald-500/20 text-emerald-400',
    chat_message: 'bg-purple-500/20 text-purple-400',
    tool_call: 'bg-teal-500/20 text-teal-400',
    tool_result: 'bg-teal-500/20 text-teal-400',
    command_execute: 'bg-gray-500/20 text-gray-400',
    bridge_start: 'bg-green-500/20 text-green-400',
    bridge_stop: 'bg-red-500/20 text-red-400',
    skill_execute: 'bg-yellow-500/20 text-yellow-400',
    memory_extract: 'bg-pink-500/20 text-pink-400',
    memory_promote: 'bg-yellow-500/20 text-yellow-400',
    permission_request: 'bg-orange-500/20 text-orange-400',
    permission_decision: 'bg-green-500/20 text-green-400',
    pr_review: 'bg-blue-500/20 text-blue-400',
    pr_comment: 'bg-blue-500/20 text-blue-400',
  };
  return classes[props.activity.type] || 'bg-gray-500/20 text-gray-400';
});

const statusColor = computed(() => {
  const colors: Record<ActivityStatus, 'warning' | 'primary' | 'success' | 'error' | 'neutral'> = {
    pending: 'warning',
    running: 'primary',
    success: 'success',
    error: 'error',
    cancelled: 'neutral',
  };
  return colors[props.activity.status];
});

const statusVariant = computed(() => {
  return props.activity.status === 'error' ? 'solid' : 'soft';
});

const relativeTime = computed(() => {
  const now = Date.now();
  const diff = now - props.activity.timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
});

const fullTimestamp = computed(() => {
  return new Date(props.activity.timestamp).toLocaleString();
});

const isAgentActivity = computed(() => props.activity.type.startsWith('agent_'));
const isProviderActivity = computed(() => props.activity.type.startsWith('provider_'));
const isFileActivity = computed(() => props.activity.type.startsWith('file_'));
const isChatActivity = computed(() => props.activity.type === 'chat_message');
const isToolActivity = computed(() => props.activity.type.startsWith('tool_'));
const isCommandActivity = computed(() => props.activity.type === 'command_execute');

const hasLogs = computed(() => {
  return isAgentActivity.value && props.activity.metadata?.agentId;
});

function formatType(type: ActivityType): string {
  return type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, l => l.toUpperCase());
}

function formatStatus(status: ActivityStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(0);
  return `${minutes}m ${seconds}s`;
}

function viewLogs() {
  if (props.activity.metadata?.agentId) {
    navigateTo(`/agents?id=${props.activity.metadata.agentId}&tab=logs`);
  }
}
</script>

<style scoped>
.activity-item {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  overflow: hidden;
  transition: all 0.2s ease;
  cursor: pointer;
}

.activity-item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
}

.activity-item.compact {
  border-radius: 8px;
}

.item-main {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
}

.activity-item.compact .item-main {
  padding: 0.75rem;
}

.item-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.icon-svg {
  width: 20px;
  height: 20px;
}

.item-content {
  flex: 1;
  min-width: 0;
}

.item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.375rem;
}

.item-type {
  font-size: 0.75rem;
  font-weight: 500;
  color: rgb(156 163 175);
  text-transform: uppercase;
  letter-spacing: 0.025em;
}

.item-time {
  font-size: 0.75rem;
  color: rgb(107 114 128);
}

.item-message {
  font-size: 0.875rem;
  color: white;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-badges {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.expand-icon {
  width: 16px;
  height: 16px;
  color: rgb(107 114 128);
  transition: transform 0.2s ease;
  flex-shrink: 0;
}

.expand-icon.expanded {
  transform: rotate(180deg);
}

.item-details {
  padding: 0 1rem 1rem 4rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.details-content {
  padding-top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.detail-row {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  font-size: 0.875rem;
}

.detail-label {
  color: rgb(107 114 128);
  font-weight: 500;
  flex-shrink: 0;
  min-width: 100px;
}

.detail-value {
  color: rgb(156 163 175);
  word-break: break-word;
}

.detail-value.file-path {
  font-family: ui-monospace, monospace;
  font-size: 0.75rem;
}

.detail-link {
  color: rgb(59 130 246);
  text-decoration: none;
}

.detail-link:hover {
  text-decoration: underline;
}

.detail-code {
  font-family: ui-monospace, monospace;
  font-size: 0.75rem;
  background: rgba(0, 0, 0, 0.3);
  padding: 0.5rem;
  border-radius: 4px;
  max-height: 100px;
  overflow: auto;
  flex: 1;
  color: rgb(156 163 175);
}

.detail-output {
  font-family: ui-monospace, monospace;
  font-size: 0.75rem;
  background: rgba(0, 0, 0, 0.3);
  padding: 0.5rem;
  border-radius: 4px;
  max-height: 150px;
  overflow: auto;
  flex: 1;
  color: rgb(156 163 175);
  white-space: pre-wrap;
  word-break: break-word;
}

.error-row {
  background: rgba(239, 68, 68, 0.1);
  padding: 0.5rem;
  border-radius: 6px;
  margin: 0.25rem 0;
}

.error-text {
  color: rgb(239 68 68);
}

.detail-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

/* Transitions */
.expand-enter-active,
.expand-leave-active {
  transition: all 0.2s ease;
}

.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* Status indicators */
.status-pending .item-icon {
  animation: pulse-amber 2s ease-in-out infinite;
}

.status-running .item-icon {
  animation: pulse-blue 2s ease-in-out infinite;
}

@keyframes pulse-amber {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

@keyframes pulse-blue {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}
</style>
