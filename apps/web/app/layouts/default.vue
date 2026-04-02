<template>
  <div class="layout-root">
    <!-- Deep Background with Gradient Overlays -->
    <div class="layout-background">
      <!-- Base dark background -->
      <div class="bg-base" />
      <!-- Radial gradient for depth -->
      <div class="bg-radial-gradient" />
      <!-- Optional subtle noise texture overlay -->
      <div class="bg-noise" />
    </div>

    <!-- Mobile Overlay (shown when sidebar is open on mobile) -->
    <Transition name="fade">
      <div
        v-if="isMobile && isSidebarExpanded"
        class="mobile-overlay lg:hidden"
        @click="closeMobileSidebar"
      />
    </Transition>

    <!-- Sidebar Component -->
    <Sidebar
      ref="sidebarRef"
      :expanded="isSidebarExpanded"
      :mobile-open="isMobile && isSidebarExpanded"
      @update:expanded="onSidebarExpandedChange"
      @mobile-close="closeMobileSidebar"
    />

    <!-- TopBar Component -->
    <TopBar
      :sidebar-expanded="isSidebarExpanded"
      @toggle-sidebar="toggleSidebar"
    />

    <!-- Main Content Area -->
    <main
      :class="[
        'main-content',
        isSidebarExpanded ? 'sidebar-expanded' : 'sidebar-collapsed'
      ]"
    >
      <!-- Glass Container for Content -->
      <div class="content-wrapper">
        <!-- Page Transition Wrapper -->
        <Transition
          name="page-transition"
          mode="out-in"
        >
          <div
            :key="routeKey"
            class="page-container"
          >
            <slot />
          </div>
        </Transition>
      </div>
    </main>

    <!-- Toast/Notification Container -->
    <div class="toast-container">
      <slot name="toasts" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, provide, readonly, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import Sidebar from '~/components/layout/Sidebar.vue'
import TopBar from '~/components/layout/TopBar.vue'

const route = useRoute()

// Sidebar state
const isSidebarExpanded = ref(true)
const isMobile = ref(false)
const sidebarRef = ref<InstanceType<typeof Sidebar> | null>(null)

// Compute a route key for page transitions
const routeKey = computed(() => route.path)

// Provide sidebar state to all child components
provide('sidebarExpanded', readonly(isSidebarExpanded))
provide('toggleSidebar', toggleSidebar)
provide('isMobile', readonly(isMobile))

// Mobile detection
const checkMobile = (): void => {
  const wasMobile = isMobile.value
  isMobile.value = window.innerWidth < 1024 // lg breakpoint

  // Auto-collapse sidebar on mobile, expand on desktop
  if (isMobile.value !== wasMobile) {
    if (isMobile.value) {
      isSidebarExpanded.value = false
    } else {
      isSidebarExpanded.value = true
    }
  }
}

function toggleSidebar(): void {
  isSidebarExpanded.value = !isSidebarExpanded.value
}

function closeMobileSidebar(): void {
  if (isMobile.value) {
    isSidebarExpanded.value = false
  }
}

function onSidebarExpandedChange(expanded: boolean): void {
  isSidebarExpanded.value = expanded
}

// Lifecycle
onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
})
</script>

<style>
/* ========================================
   LAYOUT ROOT & BACKGROUND
   ======================================== */
.layout-root {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh; /* Dynamic viewport height for mobile */
  overflow-x: hidden;
}

/* Background Layers */
.layout-background {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

.bg-base {
  position: absolute;
  inset: 0;
  background: #0a0a0f;
}

.bg-radial-gradient {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at top, rgba(6, 182, 212, 0.05), transparent 50%);
  pointer-events: none;
}

.bg-noise {
  position: absolute;
  inset: 0;
  opacity: 0.03;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
  pointer-events: none;
}

/* ========================================
   MOBILE OVERLAY
   ======================================== */
.mobile-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  z-index: 35; /* Between sidebar (40) and content */
}

/* ========================================
   MAIN CONTENT AREA
   ======================================== */
