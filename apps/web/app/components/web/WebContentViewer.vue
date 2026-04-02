<template>
  <div class="web-content-viewer">
    <!-- Content Type Indicator -->
    <div class="flex items-center gap-2 mb-2 text-xs text-gray-500">
      <UIcon :name="contentIcon" class="h-4 w-4" />
      <span>{{ contentTypeLabel }}</span>
      <span v-if="wordCount" class="text-gray-600">· {{ wordCount }} words</span>
    </div>

    <!-- Content -->
    <div
      ref="contentContainer"
      class="content-container bg-gray-900 rounded-lg overflow-hidden"
      :class="{ 'max-h-96': !expanded }"
    >
      <div class="p-4 overflow-y-auto" :class="contentClass">
        <!-- Render based on content type -->
        <div
          v-if="isMarkdown || isPlainText"
          class="prose prose-sm dark:prose-invert max-w-none"
          v-html="renderedContent"
        />
        <div
          v-else-if="isHtml"
          class="text-sm font-mono whitespace-pre-wrap text-gray-300"
        >
          {{ escapedContent }}
        </div>
        <pre
          v-else
          class="text-sm whitespace-pre-wrap break-words"
        ><code>{{ content }}</code></pre>
      </div>

      <!-- Fade overlay when collapsed -->
      <div
        v-if="!expanded && isOverflowing"
        class="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-gray-900 to-transparent pointer-events-none"
      />
    </div>

    <!-- Controls -->
    <div class="flex items-center justify-between mt-2">
      <div class="flex items-center gap-2">
        <UButton
          v-if="isOverflowing"
          size="xs"
          variant="soft"
          color="neutral"
          :icon="expanded ? 'i-heroicons-chevron-up' : 'i-heroicons-chevron-down'"
          @click="expanded = !expanded"
        >
          {{ expanded ? 'Show Less' : 'Show More' }}
        </UButton>

        <UButton
          size="xs"
          variant="ghost"
          color="neutral"
          icon="i-heroicons-clipboard"
          @click="copyContent"
        >
          Copy
        </UButton>
      </div>

      <div class="text-xs text-gray-500">
        {{ content.length.toLocaleString() }} chars
      </div>
    </div>

    <!-- Copy Toast -->
    <UToast v-model="showCopyToast" :timeout="2000">
      <template #title>
        <span class="flex items-center gap-2">
          <UIcon name="i-heroicons-check-circle" class="h-4 w-4 text-green-500" />
          Copied to clipboard
        </span>
      </template>
    </UToast>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue';

const props = defineProps<{
  content: string;
  contentType?: string;
}>();

const expanded = ref(false);
const isOverflowing = ref(false);
const showCopyToast = ref(false);
const contentContainer = ref<HTMLElement>();

const isMarkdown = computed(() => {
  return props.contentType?.includes('markdown') ||
    props.content.includes('# ') ||
    props.content.includes('## ') ||
    props.content.includes('```');
});

const isPlainText = computed(() => {
  return !props.contentType?.includes('html') && !isMarkdown.value;
});

const isHtml = computed(() => {
  return props.contentType?.includes('html') && !isMarkdown.value;
});

const contentClass = computed(() => {
  if (isMarkdown.value) return 'markdown-content';
  if (isHtml.value) return 'html-content';
  return 'plain-content';
});

const contentIcon = computed(() => {
  if (isMarkdown.value) return 'i-heroicons-markdown';
  if (isHtml.value) return 'i-heroicons-code-bracket';
  return 'i-heroicons-document-text';
});

const contentTypeLabel = computed(() => {
  if (isMarkdown.value) return 'Markdown';
  if (isHtml.value) return 'HTML';
  return 'Plain Text';
});

const wordCount = computed(() => {
  return props.content.split(/\s+/).filter(w => w.length > 0).length;
});

const escapedContent = computed(() => {
  return props.content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
});

const renderedContent = computed(() => {
  let html = escapeHtml(props.content);

  if (isMarkdown.value) {
    // Headers
    html = html.replace(/^#{6}\s+(.+)$/gm, '<h6>$1</h6>');
    html = html.replace(/^#{5}\s+(.+)$/gm, '<h5>$1</h5>');
    html = html.replace(/^#{4}\s+(.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^#{3}\s+(.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^#{2}\s+(.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^#{1}\s+(.+)$/gm, '<h1>$1</h1>');

    // Bold and italic
    html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" class="text-blue-400 hover:underline">$1</a>');

    // Code blocks
    html = html.replace(/```([\s\S]*?)```/g, '<pre class="bg-gray-950 p-3 rounded my-2 overflow-x-auto"><code>$1</code></pre>');
    html = html.replace(/`([^`]+)`/g, '<code class="bg-gray-800 px-1 rounded text-sm">$1</code>');

    // Lists
    html = html.replace(/^\*\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>\n)+/g, '<ul class="list-disc list-inside my-2">$&</ul>');

    // Numbered lists
    html = html.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');

    // Blockquotes
    html = html.replace(/^>\s+(.+)$/gm, '<blockquote class="border-l-2 border-gray-600 pl-4 my-2 text-gray-400">$1</blockquote>');

    // Horizontal rules
    html = html.replace(/^-{3,}$/gm, '<hr class="my-4 border-gray-700" />');

    // Paragraphs (must be last)
    html = html.replace(/^(?!<[hluqbp]|<pre|<code|<hr)(.+)$/gm, '<p class="my-2">$1</p>');
  } else {
    // Plain text: preserve line breaks
    html = html.replace(/\n/g, '<br>');
  }

  return html;
});

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function copyContent() {
  try {
    await navigator.clipboard.writeText(props.content);
    showCopyToast.value = true;
  } catch {
    console.error('Failed to copy');
  }
}

onMounted(() => {
  nextTick(() => {
    if (contentContainer.value) {
      const container = contentContainer.value.querySelector('.p-4');
      if (container) {
        isOverflowing.value = container.scrollHeight > 384; // max-h-96 = 24rem = 384px
      }
    }
  });
});
</script>

<style scoped>
.web-content-viewer {
  position: relative;
}

.content-container {
  position: relative;
}

.markdown-content :deep(h1) {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 0.5rem;
}

.markdown-content :deep(h2) {
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.markdown-content :deep(h3) {
  font-size: 1.125rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.markdown-content :deep(p) {
  margin-bottom: 0.75rem;
}

.markdown-content :deep(a) {
  color: #60a5fa;
}

.markdown-content :deep(a:hover) {
  text-decoration: underline;
}

.markdown-content :deep(pre) {
  background-color: #111827;
  padding: 0.75rem;
  border-radius: 0.375rem;
  overflow-x: auto;
}

.markdown-content :deep(code) {
  font-family: ui-monospace, SFMono-Regular, 'SF Mono', Consolas, 'Liberation Mono', Menlo, monospace;
}

.markdown-content :deep(blockquote) {
  border-left: 2px solid #4b5563;
  padding-left: 1rem;
  color: #9ca3af;
  font-style: italic;
}

.markdown-content :deep(ul) {
  list-style-type: disc;
  padding-left: 1.5rem;
  margin-bottom: 0.75rem;
}

.markdown-content :deep(li) {
  margin-bottom: 0.25rem;
}
</style>
