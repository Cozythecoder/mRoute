<template>
  <div class="spawn-dialog">
    <!-- Header -->
    <div class="dialog-header">
      <div class="flex items-center gap-4">
        <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
          <UIcon name="i-heroicons-sparkles" class="w-6 h-6 text-white" />
        </div>
        <div>
          <h2 class="text-xl font-bold text-white">Spawn New Agent</h2>
          <p class="text-sm text-gray-400">Configure and deploy a new AI agent</p>
        </div>
      </div>
      <button
        class="p-2 rounded-xl hover:bg-white/10 transition-colors"
        @click="$emit('close')"
      >
        <UIcon name="i-heroicons-x-mark" class="w-6 h-6 text-gray-400" />
      </button>
    </div>

    <!-- Form Content -->
    <div class="dialog-content">
      <!-- Basic Info -->
      <div class="form-section">
        <h3 class="section-title">
          <UIcon name="i-heroicons-user" class="w-5 h-5 text-blue-400" />
          Basic Information
        </h3>
        <div class="space-y-4">
          <div class="form-group">
            <label class="form-label">Agent Name</label>
            <input
              v-model="form.name"
              type="text"
              placeholder="e.g., CodeWeaver Pro"
              class="form-input"
            >
          </div>
          <div class="form-group">
            <label class="form-label">Description</label>
            <textarea
              v-model="form.description"
              rows="2"
              placeholder="What does this agent do?"
              class="form-input resize-none"
            />
          </div>
        </div>
      </div>

      <!-- Template Selector -->
      <div class="form-section">
        <h3 class="section-title">
          <UIcon name="i-heroicons-squares-2x2" class="w-5 h-5 text-violet-400" />
          Agent Template
        </h3>
        <div class="template-grid">
          <div
            v-for="template in templates"
            :key="template.id"
            class="template-card"
            :class="{ selected: selectedTemplate === template.id }"
            @click="selectTemplate(template)"
          >
            <div
              class="template-icon"
              :class="template.gradient"
            >
              <UIcon :name="template.icon" class="w-5 h-5 text-white" />
            </div>
            <span class="template-name">{{ template.name }}</span>
            <span class="template-desc">{{ template.description }}</span>
            <div v-if="selectedTemplate === template.id" class="template-check">
              <UIcon name="i-heroicons-check" class="w-4 h-4 text-white" />
            </div>
          </div>
        </div>
      </div>

      <!-- Capabilities -->
      <div class="form-section">
        <h3 class="section-title">
          <UIcon name="i-heroicons-cog" class="w-5 h-5 text-amber-400" />
          Capabilities
        </h3>
        <div class="capability-grid">
          <label
            v-for="cap in availableCapabilities"
            :key="cap.id"
            class="capability-item"
            :class="{ checked: form.capabilities.includes(cap.id) }"
          >
            <input
              v-model="form.capabilities"
              type="checkbox"
              :value="cap.id"
              class="hidden"
            >
            <div class="capability-checkbox">
              <UIcon v-if="form.capabilities.includes(cap.id)" name="i-heroicons-check" class="w-3.5 h-3.5 text-white" />
            </div>
            <div class="capability-info">
              <span class="capability-name">{{ cap.name }}</span>
              <span class="capability-desc">{{ cap.description }}</span>
            </div>
          </label>
        </div>
      </div>

      <!-- Advanced Options Accordion -->
      <div class="form-section">
        <button class="accordion-trigger" @click="showAdvanced = !showAdvanced">
          <UIcon name="i-heroicons-adjustments-horizontal" class="w-5 h-5 text-emerald-400" />
          <span class="font-semibold text-white">Advanced Options</span>
          <UIcon
            name="i-heroicons-chevron-down"
            class="w-5 h-5 text-gray-400 transition-transform"
            :class="{ 'rotate-180': showAdvanced }"
          />
        </button>
        <div v-show="showAdvanced" class="accordion-content mt-4 space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div class="form-group">
              <label class="form-label">Model</label>
              <select v-model="form.model" class="form-select">
                <option value="claude-3-5-sonnet">Claude 3.5 Sonnet</option>
                <option value="claude-3-opus">Claude 3 Opus</option>
                <option value="claude-3-haiku">Claude 3 Haiku</option>
                <option value="gpt-4">GPT-4</option>
                <option value="gpt-4-turbo">GPT-4 Turbo</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Temperature</label>
              <div class="flex items-center gap-3">
                <input
                  v-model="form.temperature"
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  class="form-slider flex-1"
                >
                <span class="text-sm font-mono text-white w-10 text-right">{{ form.temperature }}</span>
              </div>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div class="form-group">
              <label class="form-label">Max Tokens</label>
              <input
                v-model="form.maxTokens"
                type="number"
                class="form-input"
                placeholder="4096"
              >
            </div>
            <div class="form-group">
              <label class="form-label">Timeout (seconds)</label>
              <input
                v-model="form.timeout"
                type="number"
                class="form-input"
                placeholder="300"
              >
            </div>
          </div>
          <div class="form-group">
            <label class="form-label flex items-center justify-between">
              <span>System Prompt</span>
              <span class="text-xs text-gray-500">Optional</span>
            </label>
            <textarea
              v-model="form.systemPrompt"
              rows="3"
              placeholder="Custom instructions for this agent..."
              class="form-input resize-none font-mono text-sm"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Footer Actions -->
    <div class="dialog-footer">
      <button class="action-btn secondary" @click="$emit('close')">
        Cancel
      </button>
      <button
        class="action-btn primary"
        :disabled="!canSubmit"
        @click="submitForm"
      >
        <UIcon name="i-heroicons-rocket-launch" class="w-5 h-5" />
        Spawn Agent
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

