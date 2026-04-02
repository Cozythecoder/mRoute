<script setup lang="ts">
/**
 * BridgePanel - Main bridge control panel using Reka UI
 */
import RekaCard from '@/components/reka/layout/RekaCard.vue'
import RekaBadge from '@/components/reka/feedback/RekaBadge.vue'
import RekaButton from '@/components/reka/RekaButton.vue'
import RekaDialog from '@/components/reka/overlay/RekaDialog.vue'
import RekaTabs from '@/components/reka/navigation/RekaTabs.vue'
import BridgeStatus from './BridgeStatus.vue'
import BridgeSessions from './BridgeSessions.vue'
import QRCodeDisplay from './QRCodeDisplay.vue'
import type { BridgeState as CoreBridgeState } from '@mroute/core/bridge'

type BridgeState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stopped'

interface BridgeSession {
  id: string
  status: 'active' | 'completed' | 'failed' | 'interrupted'
  startTime: number
  endTime?: number
  activities: Array<{ type: string; summary: string }>
  currentActivity: { summary: string } | null
}

interface BridgeData {
  running: boolean
  state: BridgeState
  bridgeId?: string
  environmentId?: string
  activeSessions: number
  maxSessions: number
  error?: string
  lastActivity?: number
  connectUrl?: string
  sessions?: BridgeSession[]
}

const props = defineProps<{
  bridge: BridgeData | null
}>()

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'stop', force: boolean): void
  (e: 'killSession', sessionId: string, force: boolean): void
  (e: 'refresh'): void
}>()

const isRunning = computed(() => props.bridge?.running ?? false)
const isStarting = ref(false)
const showQR = ref(false)
const showStopConfirm = ref(false)
const stopForce = ref(false)

const tabItems = [
  { id: 'status', label: 'Status', icon: 'i-lucide-activity' },
  { id: 'sessions', label: 'Sessions', icon: 'i-lucide-users' },
]

const activeTab = ref('status')

async function handleStart() {
  isStarting.value = true
  emit('start')
  setTimeout(() => {
    isStarting.value = false
  }, 1000)
}

function openStopDialog(force: boolean) {
  stopForce.value = force
  showStopConfirm.value = true
}

function confirmStop() {
  emit('stop', stopForce.value)
  showStopConfirm.value = false
}

function getStateVariant(state: BridgeState) {
  switch (state) {
    case 'connected': return 'success' as const
    case 'connecting':
    case 'reconnecting': return 'warning' as const
    case 'failed': return 'error' as const
    default: return 'neutral' as const
  }
}
</script>

<template>
  <RekaCard variant="elevated" padding="lg">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="i-lucide-signal h-5 w-5 text-accent-primary" />
          <h2 class="text-lg font-semibold text-text-primary">Remote Control</h2>
        </div>
        <RekaBadge
          v-if="bridge"
          :variant="getStateVariant(bridge.state)"
          :label="bridge.running ? 'Active' : 'Inactive'"
          size="md"
        />
      </div>
    </template>

    <div v-if="!bridge?.running" class="text-center py-10 space-y-5">
      <div class="i-lucide-signal-off h-16 w-16 mx-auto text-text-tertiary" />
      <div class="space-y-2">
        <p class="text-text-secondary font-medium">Bridge is not running</p>
        <p class="text-sm text-text-tertiary max-w-sm mx-auto">
          Start the bridge to enable remote control from claude.ai.
          You'll be able to spawn sessions and control this machine remotely.
        </p>
      </div>
      <RekaButton
        variant="primary"
        size="lg"
        :loading="isStarting"
        @click="handleStart"
      >
        <div class="i-lucide-play h-4 w-4" />
        Start Bridge
      </RekaButton>
    </div>

    <div v-else class="space-y-6">
      <!-- Connection QR Code -->
      <div v-if="bridge.connectUrl" class="space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-medium text-text-secondary">Connection</h3>
          <RekaButton
            variant="ghost"
            size="sm"
            @click="showQR = !showQR"
          >
            <div :class="showQR ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="h-4 w-4" />
            {{ showQR ? 'Hide QR' : 'Show QR' }}
          </RekaButton>
        </div>
        <QRCodeDisplay
          v-if="showQR"
          :url="bridge.connectUrl"
          size="md"
        />
        <div v-else class="p-4 bg-surface-tertiary rounded-lg text-center border border-dashed border-border">
          <p class="text-sm text-text-secondary">Connect URL hidden</p>
          <p class="text-xs text-text-tertiary mt-1">Click "Show QR" to reveal</p>
        </div>
      </div>

      <!-- Tabs for Status and Sessions -->
      <RekaTabs
        v-model="activeTab"
        :items="tabItems"
        variant="underline"
      >
        <template #status>
          <div class="pt-4">
            <BridgeStatus
              :state="bridge.state"
              :bridge-id="bridge.bridgeId"
              :environment-id="bridge.environmentId"
              :active-sessions="bridge.activeSessions"
              :max-sessions="bridge.maxSessions"
              :error="bridge.error"
              :last-activity="bridge.lastActivity"
            />
          </div>
        </template>

        <template #sessions>
          <div class="pt-4">
            <BridgeSessions
              :sessions="bridge.sessions || []"
              @kill="(id, force) => emit('killSession', id, force)"
              @refresh="emit('refresh')"
            />
          </div>
        </template>
      </RekaTabs>

      <!-- Actions -->
      <div class="flex gap-3 pt-4 border-t border-border">
        <RekaButton
          variant="danger"
          @click="openStopDialog(false)"
        >
          <div class="i-lucide-square h-4 w-4" />
          Stop Bridge
        </RekaButton>
        <RekaButton
          variant="ghost"
          @click="openStopDialog(true)"
        >
          <div class="i-lucide-alert-triangle h-4 w-4" />
          Force Stop
        </RekaButton>
      </div>
    </div>

    <!-- Stop Confirmation Dialog -->
    <RekaDialog
      v-model="showStopConfirm"
      title="Stop Bridge"
      :description="stopForce ? 'Force stop will immediately terminate all active sessions. This may cause data loss.' : 'Are you sure you want to stop the bridge? Active sessions will be gracefully terminated.'"
      size="sm"
    >
      <template #trigger>
        <span />
      </template>
      <template #footer>
        <RekaButton variant="ghost" @click="showStopConfirm = false">
          Cancel
        </RekaButton>
        <RekaButton :variant="stopForce ? 'danger' : 'primary'" @click="confirmStop">
          {{ stopForce ? 'Force Stop' : 'Stop Bridge' }}
        </RekaButton>
      </template>
    </RekaDialog>
  </RekaCard>
</template>
