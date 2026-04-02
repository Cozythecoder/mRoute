<template>
  <aside
    :class="[
      'sidebar fixed left-0 top-0 h-screen flex flex-col z-40',
      'transition-all duration-300 ease-out',
      isExpanded ? 'w-60' : 'w-14',
      mobileOpen ? 'mobile-open' : ''
    ]"
  >
    <!-- Logo Header -->
    <div
      :class="[
        'flex items-center h-16 flex-shrink-0',
        'border-b border-white/5',
        isExpanded ? 'px-4 justify-between' : 'px-0 justify-center'
      ]"
    >
      <div class="flex items-center gap-3 overflow-hidden">
        <!-- Logo Icon with Gradient -->
        <div class="logo-icon w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 relative overflow-hidden">
          <div class="absolute inset-0 bg-gradient-to-br from-cyan-400 to-blue-600" />
          <svg class="w-4 h-4 text-white relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>
        <!-- Logo Text -->
        <Transition name="fade">
          <span
            v-if="isExpanded"
            class="font-bold text-white text-sm tracking-tight whitespace-nowrap"
          >
            mRoute
          </span>
        </Transition>
      </div>

      <!-- Collapse Toggle -->
      <Transition name="fade">
        <button
          v-if="isExpanded"
          class="collapse-btn p-1.5 rounded-lg text-white/40 hover:text-white/80 transition-all duration-200"
          @click="toggle"
          title="Collapse sidebar"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      </Transition>
    </div>

    <!-- Main Navigation -->
    <nav class="flex-1 overflow-y-auto py-4 px-2 space-y-1 scrollbar-thin">
      <NuxtLink
        v-for="item in navItems"
        :key="item.href"
        :to="item.href"
        :class="[
          'nav-item group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 relative',
          isActive(item.href)
            ? 'nav-active text-white'
            : 'text-white/60 hover:text-white hover:bg-white/[0.03]'
        ]"
        :title="!isExpanded ? item.label : ''"
        @click="handleNavClick"
      >
        <!-- Active Indicator Bar -->
        <div
          :class="[
            'absolute left-0 w-1 h-6 rounded-r transition-all duration-200',
            isActive(item.href)
              ? 'bg-cyan-400 opacity-100 shadow-[0_0_8px_rgba(34,211,238,0.5)]'
              : 'bg-cyan-400 opacity-0'
          ]"
        />

        <!-- Icon -->
        <component
          :is="item.iconComponent"
          :class="[
            'w-5 h-5 flex-shrink-0 transition-all duration-200',
            isActive(item.href)
              ? 'text-cyan-400 drop-shadow-[0_0_4px_rgba(34,211,238,0.4)]'
              : 'text-white/50 group-hover:text-white/70'
          ]"
        />

        <!-- Label -->
        <Transition name="fade">
          <span
            v-if="isExpanded"
            class="whitespace-nowrap overflow-hidden text-truncate"
          >
            {{ item.label }}
          </span>
        </Transition>

        <!-- Tooltip for collapsed state -->
        <div
          v-if="!isExpanded"
          class="tooltip absolute left-full ml-3 px-2.5 py-1.5 rounded-md text-xs font-medium text-white bg-slate-900/95 border border-white/10 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-lg backdrop-blur-sm"
        >
          {{ item.label }}
          <div class="absolute left-0 top-1/2 -translate-x-1 -translate-y-1/2 w-2 h-2 bg-slate-900/95 border-l border-b border-white/10 rotate-45" />
        </div>
      </NuxtLink>
    </nav>

    <!-- Bottom Section -->
    <div class="p-2 border-t border-white/5 space-y-1 flex-shrink-0">
      <!-- Settings -->
      <NuxtLink
        to="/settings"
        :class="[
          'nav-item group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 relative',
          isActive('/settings')
            ? 'nav-active text-white'
            : 'text-white/60 hover:text-white hover:bg-white/[0.03]'
        ]"
        :title="!isExpanded ? 'Settings' : ''"
        @click="handleNavClick"
      >
        <div
          :class="[
            'absolute left-0 w-1 h-6 rounded-r transition-all duration-200',
            isActive('/settings')
              ? 'bg-cyan-400 opacity-100 shadow-[0_0_8px_rgba(34,211,238,0.5)]'
              : 'bg-cyan-400 opacity-0'
          ]"
        />
        <CogIcon
          :class="[
            'w-5 h-5 flex-shrink-0 transition-all duration-200',
            isActive('/settings')
              ? 'text-cyan-400 drop-shadow-[0_0_4px_rgba(34,211,238,0.4)]'
              : 'text-white/50 group-hover:text-white/70'
          ]"
        />
        <Transition name="fade">
          <span v-if="isExpanded" class="whitespace-nowrap">Settings</span>
        </Transition>

        <!-- Tooltip for collapsed state -->
        <div
          v-if="!isExpanded"
          class="tooltip absolute left-full ml-3 px-2.5 py-1.5 rounded-md text-xs font-medium text-white bg-slate-900/95 border border-white/10 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-lg backdrop-blur-sm"
        >
          Settings
          <div class="absolute left-0 top-1/2 -translate-x-1 -translate-y-1/2 w-2 h-2 bg-slate-900/95 border-l border-b border-white/10 rotate-45" />
        </div>
      </NuxtLink>

      <!-- Help -->
      <button
        :class="[
          'nav-item w-full group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 relative',
          'text-white/60 hover:text-white hover:bg-white/[0.03]'
        ]"
        :title="!isExpanded ? 'Help & Support' : ''"
      >
        <QuestionMarkCircleIcon class="w-5 h-5 flex-shrink-0 text-white/50 group-hover:text-white/70 transition-colors duration-200" />
        <Transition name="fade">
          <span v-if="isExpanded" class="whitespace-nowrap">Help</span>
        </Transition>

        <!-- Tooltip for collapsed state -->
        <div
          v-if="!isExpanded"
          class="tooltip absolute left-full ml-3 px-2.5 py-1.5 rounded-md text-xs font-medium text-white bg-slate-900/95 border border-white/10 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 shadow-lg backdrop-blur-sm"
        >
          Help & Support
          <div class="absolute left-0 top-1/2 -translate-x-1 -translate-y-1/2 w-2 h-2 bg-slate-900/95 border-l border-b border-white/10 rotate-45" />
        </div>
      </button>
    </div>

    <!-- Expand Button (when collapsed) -->
    <Transition name="fade">
      <button
        v-if="!isExpanded"
        class="expand-btn absolute -right-4 top-1/2 -translate-y-1/2 w-8 h-14 rounded-r-xl flex items-center justify-center transition-all duration-200 z-50"
        @click="toggle"
        title="Expand sidebar"
      >
        <svg class="w-4 h-4 text-white/60" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>
    </Transition>
  </aside>
