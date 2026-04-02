<template>
  <div v-if="review" class="review-results">
    <!-- Summary -->
    <div class="review-summary">
      <h3>Summary</h3>
      <p>{{ review.summary }}</p>
    </div>

    <!-- Stats -->
    <div class="review-stats">
      <div class="stat critical" v-if="criticalCount > 0">
        <span class="stat-count">{{ criticalCount }}</span>
        <span class="stat-label">Critical</span>
      </div>
      <div class="stat high" v-if="highCount > 0">
        <span class="stat-count">{{ highCount }}</span>
        <span class="stat-label">High</span>
      </div>
      <div class="stat medium" v-if="mediumCount > 0">
        <span class="stat-count">{{ mediumCount }}</span>
        <span class="stat-label">Medium</span>
      </div>
      <div class="stat low" v-if="lowCount > 0">
        <span class="stat-count">{{ lowCount }}</span>
        <span class="stat-label">Low</span>
      </div>
      <div class="stat suggestions">
        <span class="stat-count">{{ suggestionCount }}</span>
        <span class="stat-label">Suggestions</span>
      </div>
    </div>

    <!-- Actions -->
    <div class="review-actions">
      <button class="btn btn-secondary" @click="showComments = !showComments">
        {{ showComments ? 'Hide' : 'Show' }} Comments ({{ commentCount }})
      </button>
      <button class="btn btn-primary" @click="emit('subscribe')">
        Subscribe to PR
      </button>
    </div>

    <!-- PR Comments -->
    <PRCommentThread
      v-if="showComments"
      :pr-number="review.prNumber"
      :repo="review.repo"
      @add-comment="onAddComment"
    />

    <!-- Critical Findings -->
    <div v-if="criticalFindings.length > 0" class="findings-section critical">
      <h3>
        <span class="section-icon">🚨</span>
        Critical Issues
        <span class="badge">{{ criticalFindings.length }}</span>
      </h3>
      <div class="findings-list">
        <div
          v-for="finding in criticalFindings"
          :key="`${finding.file}-${finding.line}`"
          class="finding-card critical"
        >
          <div class="finding-header">
            <span class="finding-type">{{ finding.type }}</span>
            <span v-if="finding.file" class="finding-location">
              {{ finding.file }}{{ finding.line ? `:${finding.line}` : '' }}
            </span>
          </div>
          <p class="finding-message">{{ finding.message }}</p>
          <p v-if="finding.description" class="finding-description">
            {{ finding.description }}
          </p>
          <div class="finding-actions">
            <button
              v-if="finding.file"
              class="btn btn-sm btn-secondary"
              @click="onAddComment(finding.file, finding.line)"
            >
              Add Comment
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- High Findings -->
    <div v-if="highFindings.length > 0" class="findings-section high">
      <h3>
        <span class="section-icon">⚠️</span>
        High Priority
        <span class="badge">{{ highFindings.length }}</span>
      </h3>
      <div class="findings-list">
        <div
          v-for="finding in highFindings"
          :key="`${finding.file}-${finding.line}`"
          class="finding-card high"
        >
          <div class="finding-header">
            <span class="finding-type">{{ finding.type }}</span>
            <span v-if="finding.file" class="finding-location">
              {{ finding.file }}{{ finding.line ? `:${finding.line}` : '' }}
            </span>
          </div>
          <p class="finding-message">{{ finding.message }}</p>
          <div class="finding-actions">
            <button
              v-if="finding.file"
              class="btn btn-sm btn-secondary"
              @click="onAddComment(finding.file, finding.line)"
            >
              Add Comment
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Other Issues -->
    <div v-if="otherIssues.length > 0" class="findings-section">
      <h3>
        <span class="section-icon">📋</span>
        Other Issues
        <span class="badge">{{ otherIssues.length }}</span>
      </h3>
      <div class="findings-list collapsed">
        <div
          v-for="issue in otherIssues"
          :key="issue.id"
          class="finding-card"
          :class="issue.severity"
        >
          <div class="finding-header">
            <span class="finding-severity" :class="issue.severity">
              {{ issue.severity }}
            </span>
            <span class="finding-type">{{ issue.type }}</span>
            <span class="finding-location">
              {{ issue.file }}{{ issue.line ? `:${issue.line}` : '' }}
            </span>
          </div>
          <p class="finding-message">{{ issue.message }}</p>
        </div>
      </div>
    </div>

    <!-- Suggestions -->
    <div v-if="review.suggestions && review.suggestions.length > 0" class="suggestions-section">
      <h3>
        <span class="section-icon">💡</span>
        Suggestions
        <span class="badge">{{ review.suggestions.length }}</span>
      </h3>
      <div class="suggestions-list">
        <div
          v-for="suggestion in review.suggestions"
          :key="suggestion.id"
          class="suggestion-card"
          :class="suggestion.priority"
        >
          <div class="suggestion-header">
            <span class="suggestion-priority" :class="suggestion.priority">
              {{ suggestion.priority }}
            </span>
            <span class="suggestion-category">{{ suggestion.category }}</span>
          </div>
          <p class="suggestion-description">{{ suggestion.description }}</p>
          <p class="suggestion-benefit">{{ suggestion.benefit }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PRCommentThread from './PRCommentThread.vue';

interface ReviewFinding {
  type: 'security' | 'performance' | 'maintainability' | 'correctness' | 'style';
  severity: 'critical' | 'high' | 'medium' | 'low';
  file?: string;
  line?: number;
  message: string;
  description?: string;
}

interface ReviewIssue {
  id: string;
  type: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  file: string;
  line?: number;
  message: string;
  description: string;
}

interface ReviewSuggestion {
  id: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  description: string;
  benefit: string;
}

interface ReviewResult {
  id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'error';
  prUrl?: string;
  prNumber?: number;
  repo?: string;
  startedAt: string;
  completedAt?: string;
  summary?: string;
  findings?: ReviewFinding[];
  issues?: ReviewIssue[];
  suggestions?: ReviewSuggestion[];
  error?: string;
}

const props = defineProps<{
  review: ReviewResult;
}>();

const emit = defineEmits<{
  'add-comment': [params: { file?: string; line?: number }];
  'subscribe': [];
}>();

const showComments = ref(false);
const commentCount = ref(0);

// Computed stats
const criticalCount = computed(() => {
  const findings = props.review.findings?.filter(f => f.severity === 'critical').length || 0;
  const issues = props.review.issues?.filter(i => i.severity === 'critical').length || 0;
  return findings + issues;
});

const highCount = computed(() => {
  const findings = props.review.findings?.filter(f => f.severity === 'high').length || 0;
  const issues = props.review.issues?.filter(i => i.severity === 'high').length || 0;
  return findings + issues;
});

const mediumCount = computed(() => {
  const findings = props.review.findings?.filter(f => f.severity === 'medium').length || 0;
  const issues = props.review.issues?.filter(i => i.severity === 'medium').length || 0;
  return findings + issues;
});

const lowCount = computed(() => {
  const findings = props.review.findings?.filter(f => f.severity === 'low').length || 0;
  const issues = props.review.issues?.filter(i => i.severity === 'low').length || 0;
  return findings + issues;
});

const suggestionCount = computed(() => props.review.suggestions?.length || 0);

// Computed lists
const criticalFindings = computed(() =>
  props.review.findings?.filter(f => f.severity === 'critical') || []
);

const highFindings = computed(() =>
  props.review.findings?.filter(f => f.severity === 'high') || []
);

const otherIssues = computed(() => {
  const findings = props.review.findings?.filter(
    f => f.severity === 'medium' || f.severity === 'low'
  ) || [];
  const issues = props.review.issues?.filter(
    i => i.severity === 'medium' || i.severity === 'low'
  ) || [];
  return [
    ...findings.map((f, i) => ({
      id: `finding-${i}`,
      type: f.type,
      severity: f.severity,
      file: f.file || 'General',
      line: f.line,
      message: f.message,
      description: f.description || ''
    })),
    ...issues
  ];
});

function onAddComment(file?: string, line?: number) {
  emit('add-comment', { file, line });
}
</script>

<style scoped>
.review-results {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.review-summary {
  background: var(--bg-secondary);
  padding: 1.25rem;
  border-radius: 8px;
}

.review-summary h3 {
  margin: 0 0 0.75rem 0;
  font-size: 1.125rem;
}

.review-summary p {
  margin: 0;
  line-height: 1.6;
  color: var(--text-primary);
}

.review-stats {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.75rem 1.25rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  min-width: 80px;
}

.stat.critical {
  background: #fee2e2;
  color: #991b1b;
}

.stat.high {
  background: #ffedd5;
  color: #9a3412;
}

.stat.medium {
  background: #fef3c7;
  color: #92400e;
}

.stat.low {
  background: #e0f2fe;
  color: #075985;
}

.stat.suggestions {
  background: #d1fae5;
  color: #065f46;
}

.stat-count {
  font-size: 1.5rem;
  font-weight: 700;
}

.stat-label {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.review-actions {
  display: flex;
  gap: 0.75rem;
}

.btn {
  padding: 0.5rem 1rem;
  border-radius: 4px;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s;
}

.btn-sm {
  padding: 0.25rem 0.75rem;
  font-size: 0.75rem;
}

.btn-primary {
  background: var(--accent-color, #3b82f6);
  color: white;
}

.btn-primary:hover {
  background: var(--accent-hover, #2563eb);
}

.btn-secondary {
  background: var(--bg-secondary);
  color: var(--text-primary);
  border-color: var(--border-color);
}

.btn-secondary:hover {
  background: var(--bg-hover);
}

.findings-section {
  background: var(--bg-secondary);
  border-radius: 8px;
  overflow: hidden;
}

.findings-section h3 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 1rem 1.25rem;
  font-size: 1rem;
  border-bottom: 1px solid var(--border-color);
}

.section-icon {
  font-size: 1.125rem;
}

.badge {
  background: var(--bg-primary);
  color: var(--text-secondary);
  padding: 0.125rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  margin-left: auto;
}

.findings-list {
  padding: 1rem;
}

.findings-list.collapsed {
  max-height: 300px;
  overflow-y: auto;
}

.finding-card {
  padding: 1rem;
  background: var(--bg-primary);
  border-radius: 6px;
  margin-bottom: 0.75rem;
  border-left: 4px solid transparent;
}

.finding-card:last-child {
  margin-bottom: 0;
}

.finding-card.critical {
  border-left-color: #ef4444;
}

.finding-card.high {
  border-left-color: #f97316;
}

.finding-card.medium {
  border-left-color: #eab308;
}

.finding-card.low {
  border-left-color: #3b82f6;
}

.finding-header {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  margin-bottom: 0.5rem;
  flex-wrap: wrap;
}

.finding-type {
  font-size: 0.75rem;
  text-transform: uppercase;
  padding: 0.125rem 0.5rem;
  background: var(--bg-secondary);
  border-radius: 4px;
  color: var(--text-secondary);
}

.finding-severity {
  font-size: 0.75rem;
  text-transform: uppercase;
  padding: 0.125rem 0.5rem;
  border-radius: 4px;
  font-weight: 500;
}

.finding-severity.critical {
  background: #fee2e2;
  color: #991b1b;
}

.finding-severity.high {
  background: #ffedd5;
  color: #9a3412;
}

.finding-severity.medium {
  background: #fef3c7;
  color: #92400e;
}

.finding-severity.low {
  background: #e0f2fe;
  color: #075985;
}

.finding-location {
  font-family: monospace;
  font-size: 0.875rem;
  color: var(--accent-color);
}

.finding-message {
  margin: 0 0 0.5rem 0;
  font-weight: 500;
}

.finding-description {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

.finding-actions {
  margin-top: 0.75rem;
}

.suggestions-section {
  background: var(--bg-secondary);
  border-radius: 8px;
  overflow: hidden;
}

.suggestions-section h3 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 1rem 1.25rem;
  font-size: 1rem;
  border-bottom: 1px solid var(--border-color);
}

.suggestions-list {
  padding: 1rem;
}

.suggestion-card {
  padding: 1rem;
  background: var(--bg-primary);
  border-radius: 6px;
  margin-bottom: 0.75rem;
}

.suggestion-card:last-child {
  margin-bottom: 0;
}

.suggestion-header {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  margin-bottom: 0.5rem;
}

.suggestion-priority {
  font-size: 0.75rem;
  text-transform: uppercase;
  padding: 0.125rem 0.5rem;
  border-radius: 4px;
  font-weight: 500;
}

.suggestion-priority.high {
  background: #fee2e2;
  color: #991b1b;
}

.suggestion-priority.medium {
  background: #fef3c7;
  color: #92400e;
}

.suggestion-priority.low {
  background: #e0f2fe;
  color: #075985;
}

.suggestion-category {
  font-size: 0.75rem;
  text-transform: uppercase;
  color: var(--text-secondary);
}

.suggestion-description {
  margin: 0 0 0.5rem 0;
  font-weight: 500;
}

.suggestion-benefit {
  margin: 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  font-style: italic;
}
</style>
