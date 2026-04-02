// Agent Components
export { default as AgentCard } from './AgentCard.vue';
export { default as AgentList } from './AgentList.vue';
export { default as AgentDetail } from './AgentDetail.vue';
export { default as AgentPanel } from './AgentPanel.vue';
export { default as AgentStatusBadge } from './AgentStatusBadge.vue';
export { default as AgentActivityLog } from './AgentActivityLog.vue';
export { default as AgentStats } from './AgentStats.vue';
export { default as SpawnAgentDialog } from './SpawnAgentDialog.vue';

// Real Agent Components
export { default as RealAgentPanel } from './RealAgentPanel.vue';
export { default as RealAgentDetail } from './RealAgentDetail.vue';

// Types
export type { Agent, AgentCapabilities } from './AgentCard.vue';
export type { ActivityLogEntry } from './AgentActivityLog.vue';
export type { AgentStatsData } from './AgentStats.vue';
export type { SpawnConfig } from './SpawnAgentDialog.vue';
export type { AgentStatus } from './AgentStatusBadge.vue';
