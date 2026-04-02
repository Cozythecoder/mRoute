<script setup lang="ts">
import type { CommandDefinition } from '@mroute/core';

interface CommandListResponse {
  object: 'list';
  data: CommandDefinition[];
}

const props = defineProps<{
  modelValue: string;
  sessionId?: string;
  enabled?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'select', command: CommandDefinition, args: string): void;
  (e: 'execute', command: CommandDefinition, args: Record<string, unknown>): void;
}>();

const commands = ref<CommandDefinition[]>([]);

const inputRef = ref<HTMLInputElement | null>(null);
const showSuggestions = ref(false);
const selectedIndex = ref(0);
const cursorPosition = ref(0);

async function loadCommands() {
  const response = await fetch('/api/commands/list?platform=web');
  if (!response.ok) {
    throw new Error(`Failed to load commands: ${response.status}`);
  }
  const data = await response.json() as CommandListResponse;
  commands.value = data.data;
}

// Parse current input for slash command
const parsedInput = computed(() => {
  const input = props.modelValue;
  const beforeCursor = input.slice(0, cursorPosition.value);

  // Check if we're typing a slash command
  const match = beforeCursor.match(/\/([a-zA-Z0-9-]*)$/);
  if (!match) {
    return null;
  }

  const query = match[1]!.toLowerCase();
  const startIndex = beforeCursor.lastIndexOf('/' + match[1]);

  return {
    query,
    startIndex,
    fullMatch: match[0]
  };
});

// Filtered suggestions based on query
const suggestions = computed(() => {
  if (!parsedInput.value) {
    return [];
  }

  const query = parsedInput.value.query;
  const allCommands = commands.value;

  // Filter commands starting with query
  const filtered = allCommands.filter((cmd: CommandDefinition) =>
    cmd.name.slice(1).toLowerCase().startsWith(query) ||
    cmd.aliases?.some(alias => alias.slice(1).toLowerCase().startsWith(query))
  );

  // Sort exact matches first
  return filtered.sort((a: CommandDefinition, b: CommandDefinition) => {
    const aExact = a.name.slice(1).toLowerCase() === query;
    const bExact = b.name.slice(1).toLowerCase() === query;
    if (aExact && !bExact) return -1;
    if (bExact && !aExact) return 1;
    return a.name.localeCompare(b.name);
  });
});

// Update suggestions visibility
watch(() => props.modelValue, () => {
  if (parsedInput.value && suggestions.value.length > 0) {
    showSuggestions.value = true;
    selectedIndex.value = 0;
  } else {
    showSuggestions.value = false;
  }
});

// Handle input events
function onInput(event: Event) {
  const target = event.target as HTMLInputElement;
  cursorPosition.value = target.selectionStart || 0;
  emit('update:modelValue', target.value);
}

function onKeyup(event: KeyboardEvent) {
  const target = event.target as HTMLInputElement;
  cursorPosition.value = target.selectionStart || 0;
}

function onKeydown(event: KeyboardEvent) {
  if (!showSuggestions.value) return;

  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      selectedIndex.value = (selectedIndex.value + 1) % suggestions.value.length;
      break;
    case 'ArrowUp':
      event.preventDefault();
      selectedIndex.value = (selectedIndex.value - 1 + suggestions.value.length) % suggestions.value.length;
      break;
    case 'Tab':
    case 'Enter':
      event.preventDefault();
      {
        const selectedCommand = suggestions.value[selectedIndex.value];
        if (selectedCommand) {
          selectCommand(selectedCommand);
        }
      }
      break;
    case 'Escape':
      showSuggestions.value = false;
      break;
  }
}

function selectCommand(command: CommandDefinition) {
  if (!parsedInput.value) return;

  const beforeCursor = props.modelValue.slice(0, parsedInput.value.startIndex);
  const afterCursor = props.modelValue.slice(cursorPosition.value);

  // Check if command needs arguments
  const hasRequiredArgs = command.arguments?.some(arg => arg.required);

  if (hasRequiredArgs || command.type === 'local-jsx') {
    // Emit for dialog handling
    const remainingInput = afterCursor.trim();
    emit('select', command, remainingInput);

    // Replace slash command with empty (dialog will handle it)
    const newValue = beforeCursor + afterCursor.replace(/^\s*/, '');
    emit('update:modelValue', newValue);
  } else {
    // Direct execution for simple commands
    const newValue = beforeCursor + command.name + ' ' + afterCursor.replace(/^\s*/, '');
    emit('update:modelValue', newValue);
    emit('select', command, '');
  }

  showSuggestions.value = false;
}

