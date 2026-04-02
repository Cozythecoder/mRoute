<template>
  <div class="research-panel space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h3 class="font-semibold text-lg">Research Notes</h3>
        <p class="text-sm text-gray-400">Collect and organize findings for this project</p>
      </div>
      <UButton color="primary" icon="i-heroicons-plus" @click="showAddNote = true">
        Add Note
      </UButton>
    </div>

    <!-- Search -->
    <UInput
      v-model="searchQuery"
      placeholder="Search research notes..."
      icon="i-heroicons-magnifying-glass"
    />

    <!-- Notes List -->
    <div v-if="filteredNotes.length > 0" class="grid gap-4">
      <UCard v-for="note in filteredNotes" :key="note.id" class="hover:border-blue-500/50 transition-colors">
        <div class="flex items-start justify-between">
          <div class="flex-1">
            <h4 class="font-medium">{{ note.title }}</h4>
            <p class="text-sm text-gray-400 mt-1">{{ note.content }}</p>
            <div class="flex items-center gap-2 mt-2">
              <UBadge v-for="tag in note.tags" :key="tag" size="xs" variant="soft">
                {{ tag }}
              </UBadge>
              <span class="text-xs text-gray-500">{{ formatDate(note.createdAt) }}</span>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <UButton variant="ghost" size="xs" icon="i-heroicons-pencil" @click="editNote(note)" />
            <UButton variant="ghost" size="xs" icon="i-heroicons-trash" color="error" @click="deleteNote(note.id)" />
          </div>
        </div>
      </UCard>
    </div>

    <div v-else class="text-center py-12 text-gray-500">
      <UIcon name="i-heroicons-document-text" class="w-16 h-16 mx-auto mb-4" />
      <p>No research notes yet</p>
      <UButton variant="soft" class="mt-2" @click="showAddNote = true">Add your first note</UButton>
    </div>

    <!-- Add/Edit Note Modal -->
    <UModal v-model="showAddNote" :title="editingNote ? 'Edit Note' : 'Add Research Note'">
      <template #body>
        <div class="space-y-4">
          <UFormGroup label="Title" required>
            <UInput v-model="noteForm.title" placeholder="Note title..." />
          </UFormGroup>
          <UFormGroup label="Content" required>
            <UTextarea v-model="noteForm.content" placeholder="Research findings..." :rows="6" />
          </UFormGroup>
          <UFormGroup label="Tags (comma separated)">
            <UInput v-model="noteForm.tags" placeholder="api, design, bug..." />
          </UFormGroup>
          <UFormGroup label="Source URL (optional)">
            <UInput v-model="noteForm.sourceUrl" placeholder="https://..." />
          </UFormGroup>
        </div>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="cancelNote">Cancel</UButton>
        <UButton color="primary" @click="saveNote">{{ editingNote ? 'Update' : 'Add' }}</UButton>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';

interface ResearchNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
}

const props = defineProps<{
  projectPath: string;
  projectId: string;
}>();

const notes = ref<ResearchNote[]>([]);
const searchQuery = ref('');
const showAddNote = ref(false);
const editingNote = ref<ResearchNote | null>(null);

const noteForm = ref({
  title: '',
  content: '',
  tags: '',
  sourceUrl: ''
});

const filteredNotes = computed(() => {
  if (!searchQuery.value) return notes.value;
  const query = searchQuery.value.toLowerCase();
  return notes.value.filter(n =>
    n.title.toLowerCase().includes(query) ||
    n.content.toLowerCase().includes(query) ||
    n.tags.some(t => t.toLowerCase().includes(query))
  );
});

function formatDate(date: string) {
  return new Date(date).toLocaleDateString();
}

function editNote(note: ResearchNote) {
  editingNote.value = note;
  noteForm.value = {
    title: note.title,
    content: note.content,
    tags: note.tags.join(', '),
    sourceUrl: note.sourceUrl || ''
  };
  showAddNote.value = true;
}

function cancelNote() {
  showAddNote.value = false;
  editingNote.value = null;
  noteForm.value = { title: '', content: '', tags: '', sourceUrl: '' };
}

function saveNote() {
  const tags = noteForm.value.tags.split(',').map(t => t.trim()).filter(Boolean);

  if (editingNote.value) {
    const index = notes.value.findIndex(n => n.id === editingNote.value!.id);
    if (index !== -1) {
      notes.value[index] = {
        ...editingNote.value,
        title: noteForm.value.title,
        content: noteForm.value.content,
        tags,
        sourceUrl: noteForm.value.sourceUrl,
        updatedAt: new Date().toISOString()
      };
    }
  } else {
    const newNote: ResearchNote = {
      id: crypto.randomUUID(),
      title: noteForm.value.title,
      content: noteForm.value.content,
      tags,
      sourceUrl: noteForm.value.sourceUrl,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    notes.value.unshift(newNote);
  }

  cancelNote();
}

function deleteNote(id: string) {
  if (!confirm('Delete this note?')) return;
  notes.value = notes.value.filter(n => n.id !== id);
}
</script>
