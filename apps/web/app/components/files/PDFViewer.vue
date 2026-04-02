<template>
  <div class="pdf-viewer h-full flex flex-col bg-gray-900">
    <!-- Header -->
    <div class="flex items-center justify-between px-4 py-2 bg-gray-800 border-b border-gray-700">
      <div class="flex items-center gap-2">
        <UIcon name="i-heroicons-document" class="text-gray-400" />
        <span class="text-white font-medium">{{ fileName }}</span>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          icon="i-heroicons-chevron-left"
          size="xs"
          variant="ghost"
          color="neutral"
          :disabled="currentPage <= 1"
          @click="prevPage"
        />
        <span class="text-gray-400 text-sm">
          {{ currentPage }} / {{ totalPages }}
        </span>
        <UButton
          icon="i-heroicons-chevron-right"
          size="xs"
          variant="ghost"
          color="neutral"
          :disabled="currentPage >= totalPages"
          @click="nextPage"
        />
        <UDivider orientation="vertical" class="h-4" />
        <UButton
          icon="i-heroicons-magnifying-glass-minus"
          size="xs"
          variant="ghost"
          color="neutral"
          :disabled="scale <= 0.5"
          @click="zoomOut"
        />
        <span class="text-gray-400 text-sm w-16 text-center">{{ Math.round(scale * 100) }}%</span>
        <UButton
          icon="i-heroicons-magnifying-glass-plus"
          size="xs"
          variant="ghost"
          color="neutral"
          :disabled="scale >= 3"
          @click="zoomIn"
        />
        <UDivider orientation="vertical" class="h-4" />
        <UButton
          icon="i-heroicons-arrow-down-tray"
          size="xs"
          variant="ghost"
          color="neutral"
          @click="download"
        />
      </div>
    </div>

    <!-- PDF Content -->
    <div class="flex-1 overflow-auto bg-gray-800 flex items-center justify-center">
      <div v-if="loading" class="flex items-center justify-center">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-4xl text-gray-400" />
      </div>

      <div v-else-if="error" class="text-red-400 p-4 max-w-md text-center">
        <UIcon name="i-heroicons-exclamation-triangle" class="text-3xl mb-2" />
        <p>{{ error }}</p>
        <p v-if="errorDetails" class="text-sm text-gray-500 mt-2">{{ errorDetails }}</p>
      </div>

      <!-- Using iframe for native PDF rendering -->
      <iframe
        v-else-if="pdfUrl"
        :src="pdfUrl"
        class="w-full h-full border-0"
        :title="fileName"
      />

      <!-- Fallback for browsers without PDF support -->
      <div v-else-if="pdfData" class="text-center p-8">
        <UIcon name="i-heroicons-document-text" class="text-6xl text-gray-400 mb-4" />
        <p class="text-white mb-4">PDF loaded ({{ formatSize(fileSize) }})</p>
        <UButton color="primary" @click="download">
          Download PDF
        </UButton>
      </div>

      <div v-else class="text-gray-400">
        No PDF to display
      </div>
    </div>

    <!-- Info Footer -->
    <div class="px-4 py-2 bg-gray-800 border-t border-gray-700 text-xs text-gray-400 flex justify-between">
      <span v-if="totalPages">{{ totalPages }} pages</span>
      <span v-if="fileSize">{{ formatSize(fileSize) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';

interface Props {
  filePath: string;
}

interface PDFFileResponse {
  path: string;
  type: 'pdf';
  mimeType: string;
  data: string;
  size: number;
  mtime: string;
}

interface OtherFileResponse {
  path: string;
  type: 'image' | 'notebook' | 'text';
}

type FileReadResponse = PDFFileResponse | OtherFileResponse;

const props = defineProps<Props>();

// State
const loading = ref(false);
const error = ref('');
const errorDetails = ref('');
const pdfData = ref('');
const pdfUrl = ref('');
const fileSize = ref(0);
const currentPage = ref(1);
const totalPages = ref(0);
const scale = ref(1);

// Computed
const fileName = computed(() => props.filePath.split('/').pop() || props.filePath);

// Methods
async function loadPDF() {
  if (!props.filePath) return;

  loading.value = true;
  error.value = '';
  errorDetails.value = '';

  try {
    const response = await $fetch<FileReadResponse>('/api/files/read', {
      query: { path: props.filePath },
    });

    if (response.type === 'pdf') {
      fileSize.value = response.size;
      pdfData.value = response.data;

      // Create blob URL for native PDF rendering
      const byteCharacters = atob(pdfData.value);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'application/pdf' });
      pdfUrl.value = URL.createObjectURL(blob);

      // Estimate page count based on file size (rough approximation)
      totalPages.value = Math.max(1, Math.floor(response.size / 50000));
    } else {
      error.value = `Unexpected file type: ${response.type}`;
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load PDF';
    errorDetails.value = 'The file may be too large or in an unsupported format.';
  } finally {
    loading.value = false;
  }
}

function zoomIn() {
  scale.value = Math.min(3, scale.value * 1.25);
}

function zoomOut() {
  scale.value = Math.max(0.5, scale.value / 1.25);
}

function prevPage() {
  if (currentPage.value > 1) {
    currentPage.value--;
  }
}

function nextPage() {
  if (currentPage.value < totalPages.value) {
    currentPage.value++;
  }
}

function download() {
  if (!pdfData.value) return;

  const link = document.createElement('a');
  link.href = `data:application/pdf;base64,${pdfData.value}`;
  link.download = fileName.value;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Cleanup
onUnmounted(() => {
  if (pdfUrl.value) {
    URL.revokeObjectURL(pdfUrl.value);
  }
});

onMounted(() => {
  loadPDF();
});
</script>
