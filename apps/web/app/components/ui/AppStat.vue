<template>
  <article
    :class="[
      'ui-stat',
      'relative overflow-hidden',
      'bg-surface-glass/70 backdrop-blur-md',
      'border border-white/10',
      'rounded-2xl',
      'shadow-glass',
      'p-5',
      'transition-all duration-300 ease-out',
      'hover:bg-surface-glass-hover/85 hover:border-white/15 hover:shadow-glass-lg hover:-translate-y-1',
      accent && 'border-cyan-500/30 shadow-[0_0_30px_-5px_rgba(6,182,212,0.15)]'
    ]"
    :data-accent="accent ? 'true' : 'false'"
  >
    <!-- Glow effect for accent state -->
    <div
      v-if="accent"
      class="absolute inset-0 rounded-2xl pointer-events-none opacity-50"
      style="background: radial-gradient(circle at 50% 0%, rgba(6, 182, 212, 0.15) 0%, transparent 70%);"
    />

    <!-- Icon -->
    <div
      v-if="icon"
      :class="[
        'w-12 h-12 rounded-xl flex items-center justify-center mb-4',
        'bg-gradient-to-br from-cyan-500/20 to-blue-500/20',
        'border border-cyan-500/20',
        'shadow-lg'
      ]"
    >
      <UIcon :name="icon" class="w-6 h-6 text-cyan-400" />
    </div>

    <div class="relative z-10">
      <span class="ui-stat__label block text-sm font-medium text-text-tertiary mb-1">{{ label }}</span>
      <strong class="ui-stat__value block text-2xl font-bold text-white tracking-tight">{{ value }}</strong>
      <small
        v-if="meta"
        :class="[
          'ui-stat__meta block text-xs mt-2',
          trend === 'up' && 'text-emerald-400',
          trend === 'down' && 'text-rose-400',
          trend === 'neutral' && 'text-text-muted',
          !trend && 'text-text-muted'
        ]"
      >
        <UIcon
          v-if="trend"
          :name="trend === 'up' ? 'i-heroicons-arrow-trending-up' : trend === 'down' ? 'i-heroicons-arrow-trending-down' : 'i-heroicons-minus'"
          class="w-3.5 h-3.5 inline mr-1"
        />
        {{ meta }}
      </small>
    </div>

    <!-- Decorative gradient border on hover -->
    <div
      class="absolute inset-0 rounded-2xl p-[1px] pointer-events-none opacity-0 hover:opacity-100 transition-opacity duration-300"
      style="background: linear-gradient(135deg, rgba(6, 182, 212, 0.3), rgba(59, 130, 246, 0.3), rgba(139, 92, 246, 0.3)); -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask-composite: exclude;"
    />
  </article>
</template>

<script setup lang="ts">
interface Props {
  label: string
  value: string
  meta?: string
  accent?: boolean
  icon?: string
  trend?: 'up' | 'down' | 'neutral'
}

withDefaults(defineProps<Props>(), {
  meta: '',
  accent: false,
  icon: '',
  trend: undefined,
})
</script>

<style scoped>
.ui-stat {
  position: relative;
}
</style>
