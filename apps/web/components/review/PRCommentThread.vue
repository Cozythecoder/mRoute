<template>
  <div class="pr-comment-thread">
    <div class="thread-header">
      <h4>PR Comments</h4>
      <button
        v-if="!showAddForm"
        class="btn btn-sm btn-primary"
        @click="showAddForm = true"
      >
        + Add Comment
      </button>
    </div>

    <!-- Add Comment Form -->
    <div v-if="showAddForm" class="add-comment-form">
      <div class="form-group">
        <label>Comment</label>
        <textarea
          v-model="newComment.body"
          rows="3"
          placeholder="Enter your comment..."
          class="form-textarea"
        />
      </div>

      <div class="form-row">
        <div class="form-group">
          <label>File (optional)</label>
          <input
            v-model="newComment.path"
            type="text"
            placeholder="path/to/file.js"
            class="form-input"
          >
        </div>
        <div class="form-group">
          <label>Line (optional)</label>
          <input
            v-model="newComment.line"
            type="number"
            placeholder="123"
            class="form-input"
          >
        </div>
      </div>

      <div class="form-actions">
        <button class="btn btn-secondary" @click="showAddForm = false">
          Cancel
        </button>
        <button
          class="btn btn-primary"
          :disabled="!canSubmit || isSubmitting"
          @click="submitComment"
        >
          {{ isSubmitting ? 'Posting...' : 'Post Comment' }}
        </button>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="isLoading" class="loading-state">
      <div class="spinner-sm" />
      <span>Loading comments...</span>
    </div>

    <!-- Comments List -->
    <div v-else-if="threads.length > 0" class="threads-list">
      <div
        v-for="thread in threads"
        :key="thread.id"
        class="comment-thread"
        :class="{ resolved: thread.resolved }"
      >
        <div v-if="thread.path" class="thread-location">
          <span class="file-icon">📄</span>
          <span class="file-path">{{ thread.path }}</span>
          <span v-if="thread.line" class="line-number">:{{ thread.line }}</span>
        </div>

        <div class="thread-comments">
          <div
            v-for="(comment, index) in thread.comments"
            :key="comment.id"
            class="comment"
            :class="{ reply: index > 0 }"
          >
            <div class="comment-header">
              <span class="comment-author">{{ comment.author }}</span>
              <span class="comment-time">{{ formatDate(comment.createdAt) }}</span>
            </div>
            <div class="comment-body">{{ comment.body }}</div>

            <button
              v-if="index === 0 && thread.comments.length === 1"
              class="btn btn-sm btn-link"
              @click="replyTo(comment.id)"
            >
              Reply
            </button>
          </div>
        </div>

        <!-- Reply Form -->
        <div v-if="replyingTo === thread.id" class="reply-form">
          <textarea
            v-model="replyBody"
            rows="2"
            placeholder="Write a reply..."
            class="form-textarea"
          />
          <div class="reply-actions">
            <button class="btn btn-sm btn-secondary" @click="cancelReply">
              Cancel
            </button>
            <button
              class="btn btn-sm btn-primary"
              :disabled="!replyBody.trim() || isSubmitting"
              @click="submitReply(thread.id)"
            >
              {{ isSubmitting ? 'Sending...' : 'Reply' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="empty-state">
      <p>No comments yet</p>
      <p class="hint">Be the first to comment on this PR</p>
    </div>

    <!-- Error State -->
    <div v-if="error" class="error-state">
      <p>{{ error }}</p>
      <button class="btn btn-sm btn-secondary" @click="loadComments">
        Retry
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';

interface PrComment {
  id: string;
  body: string;
  author: string;
  createdAt: string;
  path?: string;
  line?: number;
}

interface CommentThread {
  id: string;
  comments: PrComment[];
  resolved: boolean;
  path?: string;
  line?: number;
}

interface NewComment {
  body: string;
  path: string;
  line: string;
}

const props = defineProps<{
  prNumber?: number;
  repo?: string;
}>();

const emit = defineEmits<{
  'add-comment': [params: { file?: string; line?: number }];
}>();

const threads = ref<CommentThread[]>([]);
const isLoading = ref(false);
const isSubmitting = ref(false);
const showAddForm = ref(false);
const error = ref<string | null>(null);
const replyingTo = ref<string | null>(null);
const replyBody = ref('');

const newComment = ref<NewComment>({
  body: '',
  path: '',
  line: ''
});

const canSubmit = computed(() => {
  return newComment.value.body.trim().length > 0;
});

async function loadComments() {
  if (!props.prNumber) return;

  isLoading.value = true;
  error.value = null;

  try {
    const params = new URLSearchParams();
    params.append('number', props.prNumber.toString());
    if (props.repo) {
      params.append('repo', props.repo);
    }

    const response = await fetch(`/api/pr/comments?${params.toString()}`);

    if (!response.ok) {
      throw new Error(`Failed to load comments: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.success) {
      threads.value = data.threads || [];
    } else {
      throw new Error(data.message || 'Failed to load comments');
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load comments';
    console.error('Failed to load comments:', err);
  } finally {
    isLoading.value = false;
  }
}

async function submitComment() {
  if (!canSubmit.value || !props.prNumber) return;

  isSubmitting.value = true;

  try {
    const response = await fetch('/api/pr/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prNumber: props.prNumber,
        repo: props.repo,
        body: newComment.value.body,
        path: newComment.value.path || undefined,
        line: newComment.value.line ? parseInt(newComment.value.line, 10) : undefined
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to post comment: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.success) {
      // Reset form
      newComment.value = { body: '', path: '', line: '' };
      showAddForm.value = false;
      // Reload comments
      await loadComments();
    } else {
      throw new Error(data.message || 'Failed to post comment');
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to post comment';
  } finally {
    isSubmitting.value = false;
  }
}

function replyTo(commentId: string) {
  replyingTo.value = commentId;
  replyBody.value = '';
}

function cancelReply() {
  replyingTo.value = null;
  replyBody.value = '';
}

async function submitReply(threadId: string) {
  if (!replyBody.value.trim() || !props.prNumber) return;

  isSubmitting.value = true;

  try {
    const response = await fetch('/api/pr/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prNumber: props.prNumber,
        repo: props.repo,
        body: replyBody.value,
        replyTo: threadId
      })
    });

    if (!response.ok) {
      throw new Error(`Failed to post reply: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.success) {
      cancelReply();
      await loadComments();
    } else {
      throw new Error(data.message || 'Failed to post reply');
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to post reply';
  } finally {
    isSubmitting.value = false;
  }
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

onMounted(() => {
  loadComments();
});
</script>

<style scoped>
.pr-comment-thread {
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 1rem;
}

.thread-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.thread-header h4 {
  margin: 0;
  font-size: 1rem;
}

.add-comment-form {
  background: var(--bg-secondary);
  padding: 1rem;
  border-radius: 6px;
  margin-bottom: 1rem;
}

.form-group {
  margin-bottom: 0.75rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.form-row {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 0.75rem;
}

.form-input,
.form-textarea {
  width: 100%;
  padding: 0.5rem;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  font-size: 0.875rem;
  background: var(--bg-primary);
  color: var(--text-primary);
  font-family: inherit;
}

.form-textarea {
  resize: vertical;
}

.form-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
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

.btn-sm {
  padding: 0.25rem 0.75rem;
  font-size: 0.75rem;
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

.btn-link {
  background: transparent;
  color: var(--accent-color);
  padding: 0.25rem 0;
  font-size: 0.75rem;
}

.btn-link:hover {
  text-decoration: underline;
}

.loading-state {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  justify-content: center;
  padding: 2rem;
  color: var(--text-secondary);
}

.spinner-sm {
  width: 16px;
  height: 16px;
  border: 2px solid var(--border-color);
  border-top-color: var(--accent-color);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-secondary);
}

.empty-state p {
  margin: 0 0 0.5rem 0;
}

.empty-state .hint {
  font-size: 0.875rem;
  opacity: 0.7;
}

.error-state {
  text-align: center;
  padding: 1rem;
  color: #ef4444;
}

.threads-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.comment-thread {
  background: var(--bg-secondary);
  border-radius: 6px;
  overflow: hidden;
}

.comment-thread.resolved {
  opacity: 0.6;
}

.thread-location {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: var(--bg-hover);
  font-family: monospace;
  font-size: 0.75rem;
  color: var(--accent-color);
}

.file-icon {
  font-size: 0.875rem;
}

.file-path {
  color: var(--text-primary);
}

.line-number {
  color: var(--text-secondary);
}

.thread-comments {
  padding: 0.75rem;
}

.comment {
  padding: 0.75rem;
  background: var(--bg-primary);
  border-radius: 4px;
  margin-bottom: 0.5rem;
}

.comment:last-child {
  margin-bottom: 0;
}

.comment.reply {
  margin-left: 1.5rem;
  border-left: 2px solid var(--border-color);
}

.comment-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.comment-author {
  font-weight: 600;
  font-size: 0.875rem;
}

.comment-time {
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.comment-body {
  font-size: 0.875rem;
  line-height: 1.5;
  white-space: pre-wrap;
}

.reply-form {
  padding: 0.75rem;
  border-top: 1px solid var(--border-color);
  background: var(--bg-primary);
}

.reply-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 0.5rem;
}
</style>