interface Template {
  id: string
  name: string
  description: string
  icon: string
  gradient: string
  type: string
  typeLabel: string
  defaultCapabilities: string[]
}

const emit = defineEmits<{
  close: []
  spawn: [agent: any]
}>()

// Templates
const templates: Template[] = [
  {
    id: 'coder',
    name: 'Code Developer',
    description: 'Writes, reviews, and refactors code',
    icon: 'i-heroicons-code-bracket',
    gradient: 'from-violet-500 via-purple-500 to-fuchsia-500',
    type: 'coder',
    typeLabel: 'Code Generation',
    defaultCapabilities: ['code-gen', 'refactoring', 'testing', 'code-review']
  },
  {
    id: 'reviewer',
    name: 'Code Reviewer',
    description: 'Reviews code for quality and security',
    icon: 'i-heroicons-shield-check',
    gradient: 'from-cyan-500 via-blue-500 to-indigo-500',
    type: 'reviewer',
    typeLabel: 'Code Review',
    defaultCapabilities: ['code-review', 'security-audit', 'style-check']
  },
  {
    id: 'researcher',
    name: 'Researcher',
    description: 'Gathers and analyzes information',
    icon: 'i-heroicons-magnifying-glass',
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    type: 'researcher',
    typeLabel: 'Research',
    defaultCapabilities: ['web-scraping', 'data-analysis', 'summarization']
  },
  {
    id: 'analyst',
    name: 'Data Analyst',
    description: 'Analyzes data and creates reports',
    icon: 'i-heroicons-chart-bar',
    gradient: 'from-amber-500 via-orange-500 to-red-500',
    type: 'analyst',
    typeLabel: 'Data Analysis',
    defaultCapabilities: ['sql', 'visualization', 'reporting', 'forecasting']
  },
  {
    id: 'coordinator',
    name: 'Coordinator',
    description: 'Manages multi-agent workflows',
    icon: 'i-heroicons-user-group',
    gradient: 'from-rose-500 via-pink-500 to-purple-500',
    type: 'coordinator',
    typeLabel: 'Coordination',
    defaultCapabilities: ['task-routing', 'resource-mgmt', 'conflict-resolution']
  },
  {
    id: 'custom',
    name: 'Custom Agent',
    description: 'Build your own agent configuration',
    icon: 'i-heroicons-wrench',
    gradient: 'from-gray-500 via-slate-500 to-zinc-500',
    type: 'custom',
    typeLabel: 'Custom',
    defaultCapabilities: []
  }
]

const availableCapabilities = [
  { id: 'code-gen', name: 'Code Generation', description: 'Generate code from specifications' },
  { id: 'refactoring', name: 'Refactoring', description: 'Restructure existing code' },
  { id: 'testing', name: 'Testing', description: 'Write and run tests' },
  { id: 'code-review', name: 'Code Review', description: 'Review code for issues' },
  { id: 'security-audit', name: 'Security Audit', description: 'Find security vulnerabilities' },
  { id: 'style-check', name: 'Style Check', description: 'Enforce coding standards' },
  { id: 'web-scraping', name: 'Web Scraping', description: 'Extract data from websites' },
  { id: 'data-analysis', name: 'Data Analysis', description: 'Analyze data patterns' },
  { id: 'summarization', name: 'Summarization', description: 'Create concise summaries' },
  { id: 'sql', name: 'SQL', description: 'Database queries and optimization' },
  { id: 'visualization', name: 'Visualization', description: 'Create charts and graphs' },
  { id: 'reporting', name: 'Reporting', description: 'Generate comprehensive reports' },
  { id: 'forecasting', name: 'Forecasting', description: 'Predict future trends' },
  { id: 'task-routing', name: 'Task Routing', description: 'Distribute tasks efficiently' },
  { id: 'resource-mgmt', name: 'Resource Management', description: 'Optimize resource usage' },
  { id: 'conflict-resolution', name: 'Conflict Resolution', description: 'Resolve agent conflicts' }
]

// State
const selectedTemplate = ref<string>('coder')
const showAdvanced = ref(false)
const form = ref({
  name: '',
  description: '',
  capabilities: ['code-gen', 'refactoring', 'testing', 'code-review'] as string[],
  model: 'claude-3-5-sonnet',
  temperature: 0.7,
  maxTokens: 4096,
  timeout: 300,
  systemPrompt: ''
})

