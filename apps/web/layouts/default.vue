<template>
  <div class="flex h-screen overflow-hidden" style="background: var(--bg-base)">
    <!-- Sidebar -->
    <aside
      class="flex flex-col flex-shrink-0 transition-all duration-300 ease-in-out"
      :style="{
        width: sidebarOpen ? '240px' : '64px',
        background: 'var(--bg-sidebar)',
        borderRight: '1px solid var(--border-subtle)'
      }"
    >
      <!-- Logo + Toggle -->
      <div class="h-14 flex items-center px-3 gap-2 flex-shrink-0" style="border-bottom: 1px solid var(--border-subtle)">
        <UButton
          variant="ghost"
          color="neutral"
          size="sm"
          :icon="sidebarOpen ? 'i-heroicons-chevron-left' : 'i-heroicons-bars-3'"
          class="flex-shrink-0"
          @click="sidebarOpen = !sidebarOpen"
        />
        <transition name="fade">
          <div v-if="sidebarOpen" class="flex items-center gap-2 overflow-hidden">
            <div class="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 flex-shrink-0">
              <span class="text-xs font-bold text-white">m</span>
            </div>
            <span class="font-semibold text-sm truncate" style="color: var(--text-primary)">mRoute</span>
          </div>
        </transition>
      </div>

      <!-- New Chat Button -->
      <div class="px-2 pt-3 pb-2 flex-shrink-0">
        <UTooltip text="New Chat" :disabled="sidebarOpen" placement="right">
          <NuxtLink
            to="/chat"
            class="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors"
            style="background: rgba(245,158,11,0.12); color: #f59e0b; border: 1px solid rgba(245,158,11,0.2)"
          >
            <UIcon name="i-heroicons-plus" class="w-4 h-4 flex-shrink-0" />
            <span v-if="sidebarOpen">New Chat</span>
          </NuxtLink>
        </UTooltip>
      </div>

      <!-- Navigation -->
      <nav class="flex-1 overflow-y-auto px-2 py-2 space-y-5 thread-scroll">
        <!-- Core -->
        <div>
          <p v-if="sidebarOpen" class="px-2 mb-1 text-[10px] font-semibold uppercase tracking-widest" style="color: var(--text-muted)">Core</p>
          <div class="space-y-0.5">
            <NavItem v-for="item in coreNav" :key="item.to" :item="item" :collapsed="!sidebarOpen" :active-path="route.path" />
          </div>
        </div>

        <!-- AI Tools -->
        <div>
          <p v-if="sidebarOpen" class="px-2 mb-1 text-[10px] font-semibold uppercase tracking-widest" style="color: var(--text-muted)">AI Tools</p>
          <div class="space-y-0.5">
            <NavItem v-for="item in toolsNav" :key="item.to" :item="item" :collapsed="!sidebarOpen" :active-path="route.path" />
          </div>
        </div>

        <!-- Configuration -->
        <div>
          <p v-if="sidebarOpen" class="px-2 mb-1 text-[10px] font-semibold uppercase tracking-widest" style="color: var(--text-muted)">Configuration</p>
          <div class="space-y-0.5">
            <NavItem v-for="item in configNav" :key="item.to" :item="item" :collapsed="!sidebarOpen" :active-path="route.path" />
          </div>
        </div>

        <!-- Advanced -->
        <div>
          <p v-if="sidebarOpen" class="px-2 mb-1 text-[10px] font-semibold uppercase tracking-widest" style="color: var(--text-muted)">Advanced</p>
          <div class="space-y-0.5">
            <NavItem v-for="item in advancedNav" :key="item.to" :item="item" :collapsed="!sidebarOpen" :active-path="route.path" />
          </div>
        </div>
      </nav>

      <!-- Footer: Auth + Color Mode -->
      <div class="flex-shrink-0 px-2 py-3" style="border-top: 1px solid var(--border-subtle)">
        <div class="flex items-center" :class="sidebarOpen ? 'justify-between' : 'justify-center'">
          <AuthStatus />
          <UButton
            v-if="sidebarOpen"
            icon="i-heroicons-moon"
            variant="ghost"
            color="neutral"
            size="sm"
            @click="toggleColorMode"
          />
        </div>
        <div v-if="sidebarOpen" class="mt-2 px-1 text-[10px]" style="color: var(--text-muted)">
          v0.1.0
        </div>
      </div>
    </aside>

    <!-- Main Content -->
    <main class="flex-1 overflow-auto min-w-0" style="background: var(--bg-base)">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { AuthStatus } from '../app/components/auth';

const sidebarOpen = ref(true);
const route = useRoute()

const coreNav = [
  { to: '/', icon: 'i-heroicons-home', label: 'Dashboard' },
  { to: '/chat', icon: 'i-heroicons-chat-bubble-left-right', label: 'Chat' },
  { to: '/agents', icon: 'i-heroicons-users', label: 'Agents' },
];

const toolsNav = [
  { to: '/skills', icon: 'i-heroicons-wrench-screwdriver', label: 'Skills' },
  { to: '/voice', icon: 'i-heroicons-microphone', label: 'Voice' },
  { to: '/files', icon: 'i-heroicons-folder', label: 'Files' },
  { to: '/web', icon: 'i-heroicons-globe-alt', label: 'Web Search' },
];

const configNav = [
  { to: '/providers', icon: 'i-heroicons-server', label: 'Providers' },
  { to: '/bridge', icon: 'i-heroicons-signal', label: 'Bridge' },
  { to: '/permissions', icon: 'i-heroicons-shield-check', label: 'Permissions' },
  { to: '/settings', icon: 'i-heroicons-cog-6-tooth', label: 'Settings' },
];

const advancedNav = [
  { to: '/analytics', icon: 'i-heroicons-chart-bar', label: 'Analytics' },
  { to: '/memory', icon: 'i-heroicons-circle-stack', label: 'Memory' },
  { to: '/migrations', icon: 'i-heroicons-arrow-path', label: 'Migrations' },
];

function toggleColorMode() {
  const colorMode = useColorMode();
  colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark';
}
</script>

<script lang="ts">
// NavItem inline component
const NavItem = defineComponent({
  props: {
    item: { type: Object as () => { to: string; icon: string; label: string }, required: true },
    collapsed: { type: Boolean, default: false },
    activePath: { type: String, default: '' },
  },
  setup(props) {
    const isActive = computed(() => {
      if (props.item.to === '/') return props.activePath === '/';
      return props.activePath.startsWith(props.item.to);
    });
    return { isActive };
  },
  template: `
    <UTooltip :text="item.label" :disabled="!collapsed" placement="right">
      <NuxtLink
        :to="item.to"
        class="nav-item"
        :class="isActive ? 'active' : ''"
      >
        <UIcon :name="item.icon" class="w-5 h-5 flex-shrink-0" />
        <span v-if="!collapsed" class="truncate">{{ item.label }}</span>
      </NuxtLink>
    </UTooltip>
  `,
});
</script>
