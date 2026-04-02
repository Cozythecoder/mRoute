<template>
  <section
    :class="[
      'ui-panel',
      'relative overflow-hidden',
      'bg-surface-glass/70 backdrop-blur-md',
      'border border-white/10',
      'rounded-2xl',
      'shadow-glass',
      'transition-all duration-300 ease-out',
      // Tone variations
      tone === 'accent' && 'border-cyan-500/30 shadow-[0_0_30px_-5px_rgba(6,182,212,0.15)]',
      tone === 'success' && 'border-emerald-500/30 shadow-[0_0_30px_-5px_rgba(16,185,129,0.15)]',
      tone === 'warning' && 'border-amber-500/30 shadow-[0_0_30px_-5px_rgba(245,158,11,0.15)]',
      tone === 'error' && 'border-rose-500/30 shadow-[0_0_30px_-5px_rgba(244,63,94,0.15)]',
      // Hover effects
      hoverable && 'hover:bg-surface-glass-hover/85 hover:border-white/15 hover:shadow-glass-lg',
      collapsible && 'cursor-pointer',
      className
    ]"
    :data-tone="tone"
    @click="collapsible && toggleCollapse()"
  >
    <!-- Glow effect based on tone -->
    <div
      v-if="tone !== 'default'"
      class="absolute inset-0 rounded-2xl pointer-events-none opacity-40"
      :style="toneGlowStyles[tone]"
    />

    <!-- Header -->
    <header
      v-if="$slots.header || $slots['header-actions'] || title"
      :class="[
        'ui-panel__header',
        'relative z-10',
        'flex items-center justify-between',
        'px-5 py-4',
        'border-b border-white/10',
        collapsible && 'cursor-pointer select-none'
      ]"
    >
      <div class="flex items-center gap-3">
        <!-- Icon -->
        <div
          v-if="icon"
          :class="[
            'w-10 h-10 rounded-xl flex items-center justify-center',
            'bg-gradient-to-br',
            tone === 'default' && 'from-cyan-500/20 to-blue-500/20 border border-cyan-500/20',
            tone === 'accent' && 'from-cyan-500/30 to-blue-500/30 border border-cyan-500/30',
            tone === 'success' && 'from-emerald-500/30 to-teal-500/30 border border-emerald-500/30',
            tone === 'warning' && 'from-amber-500/30 to-orange-500/30 border border-amber-500/30',
            tone === 'error' && 'from-rose-500/30 to-red-500/30 border border-rose-500/30',
            'shadow-lg'
          ]"
        >
          <UIcon
            :name="icon"
            :class="[
              'w-5 h-5',
              tone === 'default' && 'text-cyan-400',
              tone === 'accent' && 'text-cyan-400',
              tone === 'success' && 'text-emerald-400',
              tone === 'warning' && 'text-amber-400',
              tone === 'error' && 'text-rose-400',
            ]"
          />
        </div>

        <!-- Title section -->
        <div v-if="eyebrow || title || description">
          <p
            v-if="eyebrow"
            :class="[
              'ui-panel__eyebrow',
              'text-xs font-semibold uppercase tracking-wider mb-0.5',
              tone === 'default' && 'text-cyan-400',
              tone === 'accent' && 'text-cyan-400',
              tone === 'success' && 'text-emerald-400',
              tone === 'warning' && 'text-amber-400',
              tone === 'error' && 'text-rose-400',
            ]"
          >
            {{ eyebrow }}
          </p>
          <h2 v-if="title" class="ui-panel__title text-lg font-semibold text-white">{{ title }}</h2>
          <p
            v-if="description"
            class="ui-panel__description text-sm text-text-tertiary mt-0.5"
          >
            {{ description }}
          </p>
        </div>

        <slot name="header" />
      </div>

      <!-- Header actions + collapse toggle -->
      <div class="flex items-center gap-2">
        <slot name="header-actions" />
        <button
          v-if="collapsible"
          :class="[
            'p-1.5 rounded-lg transition-colors',
            'hover:bg-white/10',
            collapsed ? 'text-text-muted' : 'text-text-secondary'
          ]"
          @click.stop="toggleCollapse"
        >
          <UIcon
            :name="collapsed ? 'i-heroicons-chevron-down' : 'i-heroicons-chevron-up'"
            class="w-5 h-5"
          />
        </button>
      </div>
    </header>

    <!-- Body -->
    <div
      :class="[
        'ui-panel__body',
        'relative z-10',
        'p-5',
        collapsed && 'hidden'
      ]"
    >
      <slot />
    </div>

    <!-- Footer -->
    <div
      v-if="$slots.footer"
      :class="[
        'ui-panel__footer',
        'relative z-10',
        'flex items-center justify-between',
        'px-5 py-4',
        'border-t border-white/10',
        collapsed && 'hidden'
      ]"
    >
      <slot name="footer" />
    </div>

    <!-- Decorative gradient border -->
    <div
      v-if="gradientBorder"
      class="absolute inset-0 rounded-2xl p-[1px] pointer-events-none"
      style="background: linear-gradient(135deg, rgba(6, 182, 212, 0.3), rgba(59, 130, 246, 0.3), rgba(139, 92, 246, 0.3)); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask-composite: exclude;"
    />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

interface Props {
  eyebrow?: string
  title?: string
  description?: string
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'error'
  icon?: string
  collapsible?: boolean
  collapsed?: boolean
  hoverable?: boolean
  gradientBorder?: boolean
  className?: string
}

const props = withDefaults(defineProps<Props>(), {
  eyebrow: '',
  title: '',
  description: '',
  tone: 'default',
  icon: '',
  collapsible: false,
  collapsed: false,
  hoverable: false,
  gradientBorder: false,
  className: '',
})

const emit = defineEmits<{
  toggle: [collapsed: boolean]
}>()

const isCollapsed = ref(props.collapsed)

const toggleCollapse = () => {
  isCollapsed.value = !isCollapsed.value
  emit('toggle', isCollapsed.value)
}

const toneGlowStyles: Record<string, string> = {
  accent: 'background: radial-gradient(circle at 50% 0%, rgba(6, 182, 212, 0.12) 0%, transparent 70%);',
  success: 'background: radial-gradient(circle at 50% 0%, rgba(16, 185, 129, 0.12) 0%, transparent 70%);',
  warning: 'background: radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.12) 0%, transparent 70%);',
  error: 'background: radial-gradient(circle at 50% 0%, rgba(244, 63, 94, 0.12) 0%, transparent 70%);',
  default: '',
}
</script>

<style scoped>
.ui-panel {
  position: relative;
}
</style>
