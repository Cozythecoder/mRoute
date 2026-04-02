<!--
  CommandPalette.vue - Command search and execution palette
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import type { CommandDefinition } from '@mroute/core'
import {
  DialogRoot,
  DialogContent,
} from 'reka-ui'

interface CommandListResponse {
  object: 'list'
  data: CommandDefinition[]
}

const props = defineProps<{
  modelValue: boolean
  initialQuery?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'select', command: CommandDefinition): void
}>()

const commands = ref<CommandDefinition[]>([])
const searchQuery = ref(props.initialQuery || '')
const selectedCategory = ref<string | null>(null)

const categories = computed<string[]>(() => {
  const cats = new Set(commands.value.map(command => command.category))
  return Array.from(cats)
})

const filteredCommands = computed<CommandDefinition[]>(() => {
  let filtered = [...commands.value]

  // Filter by category
  if (selectedCategory.value) {
    filtered = filtered.filter(command => command.category === selectedCategory.value)
  }

  // Filter by search query
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    filtered = filtered.filter(command =>
      command.name.toLowerCase().includes(query) ||
      command.description.toLowerCase().includes(query) ||
      command.aliases?.some(alias => alias.toLowerCase().includes(query))
    )
  }

  return filtered
})

const groupedCommands = computed<Record<string, CommandDefinition[]>>(() => {
  const groups: Record<string, CommandDefinition[]> = {}
  for (const cmd of filteredCommands.value) {
    const category = cmd.category || 'uncategorized'
    if (!groups[category]) {
      groups[category] = []
    }
    groups[category].push(cmd)
  }
  return groups
})

const groupedCommandsEntries = computed<[string, CommandDefinition[]][]>(() => Object.entries(groupedCommands.value))

function selectCommand(command: CommandDefinition) {
  emit('select', command)
  emit('update:modelValue', false)
}

function getCommandTypeIcon(type: string) {
  switch (type) {
    case 'prompt': return 'i-heroicons-chat-bubble-left-right'
    case 'local': return 'i-heroicons-cog-6-tooth'
    case 'local-jsx': return 'i-heroicons-window'
    default: return 'i-heroicons-command-line'
  }
}

function getCategoryLabel(category: string) {
  const labels: Record<string, string> = {
    context: 'Context',
    session: 'Session',
    agent: 'Agent',
    skill: 'Skills',
    task: 'Tasks',
    config: 'Configuration',
    utility: 'Utilities',
    system: 'System'
  }
  return labels[category] || category
}

async function loadCommands() {
  const response = await fetch('/api/commands/list')
  if (!response.ok) {
    throw new Error(`Failed to load commands: ${response.status}`)
  }
  const data = await response.json() as CommandListResponse
  commands.value = data.data
}

// Refresh commands when opened
watch(() => props.modelValue, (open) => {
  if (open) {
    loadCommands()
    searchQuery.value = props.initialQuery || ''
  }
})

// Keyboard shortcuts
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('update:modelValue', false)
  }
}
</script>

<template>
  <DialogRoot :open="modelValue" @update:open="emit('update:modelValue', $event)">
    <DialogContent
      class="max-w-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-primary)] p-0"
      @keydown="onKeydown"
    >
      <Command class="command-palette">
        <!-- Search Header -->
        <div class="border-b border-[var(--border)] p-4">
          <div class="relative">
            <UIcon name="i-heroicons-magnifying-glass" class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <CommandInput
              v-model="searchQuery"
              placeholder="Type a command or search..."
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            />
            <span class="absolute right-3 top-1/2 -translate-y-1/2 rounded bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-xs text-[var(--text-tertiary)]">
              ESC
            </span>
          </div>

          <!-- Category Filter -->
          <div class="mt-3 flex flex-wrap gap-1.5">
            <button
              class="rounded-full px-3 py-1 text-xs font-medium transition-all"
              :class="selectedCategory === null ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
              @click="selectedCategory = null"
            >
              All
            </button>
            <button
              v-for="cat in categories"
              :key="cat"
              class="rounded-full px-3 py-1 text-xs font-medium transition-all"
              :class="selectedCategory === cat ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
              @click="selectedCategory = cat"
            >
              {{ getCategoryLabel(cat) }}
            </button>
          </div>
        </div>

        <!-- Command List -->
        <CommandList class="max-h-[50vh] overflow-y-auto p-2">
          <CommandEmpty class="flex flex-col items-center justify-center py-12 text-[var(--text-secondary)]">
            <UIcon name="i-heroicons-inbox" class="mb-2 h-8 w-8 text-[var(--text-tertiary)]" />
            <p class="text-sm">No commands found</p>
          </CommandEmpty>

          <div v-for="[category, cmds] in groupedCommandsEntries" :key="category">
            <CommandGroup :heading="getCategoryLabel(category)">
              <CommandItem
                v-for="cmd in cmds"
                :key="cmd.name"
                :value="cmd.name"
                class="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm outline-none transition-all hover:bg-[var(--surface-secondary)] data-[selected]:bg-cyan-500/10 data-[selected]:text-cyan-400"
                @select="selectCommand(cmd)"
              >
                <UIcon :name="getCommandTypeIcon(cmd.type)" class="h-4 w-4 text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)]" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="font-medium text-[var(--text-primary)]">{{ cmd.name }}</span>
                    <span v-if="cmd.aliases?.length" class="text-xs text-[var(--text-tertiary)]">
                      {{ cmd.aliases.join(', ') }}
                    </span>
                  </div>
                  <p class="text-xs text-[var(--text-secondary)] truncate">{{ cmd.description }}</p>
                </div>
                <div class="flex items-center gap-1.5">
                  <span
                    v-if="cmd.requiresSession"
                    class="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-400"
                  >
                    Session
                  </span>
                  <span
                    class="rounded bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-[10px] text-[var(--text-tertiary)]"
                    :class="cmd.type === 'prompt' ? 'text-cyan-400' : cmd.type === 'local-jsx' ? 'text-purple-400' : ''"
                  >
                    {{ cmd.type }}
                  </span>
                </div>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator class="my-2 h-px bg-[var(--border)]" />
          </div>
        </CommandList>

        <!-- Footer -->
        <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-3">
          <div class="flex items-center gap-4 text-xs text-[var(--text-tertiary)]">
            <span class="flex items-center gap-1">
              <kbd class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 font-mono">↑</kbd>
              <kbd class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 font-mono">↓</kbd>
              Navigate
            </span>
            <span class="flex items-center gap-1">
              <kbd class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 font-mono">Enter</kbd>
              Select
            </span>
            <span class="flex items-center gap-1">
              <kbd class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 font-mono">ESC</kbd>
              Close
            </span>
          </div>
        </div>
      </Command>
    </DialogContent>
  </DialogRoot>
</template>

<style scoped>
.command-palette :deep([cmdk-group-heading]) {
  padding: 0.5rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-tertiary);
}
</style>
