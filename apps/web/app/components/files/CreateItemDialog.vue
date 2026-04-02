<script setup lang="ts">
import { ref, onMounted } from 'vue'

interface Props {
  type: 'file' | 'directory'
  parentPath: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  create: [name: string]
  cancel: []
}>()

const name = ref('')
const inputRef = ref<HTMLInputElement>()

const title = props.type === 'directory' ? 'New Folder' : 'New File'
const placeholder = props.type === 'directory' ? 'Folder name' : 'File name'

function handleCreate() {
  if (!name.value.trim()) return
  emit('create', name.value.trim())
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    handleCreate()
  } else if (event.key === 'Escape') {
    emit('cancel')
  }
}

onMounted(() => {
  inputRef.value?.focus()
})
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" @click.self="emit('cancel')">
      <div class="w-full max-w-md bg-surface-primary border border-border rounded-xl shadow-2xl p-6">
        <h3 class="text-lg font-medium mb-4">{{ title }}</h3>

        <div class="mb-4">
          <label class="block text-sm text-text-tertiary mb-1">
            in <code class="text-text-secondary bg-surface-secondary px-1 rounded">{{ parentPath || 'workspace' }}</code>
          </label>
          <input
            ref="inputRef"
            v-model="name"
            type="text"
            :placeholder="placeholder"
            class="w-full px-3 py-2 bg-surface-secondary border border-border rounded-lg text-sm outline-none focus:border-accent-primary"
            @keydown="handleKeydown"
          />
        </div>

        <div class="flex justify-end gap-2">
          <button
            class="px-4 py-2 rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-tertiary transition-colors"
            @click="emit('cancel')"
          >
            Cancel
          </button>
          <button
            class="px-4 py-2 rounded-lg text-sm font-medium bg-accent-primary text-white hover:bg-accent-primary/90 transition-colors"
            :class="{ 'opacity-50 cursor-not-allowed': !name.trim() }"
            :disabled="!name.trim()"
            @click="handleCreate"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
