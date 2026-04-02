<script setup lang="ts">
import { computed } from 'vue'
import Button from '~/components/ui/Button.vue'
import Icon from '~/components/ui/Icon.vue'

type StateType = 'loading' | 'error' | 'empty' | 'info'

interface Props {
  state?: StateType
  title?: string
  description?: string
  actionLabel?: string
  compact?: boolean
  loadingRows?: number
  icon?: string
}

const props = withDefaults(defineProps<Props>(), {
  state: 'empty',
  title: '',
  description: '',
  actionLabel: '',
  compact: false,
  loadingRows: 3,
  icon: '',
})

const emit = defineEmits<{
  action: []
}>()

const copy = computed(() => {
  switch (props.state) {
    case 'loading':
      return {
        title: props.title || 'Loading',
        description: props.description || 'Preparing the latest data for this view.',
        icon: props.icon || 'refresh',
        toneClass: 'border-cyan-500/20 bg-cyan-500/6',
        iconClass: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/20',
      }
    case 'error':
      return {
        title: props.title || 'Something went wrong',
        description: props.description || 'Try again in a moment.',
        icon: props.icon || 'warning',
        toneClass: 'border-rose-500/20 bg-rose-500/8',
        iconClass: 'text-rose-300 bg-rose-500/10 border-rose-500/20',
      }
    case 'info':
      return {
        title: props.title || 'Nothing to review yet',
        description: props.description || 'This section will update as data becomes available.',
        icon: props.icon || 'info',
        toneClass: 'border-sky-500/20 bg-sky-500/8',
        iconClass: 'text-sky-300 bg-sky-500/10 border-sky-500/20',
      }
    default:
      return {
        title: props.title || 'No data yet',
        description: props.description || 'This area will populate once data is available.',
        icon: props.icon || 'inbox',
        toneClass: 'border-white/10 bg-white/3',
        iconClass: 'text-slate-300 bg-white/5 border-white/10',
      }
  }
})
</script>

<template>
  <div
    :class="[
      'flex flex-col items-center justify-center rounded-lg border text-center text-text-secondary transition-all duration-300',
      compact ? 'gap-3 px-4 py-8' : 'gap-4 px-6 py-12',
      copy.toneClass,
    ]"
    :aria-busy="state === 'loading'"
    :role="state === 'error' ? 'alert' : 'status'"
    :aria-live="state === 'error' ? 'assertive' : 'polite'"
  >
    <div
      :class="[
        'flex items-center justify-center rounded-lg border backdrop-blur-md shadow-[0_20px_60px_-40px_rgba(6,182,212,0.6)]',
        compact ? 'h-11 w-11' : 'h-14 w-14',
        copy.iconClass,
      ]"
    >
      <Icon
        :icon="copy.icon"
        :size="compact ? 20 : 24"
        :class-name="state === 'loading' ? 'animate-spin' : ''"
      />
    </div>

    <div class="space-y-2">
      <h3
        :class="[
          'font-semibold tracking-tight text-text-primary',
          compact ? 'text-base' : 'text-lg',
        ]"
      >
        {{ copy.title }}
      </h3>
      <p
        :class="[
          'mx-auto max-w-xl leading-relaxed text-text-secondary',
          compact ? 'text-sm' : 'text-sm sm:text-base',
        ]"
      >
        {{ copy.description }}
      </p>
    </div>

    <div
      v-if="state === 'loading'"
      class="w-full max-w-xl space-y-3"
    >
      <div
        v-for="row in loadingRows"
        :key="row"
        class="overflow-hidden rounded-lg border border-white/8 bg-white/4 p-4"
      >
        <div class="space-y-2">
          <div class="h-3 w-1/3 rounded-full bg-slate-800/80" />
          <div class="h-3 rounded-full bg-slate-900/70" />
          <div class="h-3 w-4/5 rounded-full bg-slate-900/60" />
        </div>
      </div>
    </div>

    <slot />

    <Button
      v-if="actionLabel"
      variant="secondary"
      size="sm"
      icon-left="i-heroicons-arrow-path"
      @click="emit('action')"
    >
      {{ actionLabel }}
    </Button>
  </div>
</template>
