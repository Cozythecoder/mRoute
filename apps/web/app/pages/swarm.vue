<template>
  <div class="swarm-page">
    <!-- Hero Header -->
    <div class="hero-section">
      <div class="hero-content">
        <div class="hero-text">
          <h1 class="hero-title">
            <span class="gradient-text">Swarm</span>
          </h1>
          <p class="hero-subtitle">Multi-agent orchestration with intelligent task distribution</p>
        </div>
        <div class="hero-actions">
          <button class="spawn-btn gradient-border" @click="showSpawnDialog = true">
            <span class="btn-glow" />
            <Icon icon="plus" :size="16" />
            <span class="btn-text">Spawn Swarm</span>
          </button>
        </div>
      </div>

      <!-- Stats Row -->
      <div class="hero-stats">
        <div class="hero-stat">
          <div class="stat-icon glass cyan">
            <Icon icon="activity" :size="18" />
          </div>
          <div class="stat-content">
            <span class="stat-value">{{ activeSwarms }}</span>
            <span class="stat-label">Active Swarms</span>
          </div>
        </div>
        <div class="hero-stat">
          <div class="stat-icon glass blue">
            <Icon icon="users" :size="18" />
          </div>
          <div class="stat-content">
            <span class="stat-value">{{ totalAgents }}</span>
            <span class="stat-label">Total Agents</span>
          </div>
        </div>
        <div class="hero-stat">
          <div class="stat-icon glass emerald">
            <Icon icon="play" :size="18" />
          </div>
          <div class="stat-content">
            <span class="stat-value">{{ runningTasks }}</span>
            <span class="stat-label">Running Tasks</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Main Content Grid -->
    <div class="swarm-grid">
      <!-- Left Column: Topology & Agents -->
      <div class="swarm-main">
        <!-- Topology Visualization -->
        <div class="topology-section glass-card">
          <div class="section-header">
            <div class="section-title">
              <div class="title-icon cyan">
                <Icon icon="share" :size="18" />
              </div>
              <div>
                <h3>Swarm Topology</h3>
                <p class="section-subtitle">Real-time agent connections</p>
              </div>
            </div>
            <div class="topology-legend">
              <div class="legend-item">
                <span class="legend-dot cyan" />
                <span>Active</span>
              </div>
              <div class="legend-item">
                <span class="legend-dot amber" />
                <span>Syncing</span>
              </div>
              <div class="legend-item">
                <span class="legend-dot slate" />
                <span>Idle</span>
              </div>
            </div>
          </div>

          <!-- SVG Topology -->
          <div class="topology-canvas">
            <svg
              ref="topologySvg"
              class="topology-svg"
              viewBox="0 0 800 500"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <!-- Glow Filter -->
                <filter id="nodeGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="4" result="coloredBlur" />
                  <feMerge>
                    <feMergeNode in="coloredBlur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                <!-- Gradient for connections -->
                <linearGradient id="connectionGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.8" />
                  <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.8" />
                </linearGradient>

                <!-- Animated data flow pattern -->
                <pattern id="dataFlow" width="20" height="4" patternUnits="userSpaceOnUse">
                  <rect width="8" height="2" y="1" fill="#06b6d4" rx="1">
                    <animate attributeName="x" from="0" to="20" dur="1s" repeatCount="indefinite" />
                  </rect>
                </pattern>
              </defs>

              <!-- Background Grid -->
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" stroke-width="0.5" />
              </pattern>
              <rect width="100%" height="100%" fill="url(#grid)" />

              <!-- Connection Lines with Animation -->
              <g class="connections">
                <line
                  v-for="(connection, index) in connections"
                  :key="index"
                  :x1="getNodeX(connection.from)"
                  :y1="getNodeY(connection.from)"
                  :x2="getNodeX(connection.to)"
                  :y2="getNodeY(connection.to)"
                  :stroke="getConnectionStyle(connection)"
                  stroke-width="2"
                  stroke-linecap="round"
                />
                <!-- Animated overlay for active connections -->
                <line
                  v-for="(connection, index) in activeConnections"
                  :key="`anim-${index}`"
                  :x1="getNodeX(connection.from)"
                  :y1="getNodeY(connection.from)"
                  :x2="getNodeX(connection.to)"
                  :y2="getNodeY(connection.to)"
                  stroke="url(#connectionGradient)"
                  stroke-width="2"
                  stroke-dasharray="8,12"
                  stroke-linecap="round"
                  class="data-flow-line"
                />
              </g>

              <!-- Agent Nodes -->
              <g
                v-for="agent in swarmAgents"
                :key="agent.id"
                class="agent-node"
                :class="{ selected: selectedAgent?.id === agent.id }"
                :transform="`translate(${agentPositions[agent.id]?.x}, ${agentPositions[agent.id]?.y})`"
                @click="selectAgent(agent)"
              >
                <!-- Outer Ring -->
                <circle
                  :r="42"
                  fill="none"
                  :stroke="getStatusColor(agent.status)"
                  stroke-width="1"
                  stroke-opacity="0.3"
                  class="outer-ring"
                />

                <!-- Status Ring -->
                <circle
                  :r="38"
                  fill="none"
                  :stroke="getStatusColor(agent.status)"
                  stroke-width="2"
                  stroke-dasharray="238"
                  :stroke-dashoffset="getProgressOffset(agent)"
                  class="progress-ring"
                />

                <!-- Glass Circle -->
                <circle
                  :r="32"
                  :fill="getNodeFill(agent)"
                  :stroke="getNodeStroke(agent)"
                  stroke-width="1"
                  class="node-circle"
                  filter="url(#nodeGlow)"
                />

                <!-- Agent Icon -->
                <foreignObject x="-12" y="-12" width="24" height="24">
                  <div class="node-icon">
                    <Icon :icon="getAgentIcon(agent.type)" :size="16" :color="getStatusColor(agent.status)" />
                  </div>
                </foreignObject>

                <!-- Role Badge -->
                <g :transform="`translate(0, -50)`">
                  <rect
                    x="-30"
                    y="-12"
                    width="60"
                    height="24"
                    rx="12"
                    :fill="getRoleColor(agent.role)"
                    fill-opacity="0.2"
                    :stroke="getRoleColor(agent.role)"
                    stroke-width="1"
                    stroke-opacity="0.5"
                  />
                  <text
                    y="4"
                    text-anchor="middle"
                    :fill="getRoleColor(agent.role)"
                    font-size="10"
                    font-weight="600"
                  >
                    {{ agent.role }}
                  </text>
                </g>

                <!-- Connection Count Badge -->
                <g :transform="`translate(28, 28)`">
                  <circle r="10" fill="#0a0a0f" stroke="rgba(255,255,255,0.2)" stroke-width="1" />
                  <text y="3" text-anchor="middle" fill="#a1a1aa" font-size="8" font-weight="600">
                    {{ getConnectionCount(agent.id) }}
                  </text>
                </g>

                <!-- Agent Label -->
                <text :y="55" text-anchor="middle" fill="#e4e4e7" font-size="12" font-weight="500">
                  {{ agent.name }}
                </text>
              </g>
            </svg>

            <!-- Hover Info -->
            <div v-if="hoveredAgent" class="agent-hover-info glass">
              <div class="hover-header">
                <span class="hover-name">{{ hoveredAgent.name }}</span>
                <span class="hover-status" :class="hoveredAgent.status">{{ hoveredAgent.status }}</span>
              </div>
              <div class="hover-stats">
                <div class="hover-stat">
                  <Icon icon="cpu" :size="12" />
                  <span>{{ Math.round(hoveredAgent.workload * 100) }}% load</span>
                </div>
                <div class="hover-stat">
                  <Icon icon="checkCircle" :size="12" />
                  <span>{{ hoveredAgent.tasksCompleted }} tasks</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Agent Cards Grid -->
        <div class="agents-section">
          <div class="section-header compact">
            <div class="section-title">
              <div class="title-icon blue">
                <Icon icon="users" :size="16" />
              </div>
              <h3>Active Agents</h3>
            </div>
            <span class="agent-count">{{ swarmAgents.length }} agents</span>
          </div>

          <div class="agents-grid">
            <div
              v-for="agent in swarmAgents"
              :key="agent.id"
              class="agent-card glass"
              :class="{ selected: selectedAgent?.id === agent.id, [agent.status]: true }"
              @click="selectAgent(agent)"
            >
              <div class="agent-card-header">
                <div class="agent-avatar" :class="agent.role">
                  <Icon :icon="getAgentIcon(agent.type)" :size="20" />
                </div>
                <div class="agent-meta">
                  <span class="agent-name">{{ agent.name }}</span>
                  <span class="agent-role">{{ agent.role }}</span>
                </div>
                <div class="agent-status-indicator" :class="agent.status" />
              </div>

              <div v-if="agent.currentTask" class="agent-task">
                <div class="task-label">
                  <Icon icon="play" :size="10" />
                  <span>Current Task</span>
                </div>
                <div class="task-progress">
                  <div class="progress-bar-bg">
                    <div
                      class="progress-bar-fill"
                      :style="{ width: `${agent.taskProgress}%`, background: getStatusGradient(agent.status) }"
                    />
                  </div>
                  <span class="progress-value">{{ agent.taskProgress }}%</span>
                </div>
              </div>

              <div class="agent-stats-row">
                <div class="mini-stat">
                  <Icon icon="cpu" :size="12" />
                  <span>{{ Math.round(agent.workload * 100) }}%</span>
                </div>
                <div class="mini-stat">
                  <Icon icon="checkCircle" :size="12" />
                  <span>{{ agent.tasksCompleted }}</span>
                </div>
                <div class="mini-stat connections">
                  <Icon icon="gitBranch" :size="12" />
                  <span>{{ getConnectionCount(agent.id) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column: Timeline & Controls -->
      <div class="swarm-sidebar">
        <!-- Control Panel -->
        <div class="control-panel glass-card">
          <div class="section-header compact">
            <div class="section-title">
              <div class="title-icon emerald">
                <Icon icon="sliders" :size="16" />
              </div>
              <h3>Control Panel</h3>
            </div>
          </div>

          <div class="control-section">
            <label class="control-label">Swarm Controls</label>
            <div class="control-buttons">
              <button
                class="control-btn start"
                :class="{ active: swarmStatus === 'running' }"
                @click="setSwarmStatus('running')"
              >
                <Icon icon="play" :size="14" />
                <span>Start</span>
              </button>
              <button
                class="control-btn pause"
                :class="{ active: swarmStatus === 'paused' }"
                @click="setSwarmStatus('paused')"
              >
                <Icon icon="pause" :size="14" />
                <span>Pause</span>
              </button>
              <button
                class="control-btn stop"
                :class="{ active: swarmStatus === 'stopped' }"
                @click="setSwarmStatus('stopped')"
              >
                <Icon icon="square" :size="14" />
                <span>Stop</span>
              </button>
            </div>
          </div>

          <div class="control-section">
            <div class="control-header">
              <label class="control-label">Task Distribution</label>
              <span class="control-value">{{ distributionMode }}</span>
            </div>
            <div class="distribution-options">
              <button
                v-for="mode in distributionModes"
                :key="mode.value"
                class="dist-option"
                :class="{ active: distributionMode === mode.value }"
                @click="distributionMode = mode.value"
              >
                <Icon :icon="mode.icon" :size="14" />
                <span>{{ mode.label }}</span>
              </button>
            </div>
          </div>

          <div class="control-section">
            <div class="control-header">
              <label class="control-label">Priority Level</label>
              <span class="control-value">{{ priorityLevel }}/10</span>
            </div>
            <div class="priority-slider">
              <input
                v-model="priorityLevel"
                type="range"
                min="1"
                max="10"
                class="slider"
              />
              <div class="slider-track">
                <div class="slider-fill" :style="{ width: `${priorityLevel * 10}%` }" />
              </div>
            </div>
          </div>

          <div class="control-section toggle-section">
            <label class="toggle-label">
              <div class="toggle-text">
                <span class="toggle-title">Auto-scale</span>
                <span class="toggle-desc">Add agents when load exceeds 80%</span>
              </div>
              <button
                class="glass-toggle"
                :class="{ active: autoScale }"
                @click="autoScale = !autoScale"
              >
                <span class="toggle-knob" />
              </button>
            </label>
          </div>
        </div>

        <!-- Task Timeline -->
        <div class="timeline-section glass-card">
          <div class="section-header compact">
            <div class="section-title">
              <div class="title-icon amber">
                <Icon icon="listOrdered" :size="16" />
              </div>
              <h3>Task Timeline</h3>
            </div>
            <span class="timeline-progress">{{ completedTasks }}/{{ taskTimeline.length }}</span>
          </div>

          <div class="timeline">
            <div
              v-for="(task, index) in taskTimeline"
              :key="task.id"
              class="timeline-item"
              :class="task.status"
            >
              <!-- Connector Line -->
              <div v-if="index < taskTimeline.length - 1" class="timeline-connector" :class="task.status" />

              <!-- Status Node -->
              <div class="timeline-node" :class="task.status">
                <div class="node-inner">
                  <Icon :icon="getTaskIcon(task.status)" :size="12" />
                </div>
              </div>

              <!-- Task Content -->
              <div class="timeline-content glass" :class="task.status">
                <div class="task-header">
                  <span class="task-name">{{ task.name }}</span>
                  <span class="task-badge" :class="task.status">{{ task.status }}</span>
                </div>
                <div v-if="task.assignedTo" class="task-assigned">
                  <div class="assigned-avatars">
                    <div
                      v-for="agentId in task.assignedTo.slice(0, 3)"
                      :key="agentId"
                      class="mini-avatar"
                      :style="{ background: getAgentColor(agentId) }"
                    >
                      {{ getAgentInitials(agentId) }}
                    </div>
                    <div v-if="task.assignedTo.length > 3" class="mini-avatar more">
                      +{{ task.assignedTo.length - 3 }}
                    </div>
                  </div>
                  <span class="assigned-time">{{ formatTime(task.timestamp) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Spawn Dialog -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showSpawnDialog" class="modal-backdrop" @click.self="showSpawnDialog = false">
          <div class="modal-content glass-card large">
            <div class="modal-header">
              <div class="modal-title">
                <div class="title-icon cyan">
                  <Icon icon="rocket" :size="20" />
                </div>
                <div>
                  <h3>Spawn New Swarm</h3>
                  <p>Create a coordinated multi-agent system</p>
                </div>
              </div>
              <button class="modal-close" @click="showSpawnDialog = false">
                <Icon icon="x" :size="18" />
              </button>
            </div>

            <div class="modal-body">
              <!-- Template Selection -->
              <div class="form-section">
                <label class="form-label">Swarm Template</label>
                <div class="template-grid">
                  <button
                    v-for="template in swarmTemplates"
                    :key="template.value"
                    class="template-card"
                    :class="{ active: selectedTemplate === template.value }"
                    @click="selectTemplate(template)"
                  >
                    <div class="template-icon" :class="template.color">
                      <Icon :icon="template.icon" :size="24" />
                    </div>
                    <div class="template-info">
                      <span class="template-name">{{ template.name }}</span>
                      <span class="template-desc">{{ template.description }}</span>
                    </div>
                    <div v-if="selectedTemplate === template.value" class="template-check">
                      <Icon icon="check" :size="14" />
                    </div>
                  </button>
                </div>
              </div>

              <!-- Agent Count -->
              <div class="form-section">
                <div class="form-header">
                  <label class="form-label">Agent Count</label>
                  <span class="form-value">{{ spawnAgentCount }} agents</span>
                </div>
                <div class="agent-count-slider">
                  <input
                    v-model="spawnAgentCount"
                    type="range"
                    min="2"
                    max="20"
                    class="slider"
                  />
                  <div class="slider-track">
                    <div
                      class="slider-fill cyan"
                      :style="{ width: `${((spawnAgentCount - 2) / 18) * 100}%` }"
                    />
                  </div>
                  <div class="slider-marks">
                    <span>2</span>
                    <span>10</span>
                    <span>20</span>
                  </div>
                </div>
              </div>

              <!-- Task Description -->
              <div class="form-section">
                <label class="form-label">Task Description</label>
                <textarea
                  v-model="taskDescription"
                  class="form-textarea glass"
                  rows="3"
                  placeholder="Describe the complex task requiring multi-agent collaboration..."
                />
              </div>

              <!-- Advanced Settings -->
              <div class="advanced-section">
                <button class="advanced-toggle" @click="showAdvanced = !showAdvanced">
                  <Icon :icon="showAdvanced ? 'chevronUp' : 'chevronDown'" :size="14" />
                  <span>Advanced Settings</span>
                </button>

                <div v-if="showAdvanced" class="advanced-content">
                  <div class="form-row">
                    <div class="form-col">
                      <label class="form-label">Load Balancing</label>
                      <select v-model="loadBalancing" class="form-select glass">
                        <option value="round-robin">Round Robin</option>
                        <option value="least-loaded">Least Loaded</option>
                        <option value="priority">Priority Based</option>
                        <option value="adaptive">Adaptive</option>
                      </select>
                    </div>
                    <div class="form-col">
                      <label class="form-label">Consensus Strategy</label>
                      <select v-model="consensusStrategy" class="form-select glass">
                        <option value="raft">Raft (Fast)</option>
                        <option value="byzantine">Byzantine (Secure)</option>
                        <option value="gossip">Gossip (Scalable)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="modal-footer">
              <button class="btn-secondary" @click="showSpawnDialog = false">Cancel</button>
              <button
                class="btn-primary gradient-border"
                :disabled="!canSpawn"
                @click="spawnSwarm"
              >
                <span class="btn-glow" />
                <Icon icon="rocket" :size="16" />
                <span>Spawn Swarm</span>
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import Icon from '../components/ui/Icon.vue'

// Page meta
definePageMeta({
  layout: 'default',
})

// Types
interface Agent {
  id: string
  name: string
  type: string
  role: 'queen' | 'worker' | 'coordinator' | 'peer'
  status: 'active' | 'idle' | 'syncing' | 'busy'
  workload: number
  tasksCompleted: number
  currentTask?: string
  taskProgress: number
}

interface Connection {
  from: string
  to: string
  active: boolean
  bandwidth: number
}

interface TimelineTask {
  id: string
  name: string
  status: 'pending' | 'in_progress' | 'completed' | 'failed'
  timestamp: number
  assignedTo: string[]
}

interface SwarmTemplate {
  value: string
  name: string
  description: string
  icon: string
  color: string
  defaultAgents: number
}

// State
const selectedAgent = ref<Agent | null>(null)
const hoveredAgent = ref<Agent | null>(null)
const swarmStatus = ref<'running' | 'paused' | 'stopped'>('running')
const distributionMode = ref<'balanced' | 'priority' | 'round-robin'>('balanced')
const priorityLevel = ref(5)
const autoScale = ref(true)
const showSpawnDialog = ref(false)
const showAdvanced = ref(false)
const selectedTemplate = ref('research')
const spawnAgentCount = ref(5)
const taskDescription = ref('')
const loadBalancing = ref('adaptive')
const consensusStrategy = ref('raft')

// Mock Data - 5 Connected Agents
const swarmAgents = ref<Agent[]>([
  {
    id: 'agent-1',
    name: 'Alpha',
    type: 'coordinator',
    role: 'queen',
    status: 'active',
    workload: 0.75,
    tasksCompleted: 128,
    currentTask: 'Task Distribution',
    taskProgress: 65,
  },
  {
    id: 'agent-2',
    name: 'Beta',
    type: 'researcher',
    role: 'worker',
    status: 'busy',
    workload: 0.92,
    tasksCompleted: 89,
    currentTask: 'Data Analysis',
    taskProgress: 42,
  },
  {
    id: 'agent-3',
    name: 'Gamma',
    type: 'coder',
    role: 'worker',
    status: 'active',
    workload: 0.68,
    tasksCompleted: 156,
    currentTask: 'Code Review',
    taskProgress: 78,
  },
  {
    id: 'agent-4',
    name: 'Delta',
    type: 'analyst',
    role: 'worker',
    status: 'syncing',
    workload: 0.45,
    tasksCompleted: 67,
    currentTask: 'Report Generation',
    taskProgress: 30,
  },
  {
    id: 'agent-5',
    name: 'Epsilon',
    type: 'tester',
    role: 'peer',
    status: 'idle',
    workload: 0.23,
    tasksCompleted: 203,
    currentTask: undefined,
    taskProgress: 0,
  },
])

const connections = ref<Connection[]>([
  { from: 'agent-1', to: 'agent-2', active: true, bandwidth: 0.8 },
  { from: 'agent-1', to: 'agent-3', active: true, bandwidth: 0.9 },
  { from: 'agent-1', to: 'agent-4', active: true, bandwidth: 0.6 },
  { from: 'agent-1', to: 'agent-5', active: false, bandwidth: 0.3 },
  { from: 'agent-2', to: 'agent-3', active: true, bandwidth: 0.7 },
  { from: 'agent-3', to: 'agent-4', active: true, bandwidth: 0.5 },
  { from: 'agent-4', to: 'agent-5', active: false, bandwidth: 0.4 },
])

const taskTimeline = ref<TimelineTask[]>([
  { id: 'task-1', name: 'Initialize Swarm Topology', status: 'completed', timestamp: Date.now() - 3600000, assignedTo: ['agent-1'] },
  { id: 'task-2', name: 'Distribute Data Sources', status: 'completed', timestamp: Date.now() - 3000000, assignedTo: ['agent-1', 'agent-2'] },
  { id: 'task-3', name: 'Analyze Market Trends', status: 'in_progress', timestamp: Date.now() - 1800000, assignedTo: ['agent-2', 'agent-4'] },
  { id: 'task-4', name: 'Generate Insights Report', status: 'pending', timestamp: Date.now() - 600000, assignedTo: ['agent-3'] },
  { id: 'task-5', name: 'Validate Results', status: 'pending', timestamp: Date.now(), assignedTo: ['agent-5'] },
])

const swarmTemplates = ref<SwarmTemplate[]>([
  { value: 'research', name: 'Research', description: 'Deep investigation & analysis', icon: 'search', color: 'cyan', defaultAgents: 7 },
  { value: 'code-review', name: 'Code Review', description: 'Multi-agent code validation', icon: 'code', color: 'blue', defaultAgents: 5 },
  { value: 'data-processing', name: 'Data Processing', description: 'Distributed data pipelines', icon: 'database', color: 'emerald', defaultAgents: 8 },
  { value: 'custom', name: 'Custom', description: 'Define your own workflow', icon: 'settings', color: 'purple', defaultAgents: 4 },
])

const distributionModes: Array<{ value: 'balanced' | 'priority' | 'round-robin'; label: string; icon: string }> = [
  { value: 'balanced', label: 'Balanced', icon: 'scale' },
  { value: 'priority', label: 'Priority', icon: 'arrowUp' },
  { value: 'round-robin', label: 'Round Robin', icon: 'repeat' },
]

// Computed
const activeSwarms = computed(() => 3)
const totalAgents = computed(() => swarmAgents.value.length)
const runningTasks = computed(() => swarmAgents.value.filter(a => a.status === 'busy').length)
const completedTasks = computed(() => taskTimeline.value.filter(t => t.status === 'completed').length)
const activeConnections = computed(() => connections.value.filter(c => c.active))
const canSpawn = computed(() => taskDescription.value.trim().length > 10 && selectedTemplate.value)

// Agent Positions for Topology (Hierarchical layout)
const agentPositions = computed(() => {
  const positions: Record<string, { x: number; y: number }> = {}
  const centerX = 400
  const centerY = 250

  // Queen at center
  const queen = swarmAgents.value.find(a => a.role === 'queen')
  if (queen) {
    positions[queen.id] = { x: centerX, y: centerY }
  }

  // Workers in a circle around queen
  const workers = swarmAgents.value.filter(a => a.role !== 'queen')
  const radius = 180
  const angleStep = (2 * Math.PI) / workers.length

  workers.forEach((agent, index) => {
    const angle = index * angleStep - Math.PI / 2
    positions[agent.id] = {
      x: centerX + radius * Math.cos(angle),
      y: centerY + radius * Math.sin(angle),
    }
  })

  return positions
})

// Methods
function getNodeX(agentId: string): number {
  return agentPositions.value[agentId]?.x ?? 400
}

function getNodeY(agentId: string): number {
  return agentPositions.value[agentId]?.y ?? 250
}

function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    active: '#06b6d4',
    busy: '#3b82f6',
    syncing: '#f59e0b',
    idle: '#64748b',
  }
  return colors[status] ?? '#64748b'
}

function getStatusGradient(status: string): string {
  const gradients: Record<string, string> = {
    active: 'linear-gradient(90deg, #06b6d4, #3b82f6)',
    busy: 'linear-gradient(90deg, #3b82f6, #6366f1)',
    syncing: 'linear-gradient(90deg, #f59e0b, #f97316)',
    idle: 'linear-gradient(90deg, #64748b, #94a3b8)',
  }
  return gradients[status] ?? gradients.idle
}

function getNodeFill(agent: Agent): string {
  const baseColor = getStatusColor(agent.status)
  return `rgba(${parseInt(baseColor.slice(1, 3), 16)}, ${parseInt(baseColor.slice(3, 5), 16)}, ${parseInt(baseColor.slice(5, 7), 16)}, 0.15)`
}

function getNodeStroke(agent: Agent): string {
  const baseColor = getStatusColor(agent.status)
  return `${baseColor}40`
}

function getRoleColor(role: string): string {
  const colors: Record<string, string> = {
    queen: '#a855f7',
    worker: '#06b6d4',
    coordinator: '#10b981',
    peer: '#64748b',
  }
  return colors[role] ?? '#64748b'
}

function getAgentIcon(type: string): string {
  const icons: Record<string, string> = {
    coordinator: 'users',
    researcher: 'search',
    coder: 'code',
    analyst: 'barChart',
    tester: 'beaker',
  }
  return icons[type] ?? 'user'
}

function getConnectionStyle(connection: Connection): string {
  if (connection.active) {
    return 'url(#connectionGradient)'
  }
  return 'rgba(100, 116, 139, 0.3)'
}

function getConnectionCount(agentId: string): number {
  return connections.value.filter(c => c.from === agentId || c.to === agentId).length
}

function getProgressOffset(agent: Agent): number {
  const circumference = 238 // 2 * pi * 38
  return circumference - (agent.taskProgress / 100) * circumference
}

function getTaskIcon(status: string): string {
  const icons: Record<string, string> = {
    pending: 'clock',
    in_progress: 'play',
    completed: 'check',
    failed: 'x',
  }
  return icons[status] ?? 'circle'
}

function getAgentColor(agentId: string): string {
  const agent = swarmAgents.value.find(a => a.id === agentId)
  if (!agent) return '#64748b'
  return getStatusColor(agent.status)
}

function getAgentInitials(agentId: string): string {
  const agent = swarmAgents.value.find(a => a.id === agentId)
  if (!agent) return '?'
  return agent.name.charAt(0)
}

function formatTime(timestamp: number): string {
  const diff = Date.now() - timestamp
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ago`
}

function selectAgent(agent: Agent) {
  selectedAgent.value = agent
}

function setSwarmStatus(status: 'running' | 'paused' | 'stopped') {
  swarmStatus.value = status
}

function selectTemplate(template: SwarmTemplate) {
  selectedTemplate.value = template.value
  spawnAgentCount.value = template.defaultAgents
}

function spawnSwarm() {
  console.log('Spawning swarm:', {
    template: selectedTemplate.value,
    agents: spawnAgentCount.value,
    description: taskDescription.value,
    loadBalancing: loadBalancing.value,
    consensus: consensusStrategy.value,
  })
  showSpawnDialog.value = false
  taskDescription.value = ''
}

// Auto-update mock data
let updateInterval: ReturnType<typeof setInterval>

onMounted(() => {
  updateInterval = setInterval(() => {
    // Randomly update agent progress
    swarmAgents.value.forEach(agent => {
      if (agent.currentTask && agent.taskProgress < 100) {
        agent.taskProgress = Math.min(100, agent.taskProgress + Math.random() * 5)
      }
    })
  }, 2000)
})

onUnmounted(() => {
  clearInterval(updateInterval)
})
</script>

<style scoped>
.swarm-page {
  max-width: 1600px;
  margin: 0 auto;
  padding: 24px;
  min-height: 100vh;
  background: #0a0a0f;
  color: white;
}

/* Animations */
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

@keyframes pulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(6, 182, 212, 0.4); }
  50% { opacity: 0.8; box-shadow: 0 0 0 8px rgba(6, 182, 212, 0); }
}

@keyframes float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}

@keyframes dash {
  to { stroke-dashoffset: -20; }
}

@keyframes dataFlow {
  0% { stroke-dashoffset: 20; }
  100% { stroke-dashoffset: 0; }
}

/* Utility Classes */
.gradient-text {
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: shimmer 8s linear infinite;
}

.glass {
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.glass-card {
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  overflow: hidden;
}

.gradient-border {
  position: relative;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.15) 0%, rgba(59, 130, 246, 0.15) 100%);
  border: 1px solid rgba(6, 182, 212, 0.3);
}

.btn-glow {
  position: absolute;
  inset: -2px;
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  border-radius: inherit;
  opacity: 0;
  z-index: -1;
  filter: blur(8px);
  transition: opacity 0.3s ease;
  animation: shimmer 3s linear infinite;
}

/* Hero Section */
.hero-section {
  margin-bottom: 24px;
  animation: fadeIn 0.6s ease-out, slideUp 0.6s ease-out;
}

.hero-content {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;
}

.hero-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hero-title {
  font-size: 42px;
  font-weight: 700;
  letter-spacing: -0.03em;
  margin: 0;
  line-height: 1.1;
}

.hero-subtitle {
  font-size: 15px;
  color: #a1a1aa;
  margin: 0;
  font-weight: 400;
}

.spawn-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  color: white;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
}

.spawn-btn:hover {
  transform: translateY(-2px);
  border-color: rgba(6, 182, 212, 0.5);
  box-shadow: 0 8px 32px rgba(6, 182, 212, 0.25);
}

.spawn-btn:hover .btn-glow {
  opacity: 0.5;
}

.btn-text {
  position: relative;
  z-index: 1;
}

/* Hero Stats */
.hero-stats {
  display: flex;
  gap: 16px;
}

.hero-stat {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  flex: 1;
}

.stat-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
}

.stat-icon.cyan {
  background: rgba(6, 182, 212, 0.15);
  color: #06b6d4;
  box-shadow: 0 0 20px rgba(6, 182, 212, 0.2);
}

.stat-icon.blue {
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
  box-shadow: 0 0 20px rgba(59, 130, 246, 0.2);
}

.stat-icon.emerald {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
  box-shadow: 0 0 20px rgba(16, 185, 129, 0.2);
}

.stat-content {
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

/* Swarm Grid Layout */
.swarm-grid {
  display: grid;
  grid-template-columns: 1fr 380px;
  gap: 20px;
  animation: fadeIn 0.5s ease-out 0.1s both, slideUp 0.5s ease-out 0.1s both;
}

.swarm-main {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.swarm-sidebar {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* Section Headers */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.section-header.compact {
  padding: 16px 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.section-title h3 {
  font-size: 16px;
  font-weight: 600;
  color: white;
  margin: 0;
}

.section-subtitle {
  font-size: 12px;
  color: #71717a;
  margin: 2px 0 0 0;
}

.title-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
}

.title-icon.cyan {
  background: rgba(6, 182, 212, 0.15);
  color: #06b6d4;
}

.title-icon.blue {
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
}

.title-icon.emerald {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

.title-icon.amber {
  background: rgba(245, 158, 11, 0.15);
  color: #f59e0b;
}

/* Topology Section */
.topology-section {
  min-height: 420px;
}

.topology-legend {
  display: flex;
  gap: 16px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #a1a1aa;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend-dot.cyan {
  background: #06b6d4;
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.5);
}

.legend-dot.amber {
  background: #f59e0b;
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.5);
}

.legend-dot.slate {
  background: #64748b;
}

/* Topology Canvas */
.topology-canvas {
  position: relative;
  padding: 20px;
  height: 400px;
}

.topology-svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

/* Agent Node Styles */
.agent-node {
  cursor: pointer;
  transition: all 0.3s ease;
}

.agent-node:hover {
  transform: scale(1.05);
}

.agent-node.selected .node-circle {
  stroke: #06b6d4;
  stroke-width: 2;
}

.outer-ring {
  animation: pulse 2s ease-in-out infinite;
}

.node-circle {
  transition: all 0.3s ease;
}

.node-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

/* Data Flow Animation */
.data-flow-line {
  animation: dataFlow 1s linear infinite;
}

/* Hover Info */
.agent-hover-info {
  position: absolute;
  bottom: 20px;
  left: 20px;
  padding: 12px 16px;
  border-radius: 12px;
  min-width: 180px;
}

.hover-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.hover-name {
  font-size: 14px;
  font-weight: 600;
  color: white;
}

.hover-status {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 2px 8px;
  border-radius: 4px;
  font-weight: 500;
}

.hover-status.active {
  background: rgba(6, 182, 212, 0.2);
  color: #06b6d4;
}

.hover-status.busy {
  background: rgba(59, 130, 246, 0.2);
  color: #3b82f6;
}

.hover-status.syncing {
  background: rgba(245, 158, 11, 0.2);
  color: #f59e0b;
}

.hover-status.idle {
  background: rgba(100, 116, 139, 0.2);
  color: #64748b;
}

.hover-stats {
  display: flex;
  gap: 12px;
}

.hover-stat {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #a1a1aa;
}

/* Agents Grid */
.agents-section {
  background: rgba(17, 17, 25, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 16px;
  padding: 16px 20px 20px;
}

.agent-count {
  font-size: 12px;
  color: #71717a;
  background: rgba(255, 255, 255, 0.05);
  padding: 4px 10px;
  border-radius: 10px;
}

.agents-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

/* Agent Card */
.agent-card {
  padding: 16px;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.agent-card:hover {
  transform: translateY(-2px);
  border-color: rgba(6, 182, 212, 0.3);
}

.agent-card.selected {
  border-color: #06b6d4;
  background: rgba(6, 182, 212, 0.1);
}

.agent-card.active {
  border-left: 3px solid #06b6d4;
}

.agent-card.busy {
  border-left: 3px solid #3b82f6;
}

.agent-card.syncing {
  border-left: 3px solid #f59e0b;
}

.agent-card.idle {
  border-left: 3px solid #64748b;
}

.agent-card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.agent-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  color: white;
}

.agent-avatar.queen {
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.3), rgba(168, 85, 247, 0.1));
  color: #a855f7;
}

.agent-avatar.worker {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.3), rgba(6, 182, 212, 0.1));
  color: #06b6d4;
}

.agent-avatar.peer {
  background: linear-gradient(135deg, rgba(100, 116, 139, 0.3), rgba(100, 116, 139, 0.1));
  color: #64748b;
}

.agent-meta {
  flex: 1;
  min-width: 0;
}

.agent-name {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: white;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.agent-role {
  display: block;
  font-size: 11px;
  color: #71717a;
  text-transform: capitalize;
}

.agent-status-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.agent-status-indicator.active {
  background: #06b6d4;
  box-shadow: 0 0 8px rgba(6, 182, 212, 0.5);
  animation: pulse 2s ease-in-out infinite;
}

.agent-status-indicator.busy {
  background: #3b82f6;
  box-shadow: 0 0 8px rgba(59, 130, 246, 0.5);
}

.agent-status-indicator.syncing {
  background: #f59e0b;
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.5);
}

.agent-status-indicator.idle {
  background: #64748b;
}

.agent-task {
  margin-bottom: 12px;
}

.task-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: #71717a;
  margin-bottom: 6px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.task-progress {
  display: flex;
  align-items: center;
  gap: 8px;
}

.progress-bar-bg {
  flex: 1;
  height: 6px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.3s ease;
}

.progress-value {
  font-size: 11px;
  color: #a1a1aa;
  min-width: 28px;
  text-align: right;
}

.agent-stats-row {
  display: flex;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.mini-stat {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #a1a1aa;
}

.mini-stat.connections {
  margin-left: auto;
}

/* Sidebar Sections */
.control-panel,
.timeline-section {
  padding: 4px;
}

.timeline-section {
  flex: 1;
  min-height: 400px;
}

/* Control Panel */
.control-section {
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.control-section:last-child {
  border-bottom: none;
}

.control-section.toggle-section {
  padding: 12px 20px;
}

.control-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: #a1a1aa;
  margin-bottom: 12px;
}

.control-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.control-value {
  font-size: 12px;
  color: #06b6d4;
  font-weight: 500;
}

.control-buttons {
  display: flex;
  gap: 8px;
}

.control-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  background: rgba(10, 10, 15, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  font-size: 12px;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.2s ease;
  flex: 1;
  justify-content: center;
}

.control-btn:hover {
  border-color: rgba(6, 182, 212, 0.3);
  color: white;
}

.control-btn.start.active {
  background: rgba(16, 185, 129, 0.2);
  border-color: rgba(16, 185, 129, 0.4);
  color: #10b981;
}

.control-btn.pause.active {
  background: rgba(245, 158, 11, 0.2);
  border-color: rgba(245, 158, 11, 0.4);
  color: #f59e0b;
}

.control-btn.stop.active {
  background: rgba(239, 68, 68, 0.2);
  border-color: rgba(239, 68, 68, 0.4);
  color: #ef4444;
}

/* Distribution Options */
.distribution-options {
  display: flex;
  gap: 8px;
}

.dist-option {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: rgba(10, 10, 15, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  font-size: 12px;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.2s ease;
  flex: 1;
  justify-content: center;
}

.dist-option:hover {
  border-color: rgba(6, 182, 212, 0.3);
}

.dist-option.active {
  background: rgba(6, 182, 212, 0.15);
  border-color: rgba(6, 182, 212, 0.4);
  color: #06b6d4;
}

/* Priority Slider */
.priority-slider {
  position: relative;
}

.slider {
  position: relative;
  z-index: 2;
  width: 100%;
  height: 6px;
  background: transparent;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
  margin: 0;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  background: linear-gradient(135deg, #06b6d4, #3b82f6);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(6, 182, 212, 0.4);
  border: 2px solid white;
  margin-top: -6px;
}

.slider::-moz-range-thumb {
  width: 18px;
  height: 18px;
  background: linear-gradient(135deg, #06b6d4, #3b82f6);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(6, 182, 212, 0.4);
  border: 2px solid white;
}

.slider-track {
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  height: 6px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 3px;
  transform: translateY(-50%);
  overflow: hidden;
}

.slider-fill {
  height: 100%;
  background: linear-gradient(90deg, #06b6d4, #3b82f6);
  border-radius: 3px;
  transition: width 0.1s ease;
}

/* Glass Toggle */
.toggle-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.toggle-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.toggle-title {
  font-size: 13px;
  font-weight: 500;
  color: white;
}

.toggle-desc {
  font-size: 11px;
  color: #71717a;
}

.glass-toggle {
  position: relative;
  width: 48px;
  height: 26px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 13px;
  cursor: pointer;
  transition: all 0.3s ease;
  padding: 0;
}

.glass-toggle.active {
  background: rgba(6, 182, 212, 0.3);
  border-color: rgba(6, 182, 212, 0.5);
}

.toggle-knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  background: white;
  border-radius: 50%;
  transition: transform 0.3s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.glass-toggle.active .toggle-knob {
  transform: translateX(22px);
  background: #06b6d4;
}

/* Timeline */
.timeline-progress {
  font-size: 12px;
  color: #71717a;
  background: rgba(255, 255, 255, 0.05);
  padding: 4px 10px;
  border-radius: 10px;
}

.timeline {
  padding: 16px 20px;
}

.timeline-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  position: relative;
  padding-bottom: 16px;
}

.timeline-connector {
  position: absolute;
  left: 14px;
  top: 32px;
  width: 2px;
  height: calc(100% - 16px);
  background: rgba(255, 255, 255, 0.06);
}

.timeline-connector.completed {
  background: linear-gradient(180deg, #10b981, rgba(16, 185, 129, 0.3));
}

.timeline-node {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1;
}

.timeline-node.pending {
  background: rgba(100, 116, 139, 0.2);
  border: 1px solid rgba(100, 116, 139, 0.4);
  color: #64748b;
}

.timeline-node.in_progress {
  background: rgba(59, 130, 246, 0.2);
  border: 1px solid rgba(59, 130, 246, 0.4);
  color: #3b82f6;
  animation: pulse 2s ease-in-out infinite;
}

.timeline-node.completed {
  background: rgba(16, 185, 129, 0.2);
  border: 1px solid rgba(16, 185, 129, 0.4);
  color: #10b981;
}

.timeline-node.failed {
  background: rgba(239, 68, 68, 0.2);
  border: 1px solid rgba(239, 68, 68, 0.4);
  color: #ef4444;
}

.node-inner {
  display: flex;
  align-items: center;
  justify-content: center;
}

.timeline-content {
  flex: 1;
  padding: 12px 14px;
  border-radius: 10px;
  min-width: 0;
}

.timeline-content.pending {
  border-left: 3px solid #64748b;
}

.timeline-content.in_progress {
  border-left: 3px solid #3b82f6;
  background: rgba(59, 130, 246, 0.08);
}

.timeline-content.completed {
  border-left: 3px solid #10b981;
  background: rgba(16, 185, 129, 0.08);
}

.timeline-content.failed {
  border-left: 3px solid #ef4444;
}

.task-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.task-name {
  font-size: 13px;
  font-weight: 500;
  color: white;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.task-badge {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: 600;
  flex-shrink: 0;
}

.task-badge.pending {
  background: rgba(100, 116, 139, 0.2);
  color: #64748b;
}

.task-badge.in_progress {
  background: rgba(59, 130, 246, 0.2);
  color: #3b82f6;
}

.task-badge.completed {
  background: rgba(16, 185, 129, 0.2);
  color: #10b981;
}

.task-badge.failed {
  background: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

.task-assigned {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.assigned-avatars {
  display: flex;
  align-items: center;
}

.mini-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 600;
  color: white;
  border: 2px solid #0a0a0f;
  margin-left: -6px;
}

.mini-avatar:first-child {
  margin-left: 0;
}

.mini-avatar.more {
  background: rgba(255, 255, 255, 0.1);
  color: #a1a1aa;
}

.assigned-time {
  font-size: 10px;
  color: #71717a;
}

/* Modal */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 24px;
}

.modal-content {
  width: 100%;
  max-width: 600px;
  max-height: 90vh;
  overflow-y: auto;
  animation: slideUp 0.3s ease-out;
}

.modal-content.large {
  max-width: 700px;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.modal-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.modal-title h3 {
  font-size: 18px;
  font-weight: 600;
  color: white;
  margin: 0 0 4px 0;
}

.modal-title p {
  font-size: 13px;
  color: #71717a;
  margin: 0;
}

.modal-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.2s ease;
}

.modal-close:hover {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.3);
  color: #ef4444;
}

.modal-body {
  padding: 24px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

/* Form Styles */
.form-section {
  margin-bottom: 24px;
}

.form-label {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  margin-bottom: 12px;
}

.form-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.form-value {
  font-size: 13px;
  color: #06b6d4;
  font-weight: 500;
}

/* Template Grid */
.template-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.template-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: rgba(10, 10, 15, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}

.template-card:hover {
  border-color: rgba(6, 182, 212, 0.3);
}

.template-card.active {
  border-color: #06b6d4;
  background: rgba(6, 182, 212, 0.1);
}

.template-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  flex-shrink: 0;
}

.template-icon.cyan {
  background: rgba(6, 182, 212, 0.15);
  color: #06b6d4;
}

.template-icon.blue {
  background: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
}

.template-icon.emerald {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

.template-icon.purple {
  background: rgba(168, 85, 247, 0.15);
  color: #a855f7;
}

.template-info {
  flex: 1;
  min-width: 0;
}

.template-name {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: white;
  margin-bottom: 2px;
}

.template-desc {
  display: block;
  font-size: 12px;
  color: #71717a;
}

.template-check {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: #06b6d4;
  border-radius: 50%;
  color: white;
}

/* Agent Count Slider */
.agent-count-slider {
  position: relative;
  padding-bottom: 20px;
}

.agent-count-slider .slider-fill.cyan {
  background: linear-gradient(90deg, #06b6d4, #3b82f6);
}

.slider-marks {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  padding: 0 6px;
  font-size: 11px;
  color: #71717a;
}

/* Form Textarea */
.form-textarea {
  width: 100%;
  padding: 12px 16px;
  background: rgba(10, 10, 15, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  font-size: 14px;
  color: white;
  resize: vertical;
  min-height: 80px;
  transition: all 0.2s ease;
}

.form-textarea:focus {
  outline: none;
  border-color: rgba(6, 182, 212, 0.5);
  box-shadow: 0 0 0 3px rgba(6, 182, 212, 0.1);
}

.form-textarea::placeholder {
  color: #71717a;
}

/* Advanced Section */
.advanced-section {
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  padding-top: 16px;
}

.advanced-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  background: transparent;
  border: none;
  font-size: 13px;
  color: #a1a1aa;
  cursor: pointer;
  transition: color 0.2s ease;
}

.advanced-toggle:hover {
  color: white;
}

.advanced-content {
  padding-top: 16px;
  animation: slideUp 0.2s ease-out;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.form-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-select {
  padding: 10px 14px;
  background: rgba(10, 10, 15, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 10px;
  font-size: 13px;
  color: white;
  cursor: pointer;
  transition: all 0.2s ease;
}

.form-select:focus {
  outline: none;
  border-color: rgba(6, 182, 212, 0.5);
}

/* Modal Buttons */
.btn-secondary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 18px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-secondary:hover {
  background: rgba(255, 255, 255, 0.1);
  color: white;
}

.btn-primary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(59, 130, 246, 0.2) 100%);
  border: 1px solid rgba(6, 182, 212, 0.4);
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: white;
  cursor: pointer;
  transition: all 0.3s ease;
  position: relative;
  overflow: hidden;
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(6, 182, 212, 0.6);
  box-shadow: 0 4px 20px rgba(6, 182, 212, 0.2);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary .btn-glow {
  border-radius: 10px;
}

.btn-primary:hover:not(:disabled) .btn-glow {
  opacity: 0.4;
}

/* Modal Transitions */
.modal-enter-active,
.modal-leave-active {
  transition: all 0.3s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
  transform: scale(0.95);
}

/* Responsive */
@media (max-width: 1200px) {
  .swarm-grid {
    grid-template-columns: 1fr;
  }

  .swarm-sidebar {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .control-panel,
  .timeline-section {
    flex: 1;
    min-width: 300px;
  }
}

@media (max-width: 768px) {
  .hero-content {
    flex-direction: column;
    align-items: flex-start;
  }

  .hero-stats {
    flex-direction: column;
  }

  .hero-stat {
    width: 100%;
  }

  .agents-grid {
    grid-template-columns: 1fr;
  }

  .template-grid {
    grid-template-columns: 1fr;
  }

  .form-row {
    grid-template-columns: 1fr;
  }

  .topology-legend {
    display: none;
  }

  .swarm-sidebar {
    flex-direction: column;
  }
}
</style>
