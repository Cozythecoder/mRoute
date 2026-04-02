<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import ChatEmptyState from '../components/chat/ChatEmptyState.vue'
import ChatHeader from '../components/chat/ChatHeader.vue'
import ChatInput from '../components/chat/ChatInput.vue'
import ChatMessageList from '../components/chat/ChatMessageList.vue'
import AsyncState from '../components/ui/AsyncState.vue'
import Icon from '../components/ui/Icon.vue'
import { useChat } from '../composables/useChat'
import { formatRelativeTime, getUserFriendlyError } from '../utils/helpers'

definePageMeta({
  layout: 'default',
})

const toast = useToast()
const route = useRoute()
const draft = ref('')
const showSidebar = ref(false)

const {
  groupedConversations,
  currentConversation,
  messages,
  providers,
  models,
  selectedProvider,
  selectedModel,
  selectedProviderOption,
  selectedModelOption,
  availableModels,
  isInitializing,
  isLoadingProviders,
  isLoadingModels,
  isLoadingConversations,
  isLoadingConversation,
  isSending,
  isStreaming,
  error,
  initialize,
  loadConversation,
  loadConversations,
  deleteConversation,
  startNewConversation,
  setSelectedProvider,
  setSelectedModel,
  sendMessage,
} = useChat()

const conversationSections = computed(() => ([
  { key: 'today', label: 'Today', items: groupedConversations.value.today },
  { key: 'yesterday', label: 'Yesterday', items: groupedConversations.value.yesterday },
  { key: 'previous7Days', label: 'Previous 7 Days', items: groupedConversations.value.previous7Days },
  { key: 'older', label: 'Older', items: groupedConversations.value.older },
]).filter((section) => section.items.length > 0))

const conversationsCount = computed(() =>
  groupedConversations.value.today.length
  + groupedConversations.value.yesterday.length
  + groupedConversations.value.previous7Days.length
  + groupedConversations.value.older.length,
)

const hasAnyConversation = computed(() => conversationsCount.value > 0)
const providersLoading = computed(() => isInitializing.value || isLoadingProviders.value)
const modelsLoading = computed(() => isInitializing.value || isLoadingModels.value)

const pageError = computed(() => {
  return error.value
    ? getUserFriendlyError(error.value, 'The chat workspace could not be prepared right now.')
    : null
})

const inputDisabled = computed(() =>
  isInitializing.value
  || isLoadingConversation.value
  || !selectedProvider.value
  || !selectedModel.value
  || providers.value.length === 0,
)

const routeSummary = computed(() => {
  if (selectedProviderOption.value && selectedModelOption.value) {
    return `${selectedProviderOption.value.label} · ${selectedModelOption.value.name}`
  }

  if (selectedProviderOption.value) {
    return `${selectedProviderOption.value.label} · pick a model`
  }

  return 'Select a provider and model to begin'
})

const mainSurfaceState = computed(() => {
  if (isInitializing.value && messages.value.length === 0) return 'loading'
  if (pageError.value && providers.value.length === 0 && messages.value.length === 0) return 'error'
  if (!providersLoading.value && providers.value.length === 0) return 'no-providers'
  if (selectedProvider.value && !modelsLoading.value && availableModels.value.length === 0) return 'no-models'
  if (messages.value.length === 0 && !isLoadingConversation.value) return 'empty'
  return 'messages'
})

function closeSidebar() {
  showSidebar.value = false
}

function applyRouteSelection() {
  const queryModel = typeof route.query.model === 'string' ? route.query.model : null
  const queryProvider = typeof route.query.provider === 'string' ? route.query.provider : null

  if (queryModel && models.value.some((model) => model.id === queryModel)) {
    setSelectedModel(queryModel)
    return
  }

  if (queryProvider && providers.value.some((provider) => provider.name === queryProvider)) {
    setSelectedProvider(queryProvider)
  }
}

async function initializePage() {
  try {
    await initialize()
    applyRouteSelection()
  } catch (err) {
    toast.add({
      title: 'Chat setup failed',
      description: getUserFriendlyError(err, 'Unable to initialize the chat page.'),
      color: 'error',
    })
  }
}

async function handleSend(content: string) {
  try {
    await sendMessage(content)
  } catch (err) {
    toast.add({
      title: 'Send failed',
      description: getUserFriendlyError(err, 'The request could not be completed.'),
      color: 'error',
    })
  }
}

async function handleOpenConversation(id: string) {
  try {
    await loadConversation(id)
    closeSidebar()
  } catch (err) {
    toast.add({
      title: 'Conversation unavailable',
      description: getUserFriendlyError(err, 'Failed to load the conversation.'),
      color: 'error',
    })
  }
}