.main-content {
  position: relative;
  z-index: 10;
  min-height: 100vh;
  padding-top: 3.5rem; /* TopBar height */
  transition: margin-left 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

/* Sidebar width states */
.main-content.sidebar-expanded {
  margin-left: 15rem; /* 60 * 0.25rem = 15rem */
}

.main-content.sidebar-collapsed {
  margin-left: 3.5rem; /* 14 * 0.25rem = 3.5rem */
}

/* Mobile: Always full width, sidebar overlays */
@media (max-width: 1023px) {
  .main-content,
  .main-content.sidebar-expanded,
  .main-content.sidebar-collapsed {
    margin-left: 0;
  }
}

/* Content Wrapper - Glass Container Option */
.content-wrapper {
  position: relative;
  min-height: calc(100vh - 3.5rem);
  padding: 1.5rem;
}

@media (min-width: 640px) {
  .content-wrapper {
    padding: 1.5rem;
  }
}

@media (min-width: 1024px) {
  .content-wrapper {
    padding: 2rem;
  }
}

@media (min-width: 1280px) {
  .content-wrapper {
    padding: 2rem 2.5rem;
  }
}

/* Optional glass container for content */
.glass-content-container {
  background: rgba(255, 255, 255, 0.02);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 1rem;
  padding: 1.5rem;
}

@media (min-width: 1024px) {
  .glass-content-container {
    padding: 2rem;
  }
}

/* Page Container */
.page-container {
  width: 100%;
  max-width: 100%;
}

/* ========================================
   PAGE TRANSITIONS
   ======================================== */
.page-transition-enter-active,
.page-transition-leave-active {
  transition: opacity 300ms ease-out, transform 300ms ease-out;
}

.page-transition-enter-from {
  opacity: 0;
  transform: translateY(12px);
}

.page-transition-enter-to {
  opacity: 1;
  transform: translateY(0);
}

.page-transition-leave-from {
  opacity: 1;
  transform: translateY(0);
}

.page-transition-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

/* Staggered content animation helper */
.stagger-fade-enter-active,
.stagger-fade-leave-active {
  transition: opacity 250ms ease-out, transform 250ms ease-out;
}

.stagger-fade-enter-from,
.stagger-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

/* Apply stagger delays to children */
.stagger-children > *:nth-child(1) { transition-delay: 0ms; }
.stagger-children > *:nth-child(2) { transition-delay: 50ms; }
.stagger-children > *:nth-child(3) { transition-delay: 100ms; }
.stagger-children > *:nth-child(4) { transition-delay: 150ms; }
.stagger-children > *:nth-child(5) { transition-delay: 200ms; }
.stagger-children > *:nth-child(6) { transition-delay: 250ms; }

/* ========================================
   GLOBAL SCROLLBAR STYLING
   ======================================== */
/* Webkit (Chrome, Safari, Edge) */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.08);
  border-radius: 3px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.15);
}

::-webkit-scrollbar-corner {
  background: transparent;
}

/* Firefox */
* {
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.08) transparent;
}

/* ========================================
   TRANSITION UTILITIES
   ======================================== */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 200ms ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: opacity 250ms ease, transform 250ms ease;
}

.slide-up-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.slide-up-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* ========================================
   TOAST CONTAINER
   ======================================== */
.toast-container {
  position: fixed;
  top: 4.5rem;
  right: 1.5rem;
  z-index: 100;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  pointer-events: none;
}

.toast-container > * {
  pointer-events: auto;
}

@media (min-width: 640px) {
  .toast-container {
    right: 2rem;
  }
}

/* ========================================
   TOUCH & MOBILE OPTIMIZATIONS
   ======================================== */
@media (pointer: coarse) {
  /* Larger touch targets on mobile */
  .touch-target {
    min-height: 44px;
    min-width: 44px;
  }

  /* Hide custom scrollbars on touch devices for cleaner look */
  ::-webkit-scrollbar {
    width: 0px;
    height: 0px;
  }
}

/* Safe area insets for notched devices */
@supports (padding-top: env(safe-area-inset-top)) {
  .main-content {
    padding-top: calc(3.5rem + env(safe-area-inset-top));
  }

  .toast-container {
    top: calc(4.5rem + env(safe-area-inset-top));
    right: max(1.5rem, env(safe-area-inset-right));
  }
}

/* ========================================
   REDUCED MOTION
   ======================================== */
@media (prefers-reduced-motion: reduce) {
  .main-content,
  .page-transition-enter-active,
  .page-transition-leave-active,
  .fade-enter-active,
  .fade-leave-active,
  .slide-up-enter-active,
  .slide-up-leave-active,
  .stagger-fade-enter-active,
  .stagger-fade-leave-active {
    transition: none !important;
    animation: none !important;
  }

  .page-transition-enter-from,
  .page-transition-leave-to,
  .slide-up-enter-from,
  .slide-up-leave-to,
  .stagger-fade-enter-from,
  .stagger-fade-leave-to {
    opacity: 1;
    transform: none;
  }
}

/* ========================================
   SELECTION STYLING
   ======================================== */
::selection {
  background: rgba(6, 182, 212, 0.3);
  color: #ffffff;
}

::-moz-selection {
  background: rgba(6, 182, 212, 0.3);
  color: #ffffff;
}

/* ========================================
   FOCUS STYLES
   ======================================== */
:focus-visible {
  outline: 2px solid rgba(6, 182, 212, 0.5);
  outline-offset: 2px;
}

/* Remove focus outline for mouse users */
:focus:not(:focus-visible) {
  outline: none;
}
</style>