</template>

<script setup lang="ts">
import { ref, computed, type Component } from 'vue'
import { useRoute } from 'vue-router'
import {
  HomeIcon,
  CubeIcon,
  SparklesIcon,
  ChatBubbleLeftRightIcon,
  UsersIcon,
  UserGroupIcon,
  FolderIcon,
  ChartBarIcon,
  CogIcon,
  QuestionMarkCircleIcon,
  PlayCircleIcon
} from '@heroicons/vue/24/outline'

const route = useRoute()

// Props with defaults for backward compatibility
const props = defineProps<{
  expanded?: boolean
  mobileOpen?: boolean
}>()

const emit = defineEmits<{
  'update:expanded': [expanded: boolean]
  'mobile-close': []
}>()

// Use prop if provided, otherwise internal state
const isExpanded = computed({
  get: () => props.expanded ?? internalExpanded.value,
  set: (value: boolean) => {
    internalExpanded.value = value
    emit('update:expanded', value)
  }
})

const internalExpanded = ref(true)

interface NavItem {
  href: string
  label: string
  iconComponent: Component
}

const navItems: NavItem[] = [
  { href: '/', label: 'Dashboard', iconComponent: HomeIcon },
  { href: '/providers', label: 'Providers', iconComponent: CubeIcon },
  { href: '/models', label: 'Models', iconComponent: SparklesIcon },
  { href: '/chat', label: 'Chat', iconComponent: ChatBubbleLeftRightIcon },
  { href: '/agents', label: 'Agents', iconComponent: UsersIcon },
  { href: '/swarm', label: 'Swarm', iconComponent: UserGroupIcon },
  { href: '/scenarios', label: 'Scenarios', iconComponent: FolderIcon },
  { href: '/analytics', label: 'Analytics', iconComponent: ChartBarIcon },
  { href: '/jobs-demo', label: 'Background Jobs', iconComponent: PlayCircleIcon },
]

const isActive = (href: string): boolean => {
  if (href === '/') {
    return route.path === '/'
  }
  return route.path === href || route.path.startsWith(`${href}/`)
}

const toggle = (): void => {
  isExpanded.value = !isExpanded.value
}

const handleNavClick = (): void => {
  // Close mobile sidebar when a nav item is clicked
  if (props.mobileOpen) {
    emit('mobile-close')
  }
}
</script>

<style scoped>
.sidebar {
  background: rgba(10, 10, 15, 0.8);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border-right: 1px solid rgba(255, 255, 255, 0.08);
}

.logo-icon {
  box-shadow: 0 0 20px rgba(6, 182, 212, 0.3);
  transition: box-shadow 0.3s ease;
}

.logo-icon:hover {
  box-shadow: 0 0 30px rgba(6, 182, 212, 0.5);
}

.nav-active {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.15), rgba(59, 130, 246, 0.15));
  border-left: none;
}

.collapse-btn {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.08);
}

.expand-btn {
  background: rgba(10, 10, 15, 0.9);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left: none;
  box-shadow: 4px 0 20px rgba(0, 0, 0, 0.3);
}

.expand-btn:hover {
  background: rgba(20, 20, 30, 0.95);
  transform: translateY(-50%) scale(1.05);
}

.expand-btn:hover svg {
  color: rgba(255, 255, 255, 0.9);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateX(-4px);
}

/* Modern thin scrollbar */
.scrollbar-thin::-webkit-scrollbar {
  width: 3px;
}

.scrollbar-thin::-webkit-scrollbar-track {
  background: transparent;
}

.scrollbar-thin::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
}

.scrollbar-thin::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.2);
}

/* Firefox scrollbar */
.scrollbar-thin {
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.1) transparent;
}

.text-truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Tooltip arrow positioning */
.tooltip {
  pointer-events: none;
}

/* Mobile responsive behavior */
@media (max-width: 1023px) {
  .sidebar {
    transform: translateX(-100%);
    transition: transform 300ms cubic-bezier(0.4, 0, 0.2, 1);
  }

  .sidebar.mobile-open {
    transform: translateX(0);
  }

  /* Ensure sidebar stays on top on mobile */
  .sidebar {
    z-index: 40;
  }
}

/* Smooth nav item hover glow */
.nav-item {
  position: relative;
}

.nav-item::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  opacity: 0;
  transition: opacity 0.2s ease;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.05), rgba(59, 130, 246, 0.05));
}

.nav-item:hover::before {
  opacity: 1;
}
</style>
