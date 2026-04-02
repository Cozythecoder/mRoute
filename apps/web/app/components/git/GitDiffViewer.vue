<template>
  <div class="git-diff-viewer bg-gray-50 dark:bg-gray-900 rounded-lg overflow-hidden">
    <!-- Header -->
    <div class="flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
      <UIcon name="i-heroicons-code-bracket-square" class="text-gray-500" />
      <span class="font-mono text-sm">{{ filename }}</span>
      <UBadge v-if="stats" size="xs" :color="stats.additions > 0 ? 'success' : 'neutral'">
        +{{ stats.additions }} -{{ stats.deletions }}
      </UBadge>
      <div class="flex-1"></div>
      <UButton
        v-if="isAiEnabled"
        size="xs"
        color="primary"
        variant="soft"
        icon="i-heroicons-sparkles"
        :loading="explaining"
        @click="explainDiff"
      >
        Explain
      </UButton>
    </div>

    <!-- AI Explanation -->
    <div v-if="explanation" class="px-4 py-3 bg-blue-50 dark:bg-blue-900/20 border-b border-blue-200 dark:border-blue-800">
      <div class="flex items-start gap-2">
        <UIcon name="i-heroicons-light-bulb" class="text-blue-500 mt-0.5" />
        <div class="flex-1">
          <p class="text-sm text-blue-800 dark:text-blue-200">{{ explanation }}</p>
        </div>
        <UButton
          icon="i-heroicons-x-mark"
          size="xs"
          variant="ghost"
          color="primary"
          @click="explanation = ''"
        />
      </div>
    </div>

    <!-- Diff Content -->
    <div class="overflow-auto max-h-96">
      <div
        v-for="(hunk, hunkIndex) in parsedHunks"
        :key="hunkIndex"
        class="border-b border-gray-200 dark:border-gray-700 last:border-0"
      >
        <!-- Hunk Header -->
        <div class="px-4 py-1 bg-gray-100 dark:bg-gray-800 text-xs font-mono text-gray-500">
          @@ -{{ hunk.oldStart }},{{ hunk.oldLength }} +{{ hunk.newStart }},{{ hunk.newLength }} @@
        </div>

        <!-- Hunk Lines -->
        <div
          v-for="(line, lineIndex) in hunk.lines"
          :key="lineIndex"
          class="flex text-sm font-mono leading-5"
          :class="getLineClass(line.type)"
        >
          <!-- Old Line Number -->
          <div class="w-12 px-2 text-right text-gray-400 select-none bg-opacity-50 bg-gray-100 dark:bg-gray-800">
            {{ line.oldLineNum || '' }}
          </div>

          <!-- New Line Number -->
          <div class="w-12 px-2 text-right text-gray-400 select-none bg-opacity-50 bg-gray-100 dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700">
            {{ line.newLineNum || '' }}
          </div>

          <!-- Content -->
          <div class="flex-1 px-4 whitespace-pre overflow-x-auto">
            <span class="select-none mr-2" :class="getPrefixClass(line.type)">{{ line.type }}</span>
            <span v-if="highlightLine(line.content)" v-html="highlightLine(line.content)"></span>
            <span v-else>{{ line.content }}</span>
          </div>
        </div>
      </div>

      <!-- Unified Diff Mode (for non-unified diffs) -->
      <div v-if="parsedHunks.length === 0 && diff" class="text-sm font-mono">
        <div class="px-4 py-2 text-gray-500">
          {{ diff }}
        </div>
      </div>

      <!-- Empty state -->
      <div v-if="!diff && !parsedHunks.length" class="p-4 text-center text-gray-500">
        No diff available
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

interface Props {
  diff: string;
  filename?: string;
  stats?: {
    additions: number;
    deletions: number;
  };
  isAiEnabled?: boolean;
}

const props = defineProps<Props>();

const toast = useToast();