function getCommandDescription(command: CommandDefinition): string {
  // Truncate description for list view
  const maxLen = 50;
  if (command.description.length > maxLen) {
    return command.description.slice(0, maxLen) + '...';
  }
  return command.description;
}

// Expose focus method
defineExpose({
  focus() {
    inputRef.value?.focus();
  }
});

onMounted(() => {
  loadCommands();
});
</script>

<template>
  <div class="slash-command-handler">
    <slot :on-input="onInput" :on-keydown="onKeydown" :on-keyup="onKeyup" />

    <!-- Suggestions Dropdown -->
    <Teleport to="body">
      <div
        v-if="showSuggestions && suggestions.length"
        class="slash-command-suggestions"
        :style="{
          position: 'absolute',
          // Position will be calculated based on input element
        }"
      >
        <div class="slash-command-suggestions__container">
          <div class="slash-command-suggestions__header">
            <UIcon name="i-heroicons-command-line" class="slash-command-suggestions__icon" />
            <span>Commands</span>
          </div>

          <div class="slash-command-suggestions__list">
            <div
              v-for="(cmd, index) in suggestions"
              :key="cmd.name"
              class="slash-command-suggestions__item"
              :class="{ 'slash-command-suggestions__item--selected': index === selectedIndex }"
              @click="selectCommand(cmd)"
              @mouseenter="selectedIndex = index"
            >
              <div class="slash-command-suggestions__item-main">
                <span class="slash-command-suggestions__item-name">{{ cmd.name }}</span>
                <span
                  v-if="cmd.aliases?.length"
                  class="slash-command-suggestions__item-aliases"
                >
                  {{ cmd.aliases[0] }}
                </span>
              </div>
              <span class="slash-command-suggestions__item-desc">
                {{ getCommandDescription(cmd) }}
              </span>
            </div>
          </div>

          <div class="slash-command-suggestions__footer">
            <span><UKbd>↑</UKbd> <UKbd>↓</UKbd> Navigate</span>
            <span><UKbd>Tab</UKbd> or <UKbd>Enter</UKbd> Select</span>
            <span><UKbd>ESC</UKbd> Close</span>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.slash-command-handler {
  position: relative;
}

.slash-command-suggestions {
  z-index: 50;
  margin-top: 0.5rem;
}

.slash-command-suggestions__container {
  background: white;
  border: 1px solid var(--color-gray-200);
  border-radius: 0.5rem;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  min-width: 320px;
  max-width: 400px;
}

.slash-command-suggestions__header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--color-gray-200);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--color-gray-500);
}

.slash-command-suggestions__icon {
  width: 1rem;
  height: 1rem;
}

.slash-command-suggestions__list {
  max-height: 240px;
  overflow-y: auto;
}

.slash-command-suggestions__item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem 1rem;
  cursor: pointer;
  transition: background-color 0.15s;
  border-bottom: 1px solid var(--color-gray-100);
}

.slash-command-suggestions__item:last-child {
  border-bottom: none;
}

.slash-command-suggestions__item:hover,
.slash-command-suggestions__item--selected {
  background-color: var(--color-gray-50);
}

.slash-command-suggestions__item-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.slash-command-suggestions__item-name {
  font-weight: 600;
  color: var(--color-primary-600);
}

.slash-command-suggestions__item-aliases {
  font-size: 0.75rem;
  color: var(--color-gray-400);
}

.slash-command-suggestions__item-desc {
  font-size: 0.75rem;
  color: var(--color-gray-500);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.slash-command-suggestions__footer {
  display: flex;
  gap: 1rem;
  padding: 0.5rem 1rem;
  border-top: 1px solid var(--color-gray-200);
  background: var(--color-gray-50);
  font-size: 0.75rem;
  color: var(--color-gray-500);
}

.slash-command-suggestions__footer span {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
</style>
