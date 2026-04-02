<template>
  <div class="permissions-page">
    <!-- Page Header -->
    <div class="page-header">
      <div class="header-content">
        <div class="header-text">
          <h1 class="page-title">
            <span class="gradient-text">Permissions</span>
          </h1>
          <p class="page-subtitle">Manage access controls and approval workflows</p>
        </div>
        <div class="header-actions">
          <button class="action-btn glass" @click="refreshPermissions">
            <Icon icon="refresh" :size="16" />
          </button>
          <button class="primary-btn gradient-border" @click="createRule">
            <span class="btn-glow"></span>
            <Icon icon="plus" :size="16" />
            <span class="btn-text">New Rule</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Stats Row -->
    <div class="stats-row">
      <div
        v-for="(stat, index) in permissionStats"
        :key="stat.label"
        class="stat-card glass"
        :class="{ warning: stat.warning }"
        :style="{ '--index': index }"
      >
        <div class="stat-icon" :class="stat.color">
          <Icon :icon="stat.icon" :size="20" />
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ stat.value }}</span>
          <span class="stat-label">{{ stat.label }}</span>
        </div>
        <div v-if="stat.trend" class="stat-trend" :class="stat.trendClass">
          <Icon :icon="stat.trendIcon" :size="12" />
          <span>{{ stat.trend }}</span>
        </div>
      </div>
    </div>

    <!-- Main Content -->
    <div class="content-grid">
      <!-- Pending Approvals -->
      <div class="approvals-section">
        <div class="section-header">
          <div class="section-title">
            <Icon icon="inbox" :size="18" />
            <span>Pending Approvals</span>
            <span class="badge">{{ pendingApprovals.length }}</span>
          </div>
          <button class="section-action" @click="approveAll">
            <Icon icon="check" :size="14" />
            <span>Approve All</span>
          </button>
        </div>

        <div class="approvals-list">
          <div
            v-for="(approval, index) in pendingApprovals"
            :key="approval.id"
            class="approval-card glass"
            :style="{ '--index': index }"
          >
            <div class="approval-header">
              <div class="approval-avatar" :style="{ background: approval.requesterColor }">
                {{ approval.requester.charAt(0) }}
              </div>
              <div class="approval-info">
                <span class="approval-requester">{{ approval.requester }}</span>
                <span class="approval-time">{{ approval.timestamp }}</span>
              </div>
              <div class="approval-urgency" :class="approval.urgency">
                {{ approval.urgency }}
              </div>
            </div>

            <div class="approval-content">
              <h4 class="approval-title">{{ approval.title }}</h4>
              <p class="approval-description">{{ approval.description }}</p>
              <div class="approval-resources">
                <div
                  v-for="resource in approval.resources"
                  :key="resource"
                  class="resource-tag"
                >
                  <Icon :icon="resource.includes('file') ? 'file' : resource.includes('api') ? 'server' : 'lock'" :size="12" />
                  <span>{{ resource }}</span>
                </div>
              </div>
            </div>

            <div class="approval-actions">
              <button class="btn-approve" @click="approveRequest(approval)">
                <Icon icon="check" :size="14" />
                <span>Approve</span>
              </button>
              <button class="btn-deny" @click="denyRequest(approval)">
                <Icon icon="close" :size="14" />
                <span>Deny</span>
              </button>
              <button class="btn-details" @click="viewDetails(approval)">
                <Icon icon="eye" :size="14" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column -->
      <div class="right-column">
        <!-- Permission Rules -->
        <div class="rules-section">
          <div class="section-header">
            <div class="section-title">
              <Icon icon="shield" :size="18" />
              <span>Permission Rules</span>
            </div>
            <button class="section-action" @click="editRules">
              <Icon icon="edit" :size="14" />
            </button>
          </div>

          <div class="rules-list">
            <div
              v-for="(rule, index) in permissionRules"
              :key="rule.id"
              class="rule-card glass"
              :class="{ active: rule.enabled }"
              :style="{ '--index': index }"
            >
              <div class="rule-header">
                <div class="rule-icon" :class="rule.type">
                  <Icon :icon="getRuleIcon(rule.type)" :size="16" />
                </div>
                <div class="rule-info">
                  <span class="rule-name">{{ rule.name }}</span>
                  <span class="rule-scope">{{ rule.scope }}</span>
                </div>
                <label class="rule-toggle">
                  <input
                    type="checkbox"
                    :checked="rule.enabled"
                    @change="toggleRule(rule)"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>
              <div class="rule-description">{{ rule.description }}</div>
              <div class="rule-conditions">
                <div
                  v-for="condition in rule.conditions"
                  :key="condition"
                  class="condition-tag"
                >
                  {{ condition }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Approval History -->
        <div class="history-section">
          <div class="section-header">
            <div class="section-title">
              <Icon icon="history" :size="18" />
              <span>History</span>
            </div>
            <button class="section-action" @click="clearHistory">
              <Icon icon="trash" :size="14" />
            </button>
          </div>

          <div class="history-timeline">
            <div
              v-for="(item, index) in approvalHistory"
              :key="item.id"
              class="history-item"
              :class="item.action"
              :style="{ '--index': index }"
            >
              <div class="history-dot" :class="item.action"></div>
              <div class="history-line" v-if="index < approvalHistory.length - 1"></div>
              <div class="history-content">
                <div class="history-header">
                  <span class="history-action">{{ item.action }}d</span>
                  <span class="history-title">{{ item.title }}</span>
                </div>
                <div class="history-meta">
                  <span class="history-actor">by {{ item.actor }}</span>
                  <span class="history-time">{{ item.timestamp }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Rule Editor Dialog -->
    <Teleport to="body">
      <div v-if="showRuleEditor" class="dialog-overlay" @click="showRuleEditor = false">
        <div class="dialog glass" @click.stop>
          <div class="dialog-header">
            <h3 class="dialog-title">Edit Permission Rule</h3>
            <button class="dialog-close" @click="showRuleEditor = false">
              <Icon icon="close" :size="18" />
            </button>
          </div>
          <div class="dialog-body">
            <div class="form-group">
              <label class="form-label">Rule Name</label>
              <input v-model="editingRule.name" type="text" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">Description</label>
              <textarea v-model="editingRule.description" class="form-textarea" rows="3"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Scope</label>
              <select v-model="editingRule.scope" class="form-select">
                <option value="Global">Global</option>
                <option value="Project">Project</option>
                <option value="Team">Team</option>
                <option value="User">User</option>
              </select>
            </div>
          </div>
          <div class="dialog-footer">
            <button class="btn-secondary" @click="showRuleEditor = false">Cancel</button>
            <button class="btn-primary" @click="saveRule">
              <Icon icon="save" :size="14" />
              <span>Save Rule</span>
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import Icon from '../components/ui/Icon.vue'

interface Approval {
  id: string
  requester: string
  requesterColor: string
  timestamp: string
  title: string
  description: string
  resources: string[]
  urgency: 'low' | 'medium' | 'high' | 'critical'
}

interface PermissionRule {
  id: string
  name: string
  type: 'access' | 'action' | 'resource'
  scope: string
  description: string
  enabled: boolean
  conditions: string[]
}

interface HistoryItem {
  id: string
  action: 'approve' | 'deny'
  title: string
  actor: string
  timestamp: string
}

// State
const showRuleEditor = ref(false)
const editingRule = reactive<Partial<PermissionRule>>({})

// Data
const permissionStats = [
  { label: 'Pending', value: '5', icon: 'inbox', color: 'amber', warning: true, trend: '+2 today', trendClass: 'up', trendIcon: 'arrowUp' },
  { label: 'Approved Today', value: '12', icon: 'checkCircle', color: 'emerald', trend: '+4 from yesterday', trendClass: 'up', trendIcon: 'arrowUp' },
  { label: 'Active Rules', value: '8', icon: 'shield', color: 'cyan' },
  { label: 'Denied (7d)', value: '3', icon: 'alertTriangle', color: 'red' },
]

const pendingApprovals: Approval[] = [
  {
    id: '1',
    requester: 'Alex Chen',
    requesterColor: '#06b6d4',
    timestamp: '5 min ago',
    title: 'Access to production database',
    description: 'Requesting temporary read access to debug the migration issue in the user accounts table.',
    resources: ['Database: production', 'Table: users'],
    urgency: 'high',
  },
  {
    id: '2',
    requester: 'Sarah Miller',
    requesterColor: '#ec4899',
    timestamp: '15 min ago',
    title: 'API key for external integration',
    description: 'Need API key for integrating with the new payment processor webhook system.',
    resources: ['API Keys', 'Scope: payments.write'],
    urgency: 'medium',
  },
  {
    id: '3',
    requester: 'Mike Johnson',
    requesterColor: '#10b981',
    timestamp: '1 hour ago',
    title: 'Deploy to staging environment',
    description: 'Requesting deployment approval for the feature branch with the new dashboard widgets.',
    resources: ['Environment: staging', 'Service: web'],
    urgency: 'low',
  },
  {
    id: '4',
    requester: 'DevOps Bot',
    requesterColor: '#8b5cf6',
    timestamp: '2 hours ago',
    title: 'Auto-scaling threshold adjustment',
    description: 'Request to increase auto-scaling threshold due to predicted traffic spike.',
    resources: ['Infrastructure', 'Region: us-east-1'],
    urgency: 'critical',
  },
  {
    id: '5',
    requester: 'Emily Davis',
    requesterColor: '#f59e0b',
    timestamp: '3 hours ago',
    title: 'Access to logs for debugging',
    description: 'Requesting access to application logs from 2024-04-01 for investigating the timeout issue.',
    resources: ['Logs', 'Service: api-gateway'],
    urgency: 'medium',
  },
]

const permissionRules: PermissionRule[] = [
  {
    id: '1',
    name: 'Require MFA for Admin',
    type: 'access',
    scope: 'Global',
    description: 'Multi-factor authentication required for all admin-level access',
    enabled: true,
    conditions: ['role:admin', 'mfa:required'],
  },
  {
    id: '2',
    name: 'Rate Limit Protection',
    type: 'action',
    scope: 'API',
    description: 'Apply rate limiting to prevent abuse on sensitive endpoints',
    enabled: true,
    conditions: ['endpoint:/api/v1/*', 'rate:100/min'],
  },
  {
    id: '3',
    name: 'Production Freeze',
    type: 'resource',
    scope: 'Production',
    description: 'Block deployments during maintenance windows',
    enabled: false,
    conditions: ['time:weekend', 'env:production'],
  },
  {
    id: '4',
    name: 'Audit Sensitive Data',
    type: 'action',
    scope: 'Global',
    description: 'Log all access to personally identifiable information',
    enabled: true,
    conditions: ['data:PII', 'audit:required'],
  },
]

const approvalHistory: HistoryItem[] = [
  { id: 'h1', action: 'approve', title: 'Database access request', actor: 'Admin', timestamp: '10 min ago' },
  { id: 'h2', action: 'deny', title: 'Unscoped API key request', actor: 'Security Team', timestamp: '25 min ago' },
  { id: 'h3', action: 'approve', title: 'Feature flag toggle', actor: 'Product Lead', timestamp: '1 hour ago' },
  { id: 'h4', action: 'approve', title: 'New integration setup', actor: 'Admin', timestamp: '2 hours ago' },
  { id: 'h5', action: 'deny', title: 'Production deploy (no review)', actor: 'Auto', timestamp: '3 hours ago' },
]

// Methods
function refreshPermissions() {
  console.log('Refreshing permissions...')
}

function createRule() {
  editingRule.id = ''
  editingRule.name = ''
  editingRule.description = ''
  editingRule.scope = 'Global'
  editingRule.type = 'access'
  editingRule.enabled = true
  editingRule.conditions = []
  showRuleEditor.value = true
}

function editRules() {
  if (permissionRules.length > 0) {
    Object.assign(editingRule, permissionRules[0])
    showRuleEditor.value = true
  }
}

function saveRule() {
  console.log('Saving rule:', editingRule)
  showRuleEditor.value = false
}

function toggleRule(rule: PermissionRule) {
  rule.enabled = !rule.enabled
}

function getRuleIcon(type: string): string {
  const icons: Record<string, string> = {
    access: 'lock',
    action: 'zap',
    resource: 'database',
  }
  return icons[type] || 'shield'
}

function approveRequest(approval: Approval) {
  console.log('Approving:', approval.id)
}

function denyRequest(approval: Approval) {
  console.log('Denying:', approval.id)
}

function approveAll() {
  console.log('Approving all pending requests')
}

function viewDetails(approval: Approval) {
  console.log('Viewing details:', approval.id)
}

function clearHistory() {
  console.log('Clearing history')
}

definePageMeta({
  layout: 'default',
})
</script>

<style scoped>
.permissions-page {
  max-width: 1400px;
  margin: 0 auto;
  padding: 24px;
  min-height: 100vh;
  background: #0a0a0f;
  color: white;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes slideUp {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.glass {
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.gradient-text {
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: shimmer 8s linear infinite;
}

/* Page Header */
.page-header {
  margin-bottom: 24px;
  animation: fadeIn 0.6s ease-out, slideUp 0.6s ease-out;
}

.header-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.header-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-title {
  font-size: 36px;
  font-weight: 700;
  letter-spacing: -0.03em;
  margin: 0;
  line-height: 1.1;
}

.page-subtitle {
  font-size: 14px;
  color: #a1a1aa;
  margin: 0;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.3s ease;
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.action-btn:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  box-shadow: 0 0 20px rgba(6, 182, 212, 0.15);
}

.primary-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%);
  color: white;
  font-size: 14px;
  font-weight: 500;
  border: 1px solid rgba(6, 182, 212, 0.3);
  cursor: pointer;
  overflow: hidden;
  transition: all 0.3s ease;
}

.btn-glow {
  position: absolute;
  inset: -2px;
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  border-radius: 12px;
  opacity: 0;
  z-index: -1;
  filter: blur(8px);
  transition: opacity 0.3s ease;
  animation: shimmer 3s linear infinite;
}

.primary-btn:hover {
  transform: translateY(-2px);
  border-color: rgba(6, 182, 212, 0.5);
  box-shadow: 0 8px 32px rgba(6, 182, 212, 0.25);
}

.primary-btn:hover .btn-glow {
  opacity: 0.5;
}

/* Stats Row */
.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 32px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  border-radius: 12px;
  position: relative;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.stat-card.warning {
  border-color: rgba(245, 158, 11, 0.3);
}

.stat-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  color: white;
}

.stat-icon.amber {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(245, 158, 11, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(245, 158, 11, 0.2);
}

.stat-icon.emerald {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(16, 185, 129, 0.2);
}

.stat-icon.cyan {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(6, 182, 212, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(6, 182, 212, 0.2);
}

.stat-icon.red {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(239, 68, 68, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(239, 68, 68, 0.2);
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: white;
  letter-spacing: -0.02em;
}

.stat-label {
  font-size: 12px;
  color: #71717a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.stat-trend {
  position: absolute;
  top: 12px;
  right: 12px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 500;
}

.stat-trend.up {
  color: #10b981;
}

/* Content Grid */
.content-grid {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr;
  gap: 24px;
}

/* Section Header */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 600;
  color: white;
}

.badge {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 8px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  color: #0a0a0f;
  background: #f59e0b;
}

.section-action {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}

.section-action:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  background: rgba(6, 182, 212, 0.05);
}

/* Approval Cards */
.approvals-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.approval-card {
  padding: 20px;
  border-radius: 16px;
  transition: all 0.3s ease;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both, slideUp 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.approval-card:hover {
  border-color: rgba(6, 182, 212, 0.2);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
}

.approval-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.approval-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  color: white;
}

.approval-info {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.approval-requester {
  font-size: 14px;
  font-weight: 500;
  color: white;
}

.approval-time {
  font-size: 12px;
  color: #52525b;
}

.approval-urgency {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.approval-urgency.low {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.approval-urgency.medium {
  color: #06b6d4;
  background: rgba(6, 182, 212, 0.1);
}

.approval-urgency.high {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
}

.approval-urgency.critical {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

.approval-content {
  margin-bottom: 16px;
}

.approval-title {
  font-size: 15px;
  font-weight: 600;
  color: white;
  margin: 0 0 8px 0;
}

.approval-description {
  font-size: 13px;
  color: #a1a1aa;
  line-height: 1.5;
  margin: 0 0 12px 0;
}

.approval-resources {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.resource-tag {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 11px;
  color: #71717a;
  background: rgba(255, 255, 255, 0.04);
}

.approval-actions {
  display: flex;
  gap: 8px;
}

.btn-approve,
.btn-deny,
.btn-details {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
}

.btn-approve {
  color: white;
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.3) 100%);
  border: 1px solid rgba(16, 185, 129, 0.4);
}

.btn-approve:hover {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.3) 0%, rgba(16, 185, 129, 0.4) 100%);
  box-shadow: 0 4px 20px rgba(16, 185, 129, 0.2);
}

.btn-deny {
  color: white;
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(239, 68, 68, 0.2) 100%);
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.btn-deny:hover {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(239, 68, 68, 0.3) 100%);
  box-shadow: 0 4px 20px rgba(239, 68, 68, 0.2);
}

.btn-details {
  color: #71717a;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  padding: 8px;
}

.btn-details:hover {
  color: white;
  border-color: rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.04);
}

/* Rules Section */
.rules-section {
  margin-bottom: 32px;
}

.rules-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rule-card {
  padding: 16px;
  border-radius: 12px;
  transition: all 0.3s ease;
  opacity: 0.7;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.rule-card.active {
  opacity: 1;
  border-color: rgba(6, 182, 212, 0.2);
}

.rule-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.rule-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: white;
}

.rule-icon.access {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(245, 158, 11, 0.05) 100%);
}

.rule-icon.action {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(6, 182, 212, 0.05) 100%);
}

