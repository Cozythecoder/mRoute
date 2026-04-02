<template>
  <div class="image-viewer h-full flex flex-col bg-gray-900">
    <!-- Header -->
    <div class="flex items-center justify-between px-4 py-2 bg-gray-800 border-b border-gray-700">
      <div class="flex items-center gap-2">
        <UIcon name="i-heroicons-photo" class="text-gray-400" />
        <span class="text-white font-medium">{{ fileName }}</span>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          icon="i-heroicons-magnifying-glass-plus"
          size="xs"
          variant="ghost"
          color="neutral"
          :disabled="scale >= 3"
          @click="zoomIn"
        />
        <span class="text-gray-400 text-sm w-16 text-center">{{ Math.round(scale * 100) }}%</span>
        <UButton
          icon="i-heroicons-magnifying-glass-minus"
          size="xs"
          variant="ghost"
          color="neutral"
          :disabled="scale <= 0.25"
          @click="zoomOut"
        />
        <UButton
          icon="i-heroicons-arrow-uturn-left"
          size="xs"
          variant="ghost"
          color="neutral"
          @click="resetZoom"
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

    <!-- Image Container -->
    <div
      class="flex-1 overflow-auto flex items-center justify-center relative"
      @wheel="handleWheel"
    >
      <div v-if="loading" class="flex items-center justify-center">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-4xl text-gray-400" />
      </div>

      <div v-else-if="error" class="text-red-400 p-4">
        {{ error }}
      </div>

      <img
        v-else-if="imageData"
        :src="imageData"
        :alt="fileName"
        class="max-w-none transition-transform"
        :style="{ transform: `scale(${scale})` }"
        @load="onImageLoad"
      />

      <div v-else class="text-gray-400">
        No image to display
      </div>
    </div>

    <!-- Info Footer -->
    <div class="px-4 py-2 bg-gray-800 border-t border-gray-700 text-xs text-gray-400 flex justify-between">
      <span v-if="imageInfo">{{ imageInfo.width }} x {{ imageInfo.height }} px</span>
      <span v-if="fileSize">{{ formatSize(fileSize) }}</span>
      <span v-if="mimeType">{{ mimeType }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

interface Props {
  filePath: string;
}

interface ImageFileResponse {
  path: string;
  type: 'image';
  mimeType: string;
  data: string;
  size: number;
  mtime: string;
}

interface OtherFileResponse {
  path: string;
  type: 'pdf' | 'notebook' | 'text';
}

type FileReadResponse = ImageFileResponse | OtherFileResponse;

const props = defineProps<Props>();

// State
const loading = ref(false);
const error = ref('');
const imageData = ref('');
const fileSize = ref(0);
const mimeType = ref('');
const scale = ref(1);
const imageInfo = ref<{ width: number; height: number } | null>(null);

// Computed
const fileName = computed(() => props.filePath.split('/').pop() || props.filePath);

// Methods
async function loadImage() {
  if (!props.filePath) return;

  loading.value = true;
  error.value = '';

  try {
    const response = await $fetch<FileReadResponse>('/api/files/read', {
      query: { path: props.filePath },
    });

    if (response.type === 'image') {
      imageData.value = `data:${response.mimeType};base64,${response.data}`;
      fileSize.value = response.size;
      mimeType.value = response.mimeType;
    } else {
      error.value = `Unexpected file type: ${response.type}`;
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load image';
  } finally {
    loading.value = false;
  }
}

function onImageLoad(event: Event) {
  const img = event.target as HTMLImageElement;
  imageInfo.value = {
    width: img.naturalWidth,
    height: img.naturalHeight,
  };
}

function zoomIn() {
  scale.value = Math.min(3, scale.value * 1.25);
}

function zoomOut() {
  scale.value = Math.max(0.25, scale.value / 1.25);
}

function resetZoom() {
  scale.value = 1;
}

function handleWheel(event: WheelEvent) {
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    if (event.deltaY < 0) {
      zoomIn();
    } else {
      zoomOut();
    }
  }
}

function download() {
  if (!imageData.value) return;

  const link = document.createElement('a');
  link.href = imageData.value;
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

onMounted(() => {
  loadImage();
});
</script>
