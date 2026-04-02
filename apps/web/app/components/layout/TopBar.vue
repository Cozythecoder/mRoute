<template>
  <header
    :class="[
      'fixed top-0 right-0 z-30',
      'flex items-center justify-between px-6',
      'transition-all duration-200'
    ]"
    :style="{ left: sidebarWidth, height: '3.5rem' }"
  >
    <!-- Glassmorphism Background Layer -->
    <div class="absolute inset-0 glass-header" />

    <!-- Left: Breadcrumbs & Title -->
    <div class="flex items-center gap-3 min-w-0 relative z-10">
      <!-- Mobile Menu Button -->
      <button
        class="lg:hidden p-2 -ml-2 rounded-lg glass-button text-[#71717a] hover:text-white transition-all duration-200"
        @click="emit('toggleSidebar')"
      >
        <Bars3Icon class="w-5 h-5" />
      </button>

      <!-- Breadcrumbs -->
      <nav v-if="breadcrumbs.length > 1" class="hidden sm:flex items-center gap-1.5 text-sm">
        <template v-for="(crumb, index) in breadcrumbs" :key="crumb.href">
          <NuxtLink
            v-if="index < breadcrumbs.length - 1"
            :to="crumb.href"
            class="text-[#71717a] hover:text-white transition-colors duration-200"
          >
            {{ crumb.label }}
          </NuxtLink>
          <ChevronRightIcon
            v-if="index < breadcrumbs.length - 1"
            class="w-3.5 h-3.5 text-[#3f3f46]"
          />
          <span
            v-else
            class="font-medium text-white"
          >
            {{ crumb.label }}
          </span>
        </template>
      </nav>

      <!-- Page Title Only -->
      <h1 v-else class="text-base font-medium text-white tracking-tight">
        {{ pageTitle }}
      </h1>
    </div>

    <!-- Right: Actions -->
    <div class="flex items-center gap-2 sm:gap-3 relative z-10">
      <!-- Search -->
      <div class="hidden md:flex items-center">
        <div class="relative group">
          <MagnifyingGlassIcon
            class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#71717a] group-focus-within:text-[#22d3ee] transition-colors duration-200"
          />
          <input
            type="text"
            placeholder="Search..."
            class="w-64 pl-9 pr-16 py-2 text-sm rounded-lg glass-input text-white placeholder-[#52525b] transition-all duration-200 focus:outline-none focus:border-[#22d3ee]/50 focus:shadow-[0_0_20px_rgba(34,211,238,0.15)]"
          />
          <kbd class="absolute right-2 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-0.5 px-2 py-1 text-[10px] font-medium text-[#71717a] bg-white/[0.1] rounded border border-white/[0.08] transition-colors duration-200 group-focus-within:text-white group-focus-within:border-white/20">
            <span>⌘</span><span>K</span>
          </kbd>
        </div>
      </div>

      <!-- Mobile Search Button -->
      <button
        class="md:hidden p-2 rounded-lg glass-button text-[#71717a] hover:text-white transition-all duration-200"
      >
        <MagnifyingGlassIcon class="w-5 h-5" />
      </button>

      <div class="w-px h-5 bg-white/[0.08] mx-1 hidden sm:block" />

      <!-- Notifications -->
      <button
        class="relative p-2 rounded-lg glass-button text-[#71717a] hover:text-white transition-all duration-200"
        title="Notifications"
      >
        <BellIcon class="w-5 h-5" />
        <!-- Notification Badge -->
        <span class="absolute top-1.5 right-1.5 w-2 h-2 bg-[#22d3ee] rounded-full shadow-[0_0_8px_rgba(34,211,238,0.6)]">
          <span class="absolute inset-0 bg-[#22d3ee] rounded-full animate-ping opacity-75" />
        </span>
      </button>

      <!-- User Menu -->
      <div class="relative" ref="userMenuRef">
        <button
          class="flex items-center gap-2 pl-2 pr-2 py-1.5 rounded-lg glass-button transition-all duration-200 hover:text-white"
          :class="{ 'text-white': isUserMenuOpen, 'text-[#71717a]': !isUserMenuOpen }"
          @click="isUserMenuOpen = !isUserMenuOpen"
        >
          <!-- Avatar with Gradient Border -->
          <div class="avatar-gradient-border">
            <div class="w-7 h-7 rounded-md bg-gradient-to-br from-[#0891b2] to-[#2563eb] flex items-center justify-center text-white text-xs font-medium">
              {{ userInitials }}
            </div>
          </div>
          <!-- Name (hidden on small screens) -->
          <span class="hidden sm:block text-sm font-medium">{{ userName }}</span>
          <!-- Dropdown Arrow -->
          <ChevronDownIcon
            :class="[
              'w-4 h-4 transition-transform duration-200',
              isUserMenuOpen && 'rotate-180'
            ]"
          />
        </button>

        <!-- Dropdown Menu -->
        <Transition
          enter-active-class="transition ease-out duration-200"
          enter-from-class="opacity-0 scale-95 -translate-y-1"
          enter-to-class="opacity-100 scale-100 translate-y-0"
          leave-active-class="transition ease-in duration-150"
          leave-from-class="opacity-100 scale-100 translate-y-0"
          leave-to-class="opacity-0 scale-95 -translate-y-1"
        >
          <div
            v-if="isUserMenuOpen"
            class="absolute right-0 top-full mt-2 w-56 glass-dropdown rounded-xl py-1 z-50 overflow-hidden"
          >
            <div class="px-4 py-3 border-b border-white/[0.08]">
              <p class="text-sm font-medium text-white">{{ userName }}</p>
              <p class="text-xs text-[#71717a]">{{ userEmail }}</p>
            </div>
            <div class="py-1">
              <button class="menu-item">
                <UserIcon class="w-4 h-4 text-[#71717a]" />
                <span>Profile</span>
              </button>
              <button class="menu-item">
                <CogIcon class="w-4 h-4 text-[#71717a]" />
                <span>Preferences</span>
              </button>
            </div>
            <div class="border-t border-white/[0.08] py-1">
              <button class="menu-item-danger">
                <ArrowRightOnRectangleIcon class="w-4 h-4" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  Bars3Icon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
  BellIcon,
  ChevronDownIcon,
  UserIcon,
  CogIcon,
  ArrowRightOnRectangleIcon
} from '@heroicons/vue/24/outline'

