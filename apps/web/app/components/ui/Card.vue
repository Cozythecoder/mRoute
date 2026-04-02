<template>
  <div
    :class="[
      'relative',
      // Glassmorphism base
      'bg-surface-glass/70 backdrop-blur-md',
      'border border-white/10',
      'rounded-lg',
      'shadow-glass',
      'transition-all duration-300 ease-out',
      // Hover effects
      hoverable && 'hover:bg-surface-glass-hover/85 hover:border-white/15 hover:shadow-glass-lg hover:-translate-y-0.5',
      // Selected state
      selected && 'border-cyan-500/40 shadow-[0_0_30px_-5px_rgba(6,182,212,0.2)]',
      className
    ]"
    @click="$emit('click')"
  >
    <!-- Header -->
    <div
      v-if="$slots.header || title"
      :class="[
        'flex items-center justify-between',
        'px-5 py-4',
        'border-b border-white/10',
        headerClass
      ]"
    >
      <div class="flex items-center gap-3">
        <slot name="header-prefix" />
        <div
          v-if="icon"
          :class="[
            'w-10 h-10 rounded-xl flex items-center justify-center',
            'bg-gradient-to-br from-cyan-500/20 to-blue-500/20',
            'border border-cyan-500/20'
          ]"
        >
          <UIcon :name="icon" class="w-5 h-5 text-cyan-400" />
        </div>
        <div>
          <h3 v-if="title" class="font-semibold text-white text-lg">
            {{ title }}
          </h3>
          <p v-if="subtitle" class="text-sm text-text-tertiary">
            {{ subtitle }}
          </p>
        </div>
        <slot name="header" />
      </div>
      <slot name="header-actions" />
    </div>

    <!-- Body -->
    <div :class="['p-5', bodyClass]">
      <slot />
    </div>

    <!-- Footer -->
    <div
      v-if="$slots.footer"
      :class="[
        'flex items-center justify-between',
        'px-5 py-4',
        'border-t border-white/10',
        footerClass
      ]"
    >
      <slot name="footer" />
    </div>

    <!-- Glow effect for selected state -->
    <div
      v-if="selected"
      class="absolute inset-0 rounded-lg pointer-events-none"
      style="background: radial-gradient(circle at 50% 0%, rgba(6, 182, 212, 0.1) 0%, transparent 70%);"
    />
  </div>
</template>

<script setup lang="ts">
interface Props {
  hoverable?: boolean
  selected?: boolean
  className?: string
  headerClass?: string
  bodyClass?: string
  footerClass?: string
  title?: string
  subtitle?: string
  icon?: string
}

withDefaults(defineProps<Props>(), {
  hoverable: false,
  selected: false,
  className: '',
  headerClass: '',
  bodyClass: '',
  footerClass: '',
  title: '',
  subtitle: '',
  icon: '',
})

defineEmits<{
  click: []
}>()
</script>