// Computed
const canSubmit = computed(() => {
  return form.value.name.trim() !== '' && form.value.capabilities.length > 0
})

// Actions
function selectTemplate(template: Template) {
  selectedTemplate.value = template.id
  form.value.capabilities = [...template.defaultCapabilities]
}

function submitForm() {
  const template = templates.find(t => t.id === selectedTemplate.value)
  const capabilityNames = form.value.capabilities.map(id => {
    const cap = availableCapabilities.find(c => c.id === id)
    return cap?.name || id
  })

  emit('spawn', {
    name: form.value.name,
    type: template?.type || 'custom',
    typeLabel: template?.typeLabel || 'Custom',
    description: form.value.description,
    capabilities: capabilityNames,
    config: {
      model: form.value.model,
      temperature: form.value.temperature,
      maxTokens: form.value.maxTokens,
      timeout: form.value.timeout,
      systemPrompt: form.value.systemPrompt
    }
  })
}
</script>

<style scoped>
.spawn-dialog {
  position: relative;
  width: 100%;
  max-width: 650px;
  max-height: 90vh;
  overflow-y: auto;
  background: linear-gradient(135deg, rgba(26, 26, 46, 0.98) 0%, rgba(15, 15, 26, 0.99) 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 24px;
  backdrop-filter: blur(40px);
  -webkit-backdrop-filter: blur(40px);
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24px 28px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.dialog-content {
  padding: 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 20px 28px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
  border-radius: 0 0 24px 24px;
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.95rem;
  font-weight: 600;
  color: white;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-label {
  font-size: 0.85rem;
  font-weight: 500;
  color: #9ca3af;
}

.form-input,
.form-select {
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  color: white;
  font-size: 0.9rem;
  transition: all 0.2s ease;
}

.form-input:focus,
.form-select:focus {
  outline: none;
  border-color: rgba(139, 92, 246, 0.5);
  background: rgba(255, 255, 255, 0.08);
}

.form-input::placeholder {
  color: #6b7280;
}

.form-select option {
  background: #1a1a2e;
  color: white;
}

.form-slider {
  -webkit-appearance: none;
  appearance: none;
  height: 6px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  outline: none;
}

.form-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  background: linear-gradient(135deg, #8b5cf6, #3b82f6);
  border-radius: 50%;
  cursor: pointer;
  transition: transform 0.2s ease;
}

.form-slider::-webkit-slider-thumb:hover {
  transform: scale(1.1);
}

/* Template Grid */
.template-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.template-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 2px solid rgba(255, 255, 255, 0.06);
  border-radius: 16px;
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
}

.template-card:hover {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.12);
}

.template-card.selected {
  border-color: rgba(139, 92, 246, 0.5);
  background: rgba(139, 92, 246, 0.08);
}

.template-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--tw-gradient-from), var(--tw-gradient-to));
  display: flex;
  align-items: center;
  justify-content: center;
}

.template-name {
  font-size: 0.85rem;
  font-weight: 600;
  color: white;
  text-align: center;
}

.template-desc {
  font-size: 0.7rem;
  color: #9ca3af;
  text-align: center;
  line-height: 1.3;
}

.template-check {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 20px;
  height: 20px;
  background: linear-gradient(135deg, #8b5cf6, #3b82f6);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Capability Grid */
.capability-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.capability-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.capability-item:hover {
  background: rgba(255, 255, 255, 0.05);
}

.capability-item.checked {
  background: rgba(139, 92, 246, 0.08);
  border-color: rgba(139, 92, 246, 0.3);
}

.capability-checkbox {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: 2px solid rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 2px;
  transition: all 0.2s ease;
}

.capability-item.checked .capability-checkbox {
  background: linear-gradient(135deg, #8b5cf6, #3b82f6);
  border-color: transparent;
}

.capability-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.capability-name {
  font-size: 0.85rem;
  font-weight: 500;
  color: white;
}

.capability-desc {
  font-size: 0.75rem;
  color: #9ca3af;
  line-height: 1.3;
}

/* Accordion */
.accordion-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 12px;
  transition: all 0.2s ease;
}

.accordion-trigger:hover {
  background: rgba(255, 255, 255, 0.05);
}

.accordion-trigger :last-child {
  margin-left: auto;
}

/* Action Buttons */
.action-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  border-radius: 12px;
  font-size: 0.95rem;
  font-weight: 500;
  transition: all 0.2s ease;
}

.action-btn.secondary {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #9ca3af;
}

.action-btn.secondary:hover {
  background: rgba(255, 255, 255, 0.05);
  color: white;
}

.action-btn.primary {
  background: linear-gradient(135deg, #8b5cf6, #3b82f6);
  border: none;
  color: white;
  box-shadow: 0 4px 20px -5px rgba(139, 92, 246, 0.4);
}

.action-btn.primary:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 30px -5px rgba(139, 92, 246, 0.5);
}

.action-btn.primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Custom scrollbar */
::-webkit-scrollbar {
  width: 4px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.15);
}
</style>
