<script setup lang="ts">
/**
 * QRCodeDisplay - Display a QR code for bridge connection using Reka UI
 */
import RekaCard from '@/components/reka/layout/RekaCard.vue'
import RekaButton from '@/components/reka/RekaButton.vue'

interface Props {
  url: string
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md',
})

const emit = defineEmits<{
  (e: 'refresh'): void
}>()

const sizeClasses = {
  sm: 'w-32 h-32',
  md: 'w-48 h-48',
  lg: 'w-64 h-64',
}

// Generate QR code SVG data
const qrCodeSvg = ref<string>('')
const isLoading = ref(true)
const error = ref(false)

onMounted(async () => {
  try {
    const { generateQRCodeSVG } = await import('@mroute/core/bridge')
    qrCodeSvg.value = await generateQRCodeSVG({ url: props.url })
    isLoading.value = false
  } catch {
    // Fallback: display URL as text
    isLoading.value = false
    error.value = true
  }
})

async function refreshQR() {
  isLoading.value = true
  error.value = false
  try {
    const { generateQRCodeSVG } = await import('@mroute/core/bridge')
    qrCodeSvg.value = await generateQRCodeSVG({ url: props.url })
    emit('refresh')
  } catch {
    error.value = true
  } finally {
    isLoading.value = false
  }
}

const copyUrl = async () => {
  try {
    await navigator.clipboard.writeText(props.url)
    // Could add toast notification here
  } catch {
    // Silent fail
  }
}
</script>

<template>
  <RekaCard variant="elevated" padding="md" class="text-center">
    <div class="flex flex-col items-center gap-4">
      <!-- QR Code Display -->
      <div
        :class="['relative bg-white rounded-lg p-3', sizeClasses[size]]"
      >
        <div v-if="isLoading" class="absolute inset-0 flex items-center justify-center">
          <div class="i-lucide-loader-2 h-8 w-8 animate-spin text-accent-primary" />
        </div>

        <div
          v-else-if="!error && qrCodeSvg"
          v-html="qrCodeSvg"
          class="w-full h-full"
        />

        <div
          v-else
          :class="['flex items-center justify-center bg-surface-tertiary rounded', sizeClasses[size]]"
        >
          <div class="text-center px-4">
            <div class="i-lucide-qr-code h-8 w-8 mx-auto mb-2 text-text-tertiary" />
            <p class="text-xs text-text-secondary break-all">{{ url }}</p>
          </div>
        </div>
      </div>

      <!-- URL Display -->
      <div class="space-y-1">
        <div class="flex items-center gap-2 justify-center">
          <code class="text-xs font-mono text-text-secondary break-all max-w-xs">
            {{ url }}
          </code>
          <button
            class="p-1.5 rounded-md hover:bg-surface-secondary transition-colors text-text-tertiary hover:text-text-primary"
            title="Copy URL"
            @click="copyUrl"
          >
            <div class="i-lucide-copy h-4 w-4" />
          </button>
        </div>
        <p class="text-xs text-text-tertiary">
          Scan with your mobile device to connect
        </p>
      </div>

      <!-- Actions -->
      <RekaButton
        variant="ghost"
        size="sm"
        :loading="isLoading"
        @click="refreshQR"
      >
        <div class="i-lucide-refresh-cw h-4 w-4" />
        Refresh QR
      </RekaButton>
    </div>
  </RekaCard>
</template>