.rule-icon.resource {
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.2) 0%, rgba(139, 92, 246, 0.05) 100%);
}

.rule-info {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.rule-name {
  font-size: 14px;
  font-weight: 500;
  color: white;
}

.rule-scope {
  font-size: 11px;
  color: #71717a;
}

.rule-toggle {
  position: relative;
  display: inline-block;
  width: 44px;
  height: 24px;
}

.rule-toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: absolute;
  cursor: pointer;
  inset: 0;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 24px;
  transition: 0.3s;
}

.toggle-slider::before {
  position: absolute;
  content: '';
  height: 18px;
  width: 18px;
  left: 3px;
  bottom: 3px;
  background: white;
  border-radius: 50%;
  transition: 0.3s;
}

input:checked + .toggle-slider {
  background: rgba(6, 182, 212, 0.5);
}

input:checked + .toggle-slider::before {
  transform: translateX(20px);
}

.rule-description {
  font-size: 12px;
  color: #71717a;
  line-height: 1.5;
  margin-bottom: 10px;
}

.rule-conditions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.condition-tag {
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 10px;
  color: #a1a1aa;
  background: rgba(255, 255, 255, 0.04);
}

/* History Section */
.history-timeline {
  position: relative;
  padding-left: 24px;
}

.history-item {
  position: relative;
  padding-bottom: 20px;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.history-dot {
  position: absolute;
  left: -20px;
  top: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.history-dot.approve {
  background: #10b981;
  box-shadow: 0 0 8px rgba(16, 185, 129, 0.5);
}

.history-dot.deny {
  background: #ef4444;
  box-shadow: 0 0 8px rgba(239, 68, 68, 0.5);
}

.history-line {
  position: absolute;
  left: -15px;
  top: 18px;
  width: 2px;
  height: calc(100% - 10px);
  background: rgba(255, 255, 255, 0.06);
}

.history-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.history-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.history-action {
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.history-action:where(.approve) {
  color: #10b981;
}

.history-action:where(.deny) {
  color: #ef4444;
}

.history-title {
  font-size: 13px;
  color: white;
}

.history-meta {
  display: flex;
  gap: 8px;
  font-size: 11px;
  color: #52525b;
}

/* Dialog */
.dialog-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(4px);
  z-index: 100;
  padding: 20px;
}

.dialog {
  width: 100%;
  max-width: 500px;
  border-radius: 20px;
  overflow: hidden;
  animation: slideUp 0.3s ease-out;
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.dialog-title {
  font-size: 18px;
  font-weight: 600;
  color: white;
  margin: 0;
}

.dialog-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: #71717a;
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.dialog-close:hover {
  color: white;
  background: rgba(255, 255, 255, 0.06);
}

.dialog-body {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-label {
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
}

.form-input,
.form-textarea,
.form-select {
  padding: 12px 16px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(0, 0, 0, 0.3);
  color: white;
  font-size: 14px;
  transition: all 0.3s ease;
}

.form-input:focus,
.form-textarea:focus,
.form-select:focus {
  outline: none;
  border-color: rgba(6, 182, 212, 0.4);
  box-shadow: 0 0 0 3px rgba(6, 182, 212, 0.1);
}

.form-textarea {
  resize: vertical;
  font-family: inherit;
}

.form-select {
  cursor: pointer;
}

.form-select option {
  background: #0a0a0f;
  color: white;
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 20px 24px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.btn-secondary {
  padding: 10px 18px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-secondary:hover {
  color: white;
  border-color: rgba(255, 255, 255, 0.15);
  background: rgba(255, 255, 255, 0.04);
}

.btn-primary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 18px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: white;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(59, 130, 246, 0.2) 100%);
  border: 1px solid rgba(6, 182, 212, 0.4);
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-primary:hover {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.3) 0%, rgba(59, 130, 246, 0.3) 100%);
  box-shadow: 0 4px 20px rgba(6, 182, 212, 0.2);
}

/* Responsive */
@media (max-width: 1200px) {
  .stats-row {
    grid-template-columns: repeat(2, 1fr);
  }

  .content-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .stats-row {
    grid-template-columns: 1fr;
  }
}
</style>
