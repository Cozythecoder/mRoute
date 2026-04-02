<template>
  <div class="space-y-4">
    <!-- Content -->
    <div class="prose prose-sm dark:prose-invert max-w-none">
      <div
        ref="contentRef"
        class="whitespace-pre-wrap"
        v-html="renderedContent"
      />
    </div>

    <!-- Citations -->
    <div v-if="citations.length > 0" class="border-t border-gray-800 pt-4">
      <h4 class="text-sm font-semibold text-gray-400 mb-2 flex items-center gap-2">
        <UIcon name="i-heroicons-link" class="h-4 w-4" />
        Sources ({{ citations.length }})
      </h4>
      <ul class="space-y-2">
        <li
          v-for="citation in citations"
          :key="citation.index"
          class="flex items-start gap-2 text-sm group"
        >
          <span class="flex-shrink-0 w-5 h-5 rounded-full bg-blue-500/10 text-blue-500 text-xs font-medium flex items-center justify-center">
            {{ citation.index }}
          </span>
          <div class="flex-1 min-w-0">
            <a
              :href="citation.url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-blue-400 hover:text-blue-300 hover:underline truncate block"
              :title="citation.url"
              @click.prevent="$emit('citationClick', citation)"
            >
              {{ citation.title || citation.url }}
            </a>
            <p class="text-xs text-gray-500 truncate">
              {{ formatUrl(citation.url) }}
              <span v-if="citation.publishedDate" class="text-gray-600">
                · {{ formatDate(citation.publishedDate) }}
              </span>
            </p>
          </div>
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-heroicons-clipboard"
            class="opacity-0 group-hover:opacity-100 transition-opacity"
            @click="copyCitation(citation)"
          />
        </li>
      </ul>
    </div>

    <!-- Usage Stats -->
    <div v-if="usage" class="border-t border-gray-800 pt-3 flex items-center gap-4 text-xs text-gray-500">
      <span class="flex items-center gap-1">
        <UIcon name="i-heroicons-document-text" class="h-3 w-3" />
        {{ usage.inputTokens.toLocaleString() }} input tokens
      </span>
      <span class="flex items-center gap-1">
        <UIcon name="i-heroicons-arrow-down-circle" class="h-3 w-3" />
        {{ usage.outputTokens.toLocaleString() }} output tokens
      </span>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-2 pt-2">
      <UButton
        size="xs"
        variant="soft"
        color="info"
        icon="i-heroicons-clipboard-document"
        @click="copyFullContent"
      >
        Copy All
      </UButton>
      <UButton
        size="xs"
        variant="soft"
        color="neutral"
        icon="i-heroicons-code-bracket"
        @click="showRaw = !showRaw"
      >
        {{ showRaw ? 'Hide Raw' : 'Show Raw' }}
      </UButton>
    </div>

    <!-- Raw Content -->
    <UCollapse :model-value="showRaw">
      <pre class="text-xs bg-gray-900 p-3 rounded-lg overflow-x-auto">{{ rawContent }}</pre>
    </UCollapse>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface Citation {
  index: number;
  url: string;
  title?: string;
  publishedDate?: string;
}

interface Usage {
  inputTokens: number;
  outputTokens: number;
}

const props = defineProps<{
  content: string;
  citations: Citation[];
  usage?: Usage;
}>();

const emit = defineEmits<{
  citationClick: [citation: Citation];
  copy: [text: string];
}>();

const contentRef = ref<HTMLElement>();
const showRaw = ref(false);

const renderedContent = computed(() => {
  let html = escapeHtml(props.content);

  // Highlight citations [1], [2], etc.
  html = html.replace(/\[(\d+)\]/g, (match, num) => {
    const citation = props.citations.find(c => c.index === parseInt(num));
    if (citation) {
      return `<span class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 text-xs font-medium cursor-pointer hover:bg-blue-500/30 transition-colors" title="${escapeHtml(citation.title || citation.url)}" onclick="window.open('${citation.url}', '_blank')">${num}</span>`;
    }
    return match;
  });

  // Convert URLs to links
  html = html.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-blue-400 hover:underline">$1</a>'
  );

  // Convert markdown-style bold
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Convert code blocks
  html = html.replace(/```([\s\S]*?)```/g, '<pre class="bg-gray-900 p-2 rounded my-2 overflow-x-auto"><code>$1</code></pre>');
  html = html.replace(/`([^`]+)`/g, '<code class="bg-gray-800 px-1 rounded text-sm">$1</code>');

  return html;
});

const rawContent = computed(() => {
  return JSON.stringify({
    content: props.content,
    citations: props.citations,
    usage: props.usage
  }, null, 2);
});

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname;
  } catch {
    return url;
  }
}

function formatDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

function copyCitation(citation: Citation) {
  const text = `[${citation.index}] ${citation.title || citation.url} - ${citation.url}`;
  navigator.clipboard.writeText(text);
  emit('copy', text);
}

function copyFullContent() {
  let text = props.content + '\n\n';
  if (props.citations.length > 0) {
    text += 'Sources:\n';
    for (const c of props.citations) {
      text += `[${c.index}] ${c.title || c.url} - ${c.url}\n`;
    }
  }
  navigator.clipboard.writeText(text);
  emit('copy', text);
}
</script>