const route = useRoute()

// Props
const props = defineProps<{
  sidebarExpanded: boolean
}>()

const emit = defineEmits<{
  toggleSidebar: []
}>()

// Computed sidebar width
const sidebarWidth = computed(() => props.sidebarExpanded ? '15rem' : '3.5rem')

// User menu state
const isUserMenuOpen = ref(false)
const userMenuRef = ref<HTMLElement | null>(null)

// User data (would come from auth context)
const userName = ref('Alex Chen')
const userEmail = ref('alex@company.com')
const userInitials = computed(() => {
  return userName.value
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
})

// Page metadata
const pageMetadata: Record<string, { title: string; parent?: string }> = {
  '/': { title: 'Dashboard' },
  '/providers': { title: 'Providers' },
  '/models': { title: 'Models' },
  '/chat': { title: 'Chat' },
  '/agents': { title: 'Agents' },
  '/swarm': { title: 'Swarm' },
  '/scenarios': { title: 'Scenarios' },
  '/analytics': { title: 'Analytics' },
  '/settings': { title: 'Settings' },
}

const pageTitle = computed(() => {
  return pageMetadata[route.path]?.title || 'Dashboard'
})

interface Breadcrumb {
  label: string
  href: string
}

const breadcrumbs = computed<Breadcrumb[]>(() => {
  const crumbs: Breadcrumb[] = []
  const meta = pageMetadata[route.path]

  if (!meta) {
    return [{ label: 'Dashboard', href: '/' }]
  }

  if (meta.parent) {
    const parentMeta = pageMetadata[meta.parent]
    if (parentMeta) {
      crumbs.push({ label: parentMeta.title, href: meta.parent })
    }
  }

  crumbs.push({ label: meta.title, href: route.path })
  return crumbs
})

// Close user menu when clicking outside
const handleClickOutside = (event: MouseEvent): void => {
  if (userMenuRef.value && !userMenuRef.value.contains(event.target as Node)) {
    isUserMenuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>

<style scoped>
/* Glassmorphism Header Background */
.glass-header {
  background: rgba(10, 10, 15, 0.7);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

/* Glass Button Styling */
.glass-button {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: all 0.2s ease;
}

.glass-button:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.15);
}

/* Glass Input Styling */
.glass-input {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.glass-input:focus {
  background: rgba(255, 255, 255, 0.05);
}

/* Glass Dropdown */
.glass-dropdown {
  background: rgba(15, 15, 20, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
}

/* Avatar Gradient Border */
.avatar-gradient-border {
  padding: 2px;
  border-radius: 6px;
  background: linear-gradient(135deg, #22d3ee, #3b82f6);
}

.avatar-gradient-border > div {
  border-radius: 4px;
}

/* Menu Items */
.menu-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  color: #a1a1aa;
  transition: all 0.2s ease;
}

.menu-item:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.05);
  box-shadow: inset 0 0 20px rgba(34, 211, 238, 0.05);
}

.menu-item:hover svg {
  color: #22d3ee;
}

/* Danger Menu Item (Sign Out) */
.menu-item-danger {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  color: #f87171;
  transition: all 0.2s ease;
}

.menu-item-danger:hover {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

/* Header transition */
header {
  transition: left 200ms ease-out;
}
</style>
