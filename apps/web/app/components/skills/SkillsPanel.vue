<!--
  SkillsPanel.vue - Skills browser and management panel
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'

interface Skill {
  name: string
  description: string
  category: string
  categoryDisplay: string
  source: string
  sourceDisplay: string
  version: string
  executionMode: string
  hasArguments: boolean
  argumentCount: number
  hasConditions: boolean
  isActive: boolean
}

interface SkillCategory {
  id: string
  name: string
  count: number
}

interface SkillsResponse {
  success: boolean
  data: {
    skills: Skill[]
    byCategory: Record<string, Skill[]>
    total: number
    categories: SkillCategory[]
  }
}

const skills = ref<Skill[]>([])
const categories = ref<SkillCategory[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const selectedCategory = ref<string | null>(null)
const selectedSkill = ref<Skill | null>(null)
const searchQuery = ref('')

const filteredSkills = computed(() => {
  let result = skills.value

  if (selectedCategory.value) {
    result = result.filter(s => s.category === selectedCategory.value)
  }

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter(s =>
      s.name.toLowerCase().includes(query) ||
      s.description.toLowerCase().includes(query)
    )
  }

  return result
})

const groupedSkills = computed(() => {
  const groups: Record<string, Skill[]> = {}
  for (const skill of filteredSkills.value) {
    if (!groups[skill.category]) {
      groups[skill.category] = []
    }
    groups[skill.category]!.push(skill)
  }
  return groups
})