async function handleDeleteConversation(id: string) {
  try {
    await deleteConversation(id)
    await loadConversations()
    toast.add({
      title: 'Conversation deleted',
      color: 'success',
    })
  } catch (err) {
    toast.add({
      title: 'Delete failed',
      description: getUserFriendlyError(err, 'Failed to delete the conversation.'),
      color: 'error',
    })
  }
}

function handleNewChat() {
  startNewConversation()
  draft.value = ''
  closeSidebar()
}

async function copyMessage(content: string) {
  try {
    await navigator.clipboard.writeText(content)
    toast.add({
      title: 'Copied message',
      color: 'success',
    })
  } catch {
    toast.add({
      title: 'Copy failed',
      description: 'Clipboard access was not available.',
      color: 'error',
    })
  }
}

watch(
  () => [route.query.model, route.query.provider, models.value.length, providers.value.length],
  () => {
    applyRouteSelection()
  },
  { immediate: true },
)

onMounted(async () => {
  await initializePage()
})
</script>

<template>
  <div class="mx-auto grid max-w-7xl gap-4 px-4 py-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:px-6 xl:px-8">
    <Transition name="fade">
      <div
        v-if="showSidebar"
        class="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
        @click="closeSidebar"
      />
    </Transition>

    <aside
      :class="[
        'fixed inset-y-0 left-0 z-40 flex w-[min(88vw,340px)] flex-col overflow-hidden border-r border-white/10 bg-slate-950/96 shadow-[0_30px_80px_-35px_rgba(0,0,0,0.8)] backdrop-blur-xl transition-transform duration-300 lg:static lg:z-auto lg:w-auto lg:translate-x-0 lg:rounded-lg lg:border lg:border-white/10 lg:bg-slate-950/75 lg:shadow-glass',
        showSidebar ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      ]"
    >
      <div class="flex items-start justify-between gap-4 border-b border-white/10 p-5">
        <div class="space-y-2">
          <div class="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200">
            <span class="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
            History
          </div>
          <div>
            <h2 class="text-lg font-semibold text-white">Conversations</h2>
            <p class="mt-1 text-sm text-slate-400">{{ conversationsCount }} stored chats</p>
          </div>
        </div>

        <button
          class="rounded-md border border-white/10 p-2 text-slate-400 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 lg:hidden"
          @click="closeSidebar"
        >
          <Icon icon="close" :size="16" />
        </button>
      </div>

      <div class="space-y-4 border-b border-white/10 p-5">
        <button
          class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-cyan-500/25 bg-gradient-to-r from-cyan-500/18 to-sky-500/18 px-4 text-sm font-medium text-cyan-100 transition-all duration-300 hover:from-cyan-500/28 hover:to-sky-500/28 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          @click="handleNewChat"
        >
          <Icon icon="plus" :size="14" />
          New chat
        </button>

        <div class="rounded-lg border border-white/8 bg-white/4 p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-slate-500">Current route</p>
          <p class="mt-2 text-sm text-slate-200">{{ routeSummary }}</p>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-4">
        <div
          v-if="isLoadingConversations && !hasAnyConversation"
          class="space-y-3"
          aria-busy="true"
          role="status"
        >
          <div v-for="index in 5" :key="index" class="h-20 rounded-lg border border-white/8 bg-slate-900/75" />
        </div>

        <AsyncState
          v-else-if="!hasAnyConversation"
          state="empty"
          compact
          title="No conversations yet"
          description="Start a new routed chat and it will appear here for quick access."
        />

        <div v-else class="space-y-4">
          <section
            v-for="section in conversationSections"
            :key="section.key"
            class="space-y-2"
          >
            <p class="px-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              {{ section.label }}
            </p>

            <div
              v-for="conversation in section.items"
              :key="conversation.id"
              class="flex items-start gap-2 rounded-lg border border-white/6 bg-slate-900/55 p-2 transition-all duration-300 hover:border-cyan-500/20 hover:bg-slate-900/80"
              :class="currentConversation?.id === conversation.id ? 'border-cyan-500/25 bg-cyan-500/8' : ''"
            >
              <button
                type="button"
                class="min-w-0 flex-1 rounded-md px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                @click="handleOpenConversation(conversation.id)"
              >
                <div class="space-y-1">
                  <p class="truncate text-sm font-medium text-white">{{ conversation.title }}</p>
                  <p v-if="conversation.lastMessage" class="line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {{ conversation.lastMessage }}
                  </p>
                  <p class="text-xs text-slate-500">{{ formatRelativeTime(conversation.updatedAt) }}</p>
                </div>
              </button>

              <button
                type="button"
                class="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition-all duration-300 hover:bg-rose-500/10 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                aria-label="Delete conversation"
                @click.stop="handleDeleteConversation(conversation.id)"
              >
                <Icon icon="trash" :size="14" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </aside>

    <section class="min-w-0 space-y-4">
      <div class="flex items-center justify-between gap-3 lg:hidden">
        <button
          class="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm font-medium text-slate-200 transition-all duration-300 hover:border-cyan-500/20 hover:bg-white/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          @click="showSidebar = true"
        >
          <Icon icon="menu" :size="15" />
          Conversations
        </button>

        <div class="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-400">
          {{ conversationsCount }} saved
        </div>
      </div>

      <ChatHeader
        :title="currentConversation?.title || 'New chat'"
        :providers="providers"
        :models="availableModels"
        :selected-provider="selectedProvider"
        :selected-model="selectedModel"
        :loading-providers="providersLoading"
        :loading-models="modelsLoading"
        :is-connected="Boolean(selectedProviderOption?.available)"
        @update:provider="setSelectedProvider"
        @update:model="setSelectedModel"
        @new-chat="handleNewChat"
      />

      <div
        v-if="pageError"
        class="flex flex-col gap-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between"
        role="alert"
      >
        <div class="flex items-start gap-3">
          <Icon icon="warning" :size="18" class-name="mt-0.5 text-rose-300" />
          <p class="leading-relaxed">{{ pageError }}</p>
        </div>
        <button
          class="inline-flex h-9 items-center justify-center rounded-md border border-rose-500/25 px-3 text-xs font-medium transition-colors hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          @click="initializePage"
        >
          Retry setup
        </button>
      </div>

      <div class="overflow-hidden rounded-lg border border-white/10 bg-slate-950/75 shadow-glass backdrop-blur-xl">
        <div class="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3 text-xs text-slate-400 sm:px-5">
          <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1">
            {{ selectedProviderOption?.label || 'No provider selected' }}
          </span>
          <span class="rounded-full border border-white/10 bg-white/5 px-3 py-1">
            {{ selectedModelOption?.name || 'No model selected' }}
          </span>
          <span class="sm:ml-auto">
            {{ currentConversation ? `Updated ${formatRelativeTime(currentConversation.updatedAt)}` : 'Ready for a new conversation' }}
          </span>
        </div>

        <div class="min-h-[32rem] bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.08),_transparent_32%),linear-gradient(180deg,_rgba(9,12,20,0.92),_rgba(5,8,16,0.98))]">
          <AsyncState
            v-if="mainSurfaceState === 'loading'"
            state="loading"
            title="Preparing chat workspace"
            description="Loading providers, models, and conversation history."
            :loading-rows="3"
          />

          <AsyncState
            v-else-if="mainSurfaceState === 'error'"
            state="error"
            title="Chat setup failed"
            :description="pageError || 'The chat workspace could not be prepared.'"
            action-label="Retry setup"
            @action="initializePage"
          />

          <AsyncState
            v-else-if="mainSurfaceState === 'no-providers'"
            state="empty"
            title="No providers available"
            description="Configure at least one provider before sending routed chat messages."
          />

          <AsyncState
            v-else-if="mainSurfaceState === 'no-models'"
            state="empty"
            title="No models available for this provider"
            description="Choose another provider or refresh the catalog so mRoute can route this chat."
            action-label="Reload setup"
            @action="initializePage"
          />

          <ChatEmptyState
            v-else-if="mainSurfaceState === 'empty'"
            :provider-label="selectedProviderOption?.label || null"
            :model-label="selectedModelOption?.name || null"
            @select="draft = $event"
          />

          <ChatMessageList
            v-else
            :messages="messages"
            :is-streaming="isStreaming"
            :is-loading="isLoadingConversation"
            @copy="copyMessage"
          />
        </div>

        <div
          v-if="inputDisabled && !isInitializing"
          class="border-t border-white/10 px-4 py-3 text-sm text-slate-400 sm:px-5"
        >
          Select a provider and model before sending a message.
        </div>

        <ChatInput
          v-model="draft"
          :disabled="inputDisabled"
          :is-loading="isSending || isStreaming"
          :placeholder="selectedModelOption ? `Message ${selectedModelOption.name}` : 'Select a provider and model first'"
          @send="handleSend"
        />
      </div>
    </section>

    <UNotifications />
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 300ms ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
