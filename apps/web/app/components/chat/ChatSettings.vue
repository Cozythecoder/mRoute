<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
  SliderRoot,
  SliderTrack,
  SliderRange,
  SliderThumb,
  SwitchRoot,
  SwitchThumb
} from 'reka-ui'

interface ChatSettings {
  temperature: number
  maxTokens: number
  topP: number
  streamResponses: boolean
  saveHistory: boolean
  autoScroll: boolean
  showTimestamps: boolean
}

interface Props {
  settings: ChatSettings
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:settings': [settings: ChatSettings]
  'reset': []
}>()

const localSettings = ref({ ...props.settings })

const isOpen = ref(false)

const hasChanges = computed(() => {
  return JSON.stringify(localSettings.value) !== JSON.stringify(props.settings)
})

const handleSave = () => {
  emit('update:settings', { ...localSettings.value })
  isOpen.value = false
}

const handleReset = () => {
  emit('reset')
  localSettings.value = { ...props.settings }
}

const handleOpenChange = (open: boolean) => {
  if (!open) {
    localSettings.value = { ...props.settings }
  }
  isOpen.value = open
}
</script>

<template>
  <DialogRoot :open="isOpen" @update:open="handleOpenChange">
    <DialogRootTrigger as-child>
      <slot name="trigger">
        <button class="p-2 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded-lg transition-colors">
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </slot>
    </DialogTrigger>

    <DialogRootPortal>
      <DialogRootOverlay class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut" />

      <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-surface-primary border border-border rounded-2xl shadow-2xl z-50 max-h-[85vh] overflow-hidden flex flex-col data-[state=open]:animate-scaleIn data-[state=closed]:animate-scaleOut">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-border">
          <DialogTitle class="text-lg font-semibold text-text-primary">
            Chat Settings
          </DialogTitle>
          <DialogRootClose class="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded-lg transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogRootClose>
        </div>

        <!-- Tabs -->
        <TabsRoot default-value="generation" class="flex-1 overflow-hidden flex flex-col">
          <TabsList class="flex gap-1 px-6 py-2 border-b border-border">
            <TabsTrigger
              value="generation"
              class="px-3 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary rounded-lg transition-colors data-[state=active]:bg-accent-primary/10 data-[state=active]:text-accent-primary"
            >
              Generation
            </TabsTrigger>
            <TabsTrigger
              value="behavior"
              class="px-3 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary rounded-lg transition-colors data-[state=active]:bg-accent-primary/10 data-[state=active]:text-accent-primary"
            >
              Behavior
            </TabsTrigger>
            <TabsTrigger
              value="display"
              class="px-3 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary rounded-lg transition-colors data-[state=active]:bg-accent-primary/10 data-[state=active]:text-accent-primary"
            >
              Display
            </TabsTrigger>
          </TabsList>

          <!-- Generation Settings -->
          <TabsContent value="generation" class="flex-1 overflow-y-auto p-6 space-y-6 data-[state=inactive]:hidden">
            <!-- Temperature -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <label class="text-sm font-medium text-text-primary">Temperature</label>
                <span class="text-sm text-accent-primary font-mono">{{ localSettings.temperature }}</span>
              </div>
              <SliderRoot
                :model-value="[localSettings.temperature]"
                :min="0"
                :max="2"
                :step="0.1"
                class="relative flex items-center w-full h-5"
                @update:model-value="(value) => localSettings.temperature = value[0] ?? localSettings.temperature"
              >
                <SliderTrack class="relative h-2 w-full grow rounded-full bg-surface-tertiary">
                  <SliderRange class="absolute h-full rounded-full bg-accent-primary" />
                </SliderTrack>
                <SliderThumb
                  class="block w-5 h-5 bg-accent-primary rounded-full shadow-md hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-accent-primary/50 cursor-grab active:cursor-grabbing"
                />
              </SliderRoot>
              <p class="text-xs text-text-tertiary">
                Controls randomness. Lower values are more deterministic, higher values more creative.
              </p>
            </div>

            <!-- Max Tokens -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <label class="text-sm font-medium text-text-primary">Max Tokens</label>
                <span class="text-sm text-accent-primary font-mono">{{ localSettings.maxTokens }}</span>
              </div>
              <SliderRoot
                :model-value="[localSettings.maxTokens]"
                :min="100"
                :max="4096"
                :step="100"
                class="relative flex items-center w-full h-5"
                @update:model-value="(value) => localSettings.maxTokens = value[0] ?? localSettings.maxTokens"
              >
                <SliderTrack class="relative h-2 w-full grow rounded-full bg-surface-tertiary">
                  <SliderRange class="absolute h-full rounded-full bg-accent-primary" />
                </SliderTrack>
                <SliderThumb
                  class="block w-5 h-5 bg-accent-primary rounded-full shadow-md hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-accent-primary/50 cursor-grab active:cursor-grabbing"
                />
              </SliderRoot>
              <p class="text-xs text-text-tertiary">
                Maximum number of tokens to generate in the response.
              </p>
            </div>

            <!-- Top P -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <label class="text-sm font-medium text-text-primary">Top P</label>
                <span class="text-sm text-accent-primary font-mono">{{ localSettings.topP }}</span>
              </div>
              <SliderRoot
                :model-value="[localSettings.topP]"
                :min="0"
                :max="1"
                :step="0.05"
                class="relative flex items-center w-full h-5"
                @update:model-value="(value) => localSettings.topP = value[0] ?? localSettings.topP"
              >
                <SliderTrack class="relative h-2 w-full grow rounded-full bg-surface-tertiary">
                  <SliderRange class="absolute h-full rounded-full bg-accent-primary" />
                </SliderTrack>
                <SliderThumb
                  class="block w-5 h-5 bg-accent-primary rounded-full shadow-md hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-accent-primary/50 cursor-grab active:cursor-grabbing"
                />
              </SliderRoot>
              <p class="text-xs text-text-tertiary">
                Nucleus sampling. Alternative to temperature for diversity control.
              </p>
            </div>
          </TabsContent>

          <!-- Behavior Settings -->
          <TabsContent value="behavior" class="flex-1 overflow-y-auto p-6 space-y-4 data-[state=inactive]:hidden">
            <!-- Stream Responses -->
            <div class="flex items-center justify-between py-2">
              <div class="space-y-1">
                <label class="text-sm font-medium text-text-primary">Stream Responses</label>
                <p class="text-xs text-text-tertiary">Show responses as they are generated</p>
              </div>
              <SwitchRoot
                v-model="localSettings.streamResponses"
                class="w-11 h-6 bg-surface-tertiary rounded-full relative data-[state=checked]:bg-accent-primary transition-colors cursor-pointer"
              >
                <SwitchThumb
                  class="block w-5 h-5 bg-white rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5"
                />
              </SwitchRoot>
            </div>

            <!-- Save History -->
            <div class="flex items-center justify-between py-2">
              <div class="space-y-1">
                <label class="text-sm font-medium text-text-primary">Save History</label>
                <p class="text-xs text-text-tertiary">Persist chat history across sessions</p>
              </div>
              <SwitchRoot
                v-model="localSettings.saveHistory"
                class="w-11 h-6 bg-surface-tertiary rounded-full relative data-[state=checked]:bg-accent-primary transition-colors cursor-pointer"
              >
                <SwitchThumb
                  class="block w-5 h-5 bg-white rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5"
                />
              </SwitchRoot>
            </div>

            <!-- Auto Scroll -->
            <div class="flex items-center justify-between py-2">
              <div class="space-y-1">
                <label class="text-sm font-medium text-text-primary">Auto Scroll</label>
                <p class="text-xs text-text-tertiary">Automatically scroll to latest messages</p>
              </div>
              <SwitchRoot
                v-model="localSettings.autoScroll"
                class="w-11 h-6 bg-surface-tertiary rounded-full relative data-[state=checked]:bg-accent-primary transition-colors cursor-pointer"
              >
                <SwitchThumb
                  class="block w-5 h-5 bg-white rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5"
                />
              </SwitchRoot>
            </div>
          </TabsContent>

          <!-- Display Settings -->
          <TabsContent value="display" class="flex-1 overflow-y-auto p-6 space-y-4 data-[state=inactive]:hidden">
            <!-- Show Timestamps -->
            <div class="flex items-center justify-between py-2">
              <div class="space-y-1">
                <label class="text-sm font-medium text-text-primary">Show Timestamps</label>
                <p class="text-xs text-text-tertiary">Display time for each message</p>
              </div>
              <SwitchRoot
                v-model="localSettings.showTimestamps"
                class="w-11 h-6 bg-surface-tertiary rounded-full relative data-[state=checked]:bg-accent-primary transition-colors cursor-pointer"
              >
                <SwitchThumb
                  class="block w-5 h-5 bg-white rounded-full shadow-sm transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5"
                />
              </SwitchRoot>
            </div>
          </TabsContent>
        </TabsRoot>

        <!-- Footer -->
        <div class="flex items-center justify-between px-6 py-4 border-t border-border bg-surface-secondary/50">
          <button
            class="text-sm text-text-tertiary hover:text-text-primary transition-colors"
            @click="handleReset"
          >
            Reset to defaults
          </button>
          <div class="flex items-center gap-2">
            <DialogRootClose
              class="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-tertiary rounded-lg transition-colors"
            >
              Cancel
            </DialogRootClose>
            <button
              class="px-4 py-2 text-sm font-medium bg-accent-primary text-surface-primary hover:bg-accent-primary/90 rounded-lg transition-colors disabled:opacity-50"
              :disabled="!hasChanges"
              @click="handleSave"
            >
              Save Changes
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes fadeOut {
  from { opacity: 1; }
  to { opacity: 0; }
}

@keyframes scaleIn {
  from { transform: translate(-50%, -50%) scale(0.95); opacity: 0; }
  to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
}

@keyframes scaleOut {
  from { transform: translate(-50%, -50%) scale(1); opacity: 1; }
  to { transform: translate(-50%, -50%) scale(0.95); opacity: 0; }
}

.animate-fadeIn { animation: fadeIn 0.2s ease-out; }
.animate-fadeOut { animation: fadeOut 0.2s ease-out; }
.animate-scaleIn { animation: scaleIn 0.2s ease-out; }
.animate-scaleOut { animation: scaleOut 0.2s ease-out; }
</style>
