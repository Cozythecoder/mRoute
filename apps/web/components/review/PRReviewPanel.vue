<template>
  <div class="pr-review-panel">
    <div class="panel-header">
      <h2>PR Review</h2>
      <div class="header-actions">
        <button
          class="btn btn-secondary"
          @click="showHistory = !showHistory"
        >
          {{ showHistory ? 'Hide' : 'Show' }} History
        </button>
        <button
          class="btn btn-primary"
          :disabled="isReviewing"
          @click="startReview"
        >
          {{ isReviewing ? 'Reviewing...' : 'New Review' }}
        </button>
      </div>
    </div>

    <!-- Review Form -->
    <div v-if="showForm" class="review-form">
      <div class="form-group">
        <label>PR Number or URL</label>
        <input
          v-model="form.prInput"
          type="text"
          placeholder="e.g., 123 or https://github.com/owner/repo/pull/123"
          class="form-input"
        >
      </div>

      <div class="form-group">
        <label>Repository (optional)</label>
        <input
          v-model="form.repo"
          type="text"
          placeholder="owner/repo"
          class="form-input"
        >
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>
            <input v-model="form.deep" type="checkbox">
            Deep Analysis (Ultra-review)
          </label>
        </div>
      </div>

      <div class="form-group">
        <label>Focus Areas</label>
        <div class="checkbox-group">
          <label v-for="area in focusAreas" :key="area.value">
            <input
              v-model="form.focus"
              type="checkbox"
              :value="area.value"
            >
            {{ area.label }}
          </label>
        </div>
      </div>

      <div class="form-actions">
        <button class="btn btn-secondary" @click="showForm = false">
          Cancel
        </button>
        <button
          class="btn btn-primary"
          :disabled="!canSubmit || isReviewing"
          @click="submitReview"
        >
          {{ isReviewing ? 'Analyzing...' : 'Start Review' }}
        </button>
      </div>
    </div>

    <!-- Active Review -->
    <div v-else-if="activeReview" class="active-review">
      <div class="review-status" :class="activeReview.status">
        <span class="status-icon">{{ statusIcon }}</span>
        <span class="status-text">{{ statusText }}</span>
        <span v-if="activeReview.repo" class="review-repo">{{ activeReview.repo }}</span>
        <span v-if="activeReview.prNumber" class="review-pr">#{{ activeReview.prNumber }}</span>
      </div>

      <ReviewResults
        v-if="activeReview.status === 'completed'"
        :review="activeReview"
        @add-comment="onAddComment"
        @subscribe="onSubscribe"
      />

      <div v-else-if="activeReview.status === 'error'" class="review-error">
        <p>Error: {{ activeReview.error }}</p>
        <button class="btn btn-secondary" @click="retryReview">
          Retry
        </button>
      </div>

      <div v-else class="review-loading">
        <div class="spinner" />
        <p>Analyzing pull request...</p>
        <p class="hint">This may take a minute for deep analysis</p>
      </div>
    </div>

    <!-- Review History -->
    <div v-if="showHistory" class="review-history">
      <h3>Recent Reviews</h3>
      <div v-if="reviews.length === 0" class="empty-state">
        No reviews yet
      </div>
      <div v-else class="review-list">
        <div
          v-for="review in reviews"
          :key="review.id"
          class="review-item"
          :class="review.status"
          @click="loadReview(review.id)"
        >
          <div class="review-item-header">
            <span class="review-status-badge" :class="review.status">
              {{ review.status }}
            </span>
            <span class="review-date">{{ formatDate(review.startedAt) }}</span>
          </div>
          <div v-if="review.repo" class="review-item-repo">
            {{ review.repo }}#{{ review.prNumber }}
          </div>
          <div v-if="review.summary" class="review-item-summary">
            {{ truncate(review.summary, 100) }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import ReviewResults from './ReviewResults.vue';

interface ReviewForm {
  prInput: string;
  repo: string;
  deep: boolean;
  focus: string[];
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

const focusAreas = [
  { value: 'security', label: 'Security' },
  { value: 'performance', label: 'Performance' },
  { value: 'maintainability', label: 'Maintainability' },
  { value: 'correctness', label: 'Correctness' },
  { value: 'style', label: 'Code Style' }
];

const showForm = ref(false);
const showHistory = ref(false);
const isReviewing = ref(false);
const activeReview = ref<ReviewResult | null>(null);
const reviews = ref<ReviewResult[]>([]);
const pollInterval = ref<NodeJS.Timeout | null>(null);

const form = ref<ReviewForm>({
  prInput: '',
  repo: '',
  deep: false,
  focus: []
});

const canSubmit = computed(() => {
  return form.value.prInput.trim().length > 0;
});

const statusIcon = computed(() => {
  switch (activeReview.value?.status) {
    case 'pending': return '⏳';
    case 'in_progress': return '🔄';
    case 'completed': return '✅';
    case 'error': return '❌';
    default: return '⏳';
  }
});

const statusText = computed(() => {
  switch (activeReview.value?.status) {
    case 'pending': return 'Queued';
    case 'in_progress': return 'Analyzing';
    case 'completed': return 'Complete';
    case 'error': return 'Failed';
    default: return 'Unknown';
  }
});

function startReview() {
  showForm.value = true;
  activeReview.value = null;
}

async function submitReview() {
  if (!canSubmit.value) return;

  isReviewing.value = true;
  showForm.value = false;

  try {
    // Parse PR input
    let prNumber: number | undefined;
    let repo = form.value.repo;
    let prUrl: string | undefined;

    if (form.value.prInput.includes('/')) {
      // URL format
      prUrl = form.value.prInput;
      const match = form.value.prInput.match(/pull\/(\d+)/);
      if (match) {
        prNumber = parseInt(match[1]!, 10);
      }
      const repoMatch = form.value.prInput.match(/github\.com\/([^/]+\/[^/]+)/);
      if (repoMatch && !repo) {
        repo = repoMatch[1];
      }
    } else {
      // Number format
      prNumber = parseInt(form.value.prInput, 10);
    }

    const response = await fetch('/api/review/pr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prUrl,
        prNumber,
        repo,
        deep: form.value.deep,
        focus: form.value.focus.length > 0 ? form.value.focus : undefined
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to start review: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.success) {
      // Start polling for status
      activeReview.value = {
        id: data.reviewId,
        status: 'pending',
        prNumber,
        repo,
        startedAt: new Date().toISOString()
      };

      startPolling(data.reviewId);
    } else {
      throw new Error(data.message || 'Failed to start review');
    }
  } catch (error) {
    activeReview.value = {
      id: `error-${Date.now()}`,
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
      startedAt: new Date().toISOString()
    };
  } finally {
    isReviewing.value = false;
  }
}

function startPolling(reviewId: string) {
  if (pollInterval.value) {
    clearInterval(pollInterval.value);
  }

  pollInterval.value = setInterval(async () => {
    try {
      const response = await fetch(`/api/review/status?id=${reviewId}`);
      if (response.ok) {
        const data = await response.json();
        if (data.review) {
          activeReview.value = data.review;

          if (data.review.status === 'completed' || data.review.status === 'error') {
            clearInterval(pollInterval.value!);
            pollInterval.value = null;
            loadReviews(); // Refresh history
          }
        }
      }
    } catch {
      // Ignore polling errors
    }
  }, 2000);
}

function retryReview() {
  if (activeReview.value) {
    submitReview();
  }
}

async function loadReview(reviewId: string) {
  try {
    const response = await fetch(`/api/review/status?id=${reviewId}`);
    if (response.ok) {
      const data = await response.json();
      if (data.review) {
        activeReview.value = data.review;
        showHistory.value = false;
      }
    }
  } catch (error) {
    console.error('Failed to load review:', error);
  }
}

async function loadReviews() {
  try {
    const response = await fetch('/api/review/status');
    if (response.ok) {
      const data = await response.json();
      reviews.value = data.reviews || [];
    }
  } catch (error) {
    console.error('Failed to load reviews:', error);
  }
}

function onAddComment(params: { file?: string; line?: number }) {
  // Emit event to parent to show comment dialog
  emit('add-comment', {
    prNumber: activeReview.value?.prNumber,
    repo: activeReview.value?.repo,
    ...params
  });
}

function onSubscribe() {
  // Emit event to parent to show subscribe dialog
  emit('subscribe', {
    prNumber: activeReview.value?.prNumber,
    repo: activeReview.value?.repo
  });
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}

function truncate(str: string, len: number): string {
  if (str.length <= len) return str;
  return str.slice(0, len) + '...';
}

const emit = defineEmits<{
  'add-comment': [params: { prNumber?: number; repo?: string; file?: string; line?: number }];
  'subscribe': [params: { prNumber?: number; repo?: string }];
}>();

onMounted(() => {
  loadReviews();
});
</script>

<style scoped>
.pr-review-panel {
  background: var(--bg-primary);
  border-radius: 8px;
  padding: 1.5rem;
  max-width: 900px;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.panel-header h2 {
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-primary);
}

.header-actions {
  display: flex;
  gap: 0.5rem;
}

.btn {
  padding: 0.5rem 1rem;
  border-radius: 4px;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: var(--accent-color, #3b82f6);
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background: var(--accent-hover, #2563eb);
}

.btn-secondary {
  background: var(--bg-secondary);
  color: var(--text-primary);
  border-color: var(--border-color);
}

.btn-secondary:hover:not(:disabled) {
  background: var(--bg-hover);
}

.review-form {
  background: var(--bg-secondary);
  padding: 1.5rem;
  border-radius: 8px;
  margin-bottom: 1.5rem;
}

.form-group {
  margin-bottom: 1rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  color: var(--text-primary);
}

.form-input {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  font-size: 0.875rem;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.form-row {
  display: flex;
  gap: 1rem;
}

.checkbox-group {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.checkbox-group label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: normal;
  cursor: pointer;
}

.form-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 1.5rem;
}

.review-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  margin-bottom: 1.5rem;
}

.review-status.pending {
  border-left: 4px solid #f59e0b;
}

.review-status.in_progress {
  border-left: 4px solid #3b82f6;
}

.review-status.completed {
  border-left: 4px solid #10b981;
}

.review-status.error {
  border-left: 4px solid #ef4444;
}

.status-icon {
  font-size: 1.25rem;
}

.status-text {
  font-weight: 500;
  text-transform: capitalize;
}

.review-repo, .review-pr {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.review-loading {
  text-align: center;
  padding: 3rem;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--border-color);
  border-top-color: var(--accent-color, #3b82f6);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 1rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.hint {
  color: var(--text-secondary);
  font-size: 0.875rem;
}

.review-error {
  text-align: center;
  padding: 2rem;
  color: #ef4444;
}

.review-history {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border-color);
}

.review-history h3 {
  margin: 0 0 1rem 0;
  font-size: 1.125rem;
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-secondary);
}

.review-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.review-item {
  padding: 1rem;
  background: var(--bg-secondary);
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.2s;
}

.review-item:hover {
  background: var(--bg-hover);
}

.review-item-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.review-status-badge {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  text-transform: uppercase;
  font-weight: 500;
}

.review-status-badge.pending {
  background: #fef3c7;
  color: #92400e;
}

.review-status-badge.in_progress {
  background: #dbeafe;
  color: #1e40af;
}

.review-status-badge.completed {
  background: #d1fae5;
  color: #065f46;
}

.review-status-badge.error {
  background: #fee2e2;
  color: #991b1b;
}

.review-date {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.review-item-repo {
  font-weight: 500;
  color: var(--accent-color);
  margin-bottom: 0.25rem;
}

.review-item-summary {
  font-size: 0.875rem;
  color: var(--text-secondary);
}
</style>