// Types
interface DiffLine {
  type: ' ' | '-' | '+';
  content: string;
  oldLineNum?: number;
  newLineNum?: number;
}

interface DiffHunk {
  oldStart: number;
  oldLength: number;
  newStart: number;
  newLength: number;
  lines: DiffLine[];
}

// State
const explaining = ref(false);
const explanation = ref('');

// Computed
const parsedHunks = computed((): DiffHunk[] => {
  if (!props.diff) return [];
  return parseDiff(props.diff);
});

// Methods
function parseDiff(diffText: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  const lines = diffText.split('\n');

  let currentHunk: DiffHunk | null = null;
  let oldLineNum = 0;
  let newLineNum = 0;

  for (const line of lines) {
    // Skip diff header lines
    if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('---') || line.startsWith('+++')) {
      continue;
    }

    // Hunk header
    const hunkMatch = line.match(/@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunkMatch) {
      if (currentHunk) {
        hunks.push(currentHunk);
      }
      currentHunk = {
        oldStart: parseInt(hunkMatch[1]!, 10),
        oldLength: parseInt(hunkMatch[2] || '1', 10),
        newStart: parseInt(hunkMatch[3]!, 10),
        newLength: parseInt(hunkMatch[4] || '1', 10),
        lines: [],
      };
      oldLineNum = currentHunk.oldStart;
      newLineNum = currentHunk.newStart;
      continue;
    }

    // Diff line
    if (currentHunk && (line.startsWith(' ') || line.startsWith('-') || line.startsWith('+'))) {
      const type = line[0] as ' ' | '-' | '+';
      const content = line.slice(1);

      const diffLine: DiffLine = {
        type,
        content,
        oldLineNum: type !== '+' ? oldLineNum++ : undefined,
        newLineNum: type !== '-' ? newLineNum++ : undefined,
      };

      currentHunk.lines.push(diffLine);
    }
  }

  if (currentHunk) {
    hunks.push(currentHunk);
  }

  return hunks;
}

function getLineClass(type: string): string {
  switch (type) {
    case '+':
      return 'bg-green-50 dark:bg-green-900/20';
    case '-':
      return 'bg-red-50 dark:bg-red-900/20';
    default:
      return '';
  }
}

function getPrefixClass(type: string): string {
  switch (type) {
    case '+':
      return 'text-green-600 dark:text-green-400';
    case '-':
      return 'text-red-600 dark:text-red-400';
    default:
      return 'text-gray-400';
  }
}

function highlightLine(content: string): string | null {
  // Simple syntax highlighting for common patterns
  if (content.includes('//') || content.includes('#')) {
    const match = content.match(/^(.*?)(\/\/.*|#.*)$/);
    if (match) {
      return `${escapeHtml(match[1]!)}<span class="text-gray-400">${escapeHtml(match[2]!)}</span>`;
    }
  }

  // Highlight strings
  if (content.includes('"') || content.includes("'")) {
    return content.replace(
      /(["'])(.*?)(\1)/g,
      '<span class="text-green-600 dark:text-green-400">$1$2$3</span>'
    );
  }

  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function explainDiff() {
  if (!props.diff) return;

  explaining.value = true;

  try {
    const response = await $fetch<{ content?: string }>('/api/chat', {
      method: 'POST',
      body: {
        messages: [
          {
            role: 'system',
            content: 'You are a helpful assistant that explains code changes. Summarize the diff in 1-2 sentences, focusing on what changed and why it matters.',
          },
          {
            role: 'user',
            content: `Explain this diff for file ${props.filename}:\n\n${props.diff.slice(0, 2000)}`,
          },
        ],
      },
    });

    explanation.value = response.content?.trim() || 'No explanation returned.';
  } catch (err) {
    toast.add({
      title: 'Error',
      description: err instanceof Error ? err.message : 'Failed to explain diff',
      color: 'error',
    });
  } finally {
    explaining.value = false;
  }
}
</script>