async function fetchSkills() {
  loading.value = true
  error.value = null

  try {
    const response = await fetch('/api/skills/list')
    const data: SkillsResponse = await response.json()

    if (data.success) {
      skills.value = data.data.skills
      categories.value = data.data.categories
    } else {
      error.value = 'Failed to load skills'
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Unknown error'
  } finally {
    loading.value = false
  }
}

function selectCategory(categoryId: string | null) {
  selectedCategory.value = categoryId
}

function selectSkill(skill: Skill) {
  selectedSkill.value = skill
}

function closeSkillDetails() {
  selectedSkill.value = null
}

const emit = defineEmits<{
  execute: [skill: Skill]
}>()

function executeSkill(skill: Skill) {
  emit('execute', skill)
}

onMounted(() => {
  fetchSkills()
})
</script>

<template>
  <div class="skills-panel p-4">
    <!-- Glass Header -->
    <div class="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-6">
      <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

      <div class="relative flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
            <UIcon name="i-lucide-wand-2" class="h-6 w-6 text-cyan-400" />
          </div>
          <div>
            <h2 class="text-2xl font-semibold text-[var(--text-primary)]">Skills</h2>
            <p class="text-sm text-[var(--text-secondary)]">{{ skills.length }} available</p>
          </div>
        </div>
        <span v-if="skills.length > 0" class="rounded-full bg-cyan-500/10 px-3 py-1 text-sm font-medium text-cyan-400 border border-cyan-500/20">
          {{ skills.length }} total
        </span>
      </div>

      <!-- Search -->
      <div class="relative mt-4">
        <UIcon name="i-lucide-search" class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search skills..."
          class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
        />
      </div>

      <!-- Categories -->
      <div class="mt-4 flex flex-wrap gap-2">
        <button
          :class="selectedCategory === null ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'bg-[var(--surface-primary)] text-[var(--text-secondary)] border border-[var(--border)] hover:text-[var(--text-primary)]'"
          class="rounded-full px-3 py-1.5 text-sm font-medium transition-all"
          @click="selectCategory(null)"
        >
          All
        </button>
        <button
          v-for="cat in categories"
          :key="cat.id"
          :class="selectedCategory === cat.id ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'bg-[var(--surface-primary)] text-[var(--text-secondary)] border border-[var(--border)] hover:text-[var(--text-primary)]'"
          class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-all"
          @click="selectCategory(cat.id)"
        >
          {{ cat.name }}
          <span class="rounded-full bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-[10px]">
            {{ cat.count }}
          </span>
        </button>
      </div>
    </div>

    <!-- Content -->
    <div v-if="loading" class="flex flex-col items-center justify-center py-12">
      <div class="relative h-8 w-8">
        <div class="absolute inset-0 rounded-full bg-cyan-500/20 blur-lg" />
        <UIcon name="i-lucide-loader-2" class="h-8 w-8 animate-spin text-cyan-400" />
      </div>
      <p class="mt-3 text-sm text-[var(--text-secondary)]">Loading skills...</p>
    </div>

    <div v-else-if="error" class="flex flex-col items-center justify-center py-12 text-center">
      <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10">
        <UIcon name="i-lucide-alert-circle" class="h-6 w-6 text-red-400" />
      </div>
      <p class="mt-3 text-sm text-red-400">{{ error }}</p>
    </div>

    <div v-else-if="filteredSkills.length === 0" class="flex flex-col items-center justify-center py-12 text-center">
      <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
        <UIcon name="i-lucide-search-x" class="h-6 w-6 text-[var(--text-tertiary)]" />
      </div>
      <p class="mt-3 text-sm text-[var(--text-secondary)]">No skills found</p>
    </div>

    <div v-else class="space-y-6">
      <div
        v-for="(group, category) in groupedSkills"
        :key="category"
      >
        <h3 class="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">{{ group[0]?.categoryDisplay || category }}</h3>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="skill in group"
            :key="skill.name"
            class="group cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all hover:border-cyan-500/30 hover:bg-[var(--surface-primary)]"
            :class="{ 'border-green-500/30 bg-green-500/5': skill.isActive }"
            @click="selectSkill(skill)"
          >
            <div class="flex items-start justify-between mb-2">
              <span class="font-medium text-[var(--text-primary)]">{{ skill.name }}</span>
              <div class="flex items-center gap-1">
                <span v-if="skill.isActive" class="rounded-full bg-green-500/10 px-1.5 py-0.5 text-[10px] font-medium text-green-400 border border-green-500/20">
                  active
                </span>
                <span class="rounded-full bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-[10px] text-[var(--text-tertiary)]">
                  {{ skill.sourceDisplay }}
                </span>
              </div>
            </div>
            <p class="mb-3 text-sm text-[var(--text-secondary)] line-clamp-2">{{ skill.description }}</p>
            <div class="flex items-center gap-3 text-xs text-[var(--text-tertiary)]">
              <span class="flex items-center gap-1">
                <UIcon name="i-lucide-play" class="h-3 w-3" />
                {{ skill.executionMode }}
              </span>
              <span v-if="skill.hasArguments" class="flex items-center gap-1">
                <UIcon name="i-lucide-sliders" class="h-3 w-3" />
                {{ skill.argumentCount }} arg{{ skill.argumentCount === 1 ? '' : 's' }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Skill Details Modal -->
    <Dialog :open="!!selectedSkill" @update:open="(v: boolean) => { if (!v) closeSkillDetails(); }">
      <DialogContent class="max-w-md border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div v-if="selectedSkill" class="p-6">
          <div class="mb-4 flex items-start justify-between">
            <div>
              <h3 class="text-xl font-semibold text-[var(--text-primary)]">{{ selectedSkill.name }}</h3>
              <div class="mt-2 flex items-center gap-2">
                <span class="rounded-full bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20">
                  {{ selectedSkill.categoryDisplay }}
                </span>
                <span class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]">
                  {{ selectedSkill.sourceDisplay }}
                </span>
              </div>
            </div>
          </div>

          <p class="mb-4 text-sm text-[var(--text-secondary)]">{{ selectedSkill.description }}</p>

          <div class="mb-6 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
            <div class="flex justify-between text-sm">
              <span class="text-[var(--text-tertiary)]">Version</span>
              <span class="text-[var(--text-primary)]">{{ selectedSkill.version }}</span>
            </div>
            <div class="flex justify-between text-sm">
              <span class="text-[var(--text-tertiary)]">Execution</span>
              <span class="text-[var(--text-primary)]">{{ selectedSkill.executionMode }}</span>
            </div>
            <div v-if="selectedSkill.hasArguments" class="flex justify-between text-sm">
              <span class="text-[var(--text-tertiary)]">Arguments</span>
              <span class="text-[var(--text-primary)]">{{ selectedSkill.argumentCount }}</span>
            </div>
          </div>

          <div class="flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="closeSkillDetails"
            >
              Close
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
              @click="executeSkill(selectedSkill)"
            >
              <UIcon name="i-lucide-play" class="h-4 w-4" />
              Execute
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </div>
</template>

<style scoped>
.skills-panel {
  max-width: 1200px;
  margin: 0 auto;
}

.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
