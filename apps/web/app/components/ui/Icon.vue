<template>
  <!-- Icon with glass container -->
  <div
    v-if="container"
    :class="[
      'inline-flex items-center justify-center',
      'backdrop-blur-sm',
      containerClasses[container],
      containerClass
    ]"
  >
    <svg
      :width="size"
      :height="size"
      :viewBox="viewBox"
      fill="none"
      stroke="currentColor"
      :stroke-width="strokeWidth"
      stroke-linecap="round"
      stroke-linejoin="round"
      :class="['icon', className]"
      :style="{ color }"
    >
      <path v-for="(path, idx) in paths" :key="`path-${idx}`" :d="path" />
    </svg>
  </div>

  <!-- Plain icon -->
  <svg
    v-else
    :width="size"
    :height="size"
    :viewBox="viewBox"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :class="['icon', className]"
    :style="{ color }"
  >
    <path v-for="(path, idx) in paths" :key="`path-${idx}`" :d="path" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  icon: string
  size?: number | string
  color?: string
  className?: string
  strokeWidth?: number
  // Glass container options
  container?: 'circle' | 'square' | 'rounded' | 'glass'
  containerClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  size: 20,
  color: 'currentColor',
  className: '',
  strokeWidth: 2,
  container: undefined,
  containerClass: '',
})

const containerClasses = {
  circle: 'w-10 h-10 rounded-full bg-white/5 border border-white/10',
  square: 'w-10 h-10 rounded-lg bg-white/5 border border-white/10',
  rounded: 'w-10 h-10 rounded-xl bg-white/5 border border-white/10',
  glass: 'w-10 h-10 rounded-xl bg-surface-glass/70 backdrop-blur-md border border-white/10 shadow-glass',
}

// Icon definitions using SVG paths
const iconDefinitions: Record<string, { viewBox: string; paths: string[] }> = {
  home: {
    viewBox: '0 0 24 24',
    paths: ['M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22v-10h6v10'],
  },
  cube: {
    viewBox: '0 0 24 24',
    paths: ['M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z', 'M3.27 6.96L12 12.01l8.73-5.05', 'M12 22.08V12'],
  },
  sparkles: {
    viewBox: '0 0 24 24',
    paths: ['M12 3l2.4 7.2H22l-6 4.6 2.3 7.2-6.3-4.6-6.3 4.6 2.3-7.2-6-4.6h7.6L12 3z'],
  },
  chatBubble: {
    viewBox: '0 0 24 24',
    paths: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  },
  folder: {
    viewBox: '0 0 24 24',
    paths: ['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'],
  },
  folderOpen: {
    viewBox: '0 0 24 24',
    paths: ['M5 19l2.29-7.94A2 2 0 0 1 9.12 10H22a2 2 0 0 1 1.84 2.76L20.82 19a2 2 0 0 1-1.91 1.41H7a2 2 0 0 1-2-2z', 'M5 19L3 7a2 2 0 0 1 2-2h5l2 3h6a2 2 0 0 1 2 2v1'],
  },
  file: {
    viewBox: '0 0 24 24',
    paths: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M16 13H8', 'M16 17H8', 'M10 9H8'],
  },
  fileCode: {
    viewBox: '0 0 24 24',
    paths: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M10 12l-3 3 3 3', 'M14 12l3 3-3 3'],
  },
  chart: {
    viewBox: '0 0 24 24',
    paths: ['M3 3v18a2 2 0 0 0 2 2h16', 'M18 17V9', 'M13 17v-4', 'M8 17v-2'],
  },
  cog: {
    viewBox: '0 0 24 24',
    paths: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z'],
  },
  chevronLeft: {
    viewBox: '0 0 24 24',
    paths: ['M15 18l-6-6 6-6'],
  },
  chevronRight: {
    viewBox: '0 0 24 24',
    paths: ['M9 18l6-6-6-6'],
  },
  chevronDown: {
    viewBox: '0 0 24 24',
    paths: ['M6 9l6 6 6-6'],
  },
  chevronUp: {
    viewBox: '0 0 24 24',
    paths: ['M18 15l-6-6-6 6'],
  },
  close: {
    viewBox: '0 0 24 24',
    paths: ['M18 6L6 18M6 6l12 12'],
  },
  check: {
    viewBox: '0 0 24 24',
    paths: ['M20 6L9 17l-5-5'],
  },
  checkCircle: {
    viewBox: '0 0 24 24',
    paths: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'M22 4L12 14.01l-3-3'],
  },
  warning: {
    viewBox: '0 0 24 24',
    paths: ['M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3.05h16.94a2 2 0 0 0 1.71-3.05L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v6', 'M12 21h.01'],
  },
  exclamation: {
    viewBox: '0 0 24 24',
    paths: ['M12 8v5', 'M12 17h.01', 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3.05h16.94a2 2 0 0 0 1.71-3.05L13.71 3.86a2 2 0 0 0-3.42 0z'],
  },
  bell: {
    viewBox: '0 0 24 24',
    paths: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
  },
  user: {
    viewBox: '0 0 24 24',
    paths: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  },
  users: {
    viewBox: '0 0 24 24',
    paths: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M23 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  },
  search: {
    viewBox: '0 0 24 24',
    paths: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
  },
  plus: {
    viewBox: '0 0 24 24',
    paths: ['M12 5v14', 'M5 12h14'],
  },
  delete: {
    viewBox: '0 0 24 24',
    paths: ['M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M10 11v6', 'M14 11v6'],
  },
  edit: {
    viewBox: '0 0 24 24',
    paths: ['M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7', 'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z'],
  },
  clock: {
    viewBox: '0 0 24 24',
    paths: ['M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z', 'M12 6v6l4 2'],
  },
  server: {
    viewBox: '0 0 24 24',
    paths: ['M5 12h14', 'M5 12a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2', 'M5 12a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2', 'M9 6h.01', 'M9 16h.01'],
  },
  refresh: {
    viewBox: '0 0 24 24',
    paths: ['M23 4v6h-6', 'M1 20v-6h6', 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15'],
  },
  rotateCcw: {
    viewBox: '0 0 24 24',
    paths: ['M1 4v6h6', 'M3.51 15a9 9 0 1 0 .49-8.36L1 10'],
  },
  error: {
    viewBox: '0 0 24 24',
    paths: ['M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z'],
  },
  success: {
    viewBox: '0 0 24 24',
    paths: ['M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z'],
  },
  arrowUp: {
    viewBox: '0 0 24 24',
    paths: ['M12 19V5', 'M5 12l7-7 7 7'],
  },
  arrowDown: {
    viewBox: '0 0 24 24',
    paths: ['M12 5v14', 'M19 12l-7 7-7-7'],
  },
  upload: {
    viewBox: '0 0 24 24',
    paths: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M17 8l-5-5-5 5', 'M12 3v12'],
  },
  download: {
    viewBox: '0 0 24 24',
    paths: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
  },
  menu: {
    viewBox: '0 0 24 24',
    paths: ['M3 12h18', 'M3 6h18', 'M3 18h18'],
  },
  moreVertical: {
    viewBox: '0 0 24 24',
    paths: ['M12 12h.01', 'M12 16h.01', 'M12 8h.01', 'M12 3a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0-5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0-5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'],
  },
  moreHorizontal: {
    viewBox: '0 0 24 24',
    paths: ['M12 12h.01', 'M16 12h.01', 'M8 12h.01', 'M21 12a1 1 0 1 0-2 0 1 1 0 0 0 2 0zM3 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0zm14 0a1 1 0 1 0 2 0 1 1 0 0 0-2 0zM8 12a1 1 0 1 0 2 0 1 1 0 0 0-2 0z'],
  },
  trash: {
    viewBox: '0 0 24 24',
    paths: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
  },
  copy: {
    viewBox: '0 0 24 24',
    paths: ['M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2', 'M15 2H9a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z'],
  },
  lock: {
    viewBox: '0 0 24 24',
    paths: ['M19 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2zm-7-7a4 4 0 0 1 4 4v3H8V8a4 4 0 0 1 4-4z'],
  },
  unlock: {
    viewBox: '0 0 24 24',
    paths: ['M19 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2zm0 0V8a4 4 0 0 0-4-4', 'M8 11V8a4 4 0 0 1 4-4'],
  },
  shield: {
    viewBox: '0 0 24 24',
    paths: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  },
  shieldCheck: {
    viewBox: '0 0 24 24',
    paths: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M9 12l2 2 4-4'],
  },
  mic: {
    viewBox: '0 0 24 24',
    paths: ['M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v3', 'M8 22h8'],
  },
  micOff: {
    viewBox: '0 0 24 24',
    paths: ['M1 1l22 22', 'M9 9v1a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.94-.6', 'M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23', 'M12 19v3', 'M8 22h8'],
  },
  play: {
    viewBox: '0 0 24 24',
    paths: ['M5 3l14 9-14 9V3z'],
  },
  pause: {
    viewBox: '0 0 24 24',
    paths: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
  },
  stop: {
    viewBox: '0 0 24 24',
    paths: ['M6 6h12v12H6z'],
  },
  record: {
    viewBox: '0 0 24 24',
    paths: ['M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z'],
  },
  activity: {
    viewBox: '0 0 24 24',
    paths: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  },
  tag: {
    viewBox: '0 0 24 24',
    paths: ['M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z', 'M7 7h.01'],
  },
  bookmark: {
    viewBox: '0 0 24 24',
    paths: ['M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z'],
  },
  database: {
    viewBox: '0 0 24 24',
    paths: ['M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
  },
  globe: {
    viewBox: '0 0 24 24',
    paths: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
  },
  link: {
    viewBox: '0 0 24 24',
    paths: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  },
  externalLink: {
    viewBox: '0 0 24 24',
    paths: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
  },
  terminal: {
    viewBox: '0 0 24 24',
    paths: ['M4 17l6-6-6-6', 'M12 19h8'],
  },
  code: {
    viewBox: '0 0 24 24',
    paths: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
  },
  cpu: {
    viewBox: '0 0 24 24',
    paths: ['M4 4v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z', 'M9 9h6v6H9z', 'M9 1v3', 'M15 1v3', 'M9 20v3', 'M15 20v3', 'M20 9h3', 'M20 14h3', 'M1 9h3', 'M1 14h3'],
  },
  layers: {
    viewBox: '0 0 24 24',
    paths: ['M12 2L2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
  },
  grid: {
    viewBox: '0 0 24 24',
    paths: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
  },
  sliders: {
    viewBox: '0 0 24 24',
    paths: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6'],
  },
  list: {
    viewBox: '0 0 24 24',
    paths: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  },
  filter: {
    viewBox: '0 0 24 24',
    paths: ['M22 3H2l8 9.46V19l4 2v-8.54L22 3z'],
  },
  sortAsc: {
    viewBox: '0 0 24 24',
    paths: ['M12 5v14', 'M19 12l-7-7-7 7'],
  },
  sortDesc: {
    viewBox: '0 0 24 24',
    paths: ['M12 5v14', 'M5 12l7 7 7-7'],
  },
  eye: {
    viewBox: '0 0 24 24',
    paths: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  },
  eyeOff: {
    viewBox: '0 0 24 24',
    paths: ['M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24', 'M1 1l22 22'],
  },
  wrench: {
    viewBox: '0 0 24 24',
    paths: ['M14.7 6.3a4 4 0 0 0 5 5l-8.9 8.9a2.121 2.121 0 0 1-3-3l8.9-8.9a4 4 0 0 0-5-5l2.3-2.3a4 4 0 0 1 5.7 5.7z'],
  },
  key: {
    viewBox: '0 0 24 24',
    paths: ['M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4'],
  },
  zap: {
    viewBox: '0 0 24 24',
    paths: ['M13 2L3 14h9l-1 8 10-12h-9l1-8z'],
  },
  star: {
    viewBox: '0 0 24 24',
    paths: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
  },
  starSolid: {
    viewBox: '0 0 24 24',
    paths: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
  },
  heart: {
    viewBox: '0 0 24 24',
    paths: ['M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z'],
  },
  inbox: {
    viewBox: '0 0 24 24',
    paths: ['M22 12h-6l-2 3h-8l-2-3H2', 'M22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6', 'M16 2H8l-4 6h16l-4-6z'],
  },
  send: {
    viewBox: '0 0 24 24',
    paths: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
  },
  calendar: {
    viewBox: '0 0 24 24',
    paths: ['M8 2v4', 'M16 2v4', 'M2 8h20', 'M4 4h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  },
  searchX: {
    viewBox: '0 0 24 24',
    paths: ['M13.5 8.5l-5 5', 'M8.5 8.5l5 5', 'M11 19a8 8 0 1 1 5.66-2.34', 'M21 21l-4.35-4.35'],
  },
  history: {
    viewBox: '0 0 24 24',
    paths: ['M3 3v5h5', 'M3.05 13A9 9 0 1 0 6 5.3L3 8', 'M12 7v5l4 2'],
  },
  info: {
    viewBox: '0 0 24 24',
    paths: ['M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z', 'M12 16v-4', 'M12 8h.01'],
  },
  help: {
    viewBox: '0 0 24 24',
    paths: ['M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3', 'M12 17h.01'],
  },
  alertTriangle: {
    viewBox: '0 0 24 24',
    paths: ['M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3.05h16.94a2 2 0 0 0 1.71-3.05L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01'],
  },
  maximize: {
    viewBox: '0 0 24 24',
    paths: ['M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3'],
  },
  minimize: {
    viewBox: '0 0 24 24',
    paths: ['M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3'],
  },
  maximize2: {
    viewBox: '0 0 24 24',
    paths: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
  },
  minimize2: {
    viewBox: '0 0 24 24',
    paths: ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l7-7', 'M10 14l-7 7'],
  },
  move: {
    viewBox: '0 0 24 24',
    paths: ['M5 9l-3 3 3 3', 'M9 5l3-3 3 3', 'M19 9l3 3-3 3', 'M9 19l3 3 3-3', 'M2 12h20', 'M12 2v20'],
  },
  qrCode: {
    viewBox: '0 0 24 24',
    paths: ['M3 3h6v6H3z', 'M15 3h6v6h-6z', 'M15 15h6v6h-6z', 'M3 15h6v6H3z', 'M8 8h.01', 'M8 20h.01', 'M20 8h.01', 'M20 20h.01', 'M12 3v18', 'M3 12h18'],
  },
  wifi: {
    viewBox: '0 0 24 24',
    paths: ['M5 12.55a11 11 0 0 1 14.08 0', 'M1.42 9a16 16 0 0 1 21.16 0', 'M8.53 16.11a6 6 0 0 1 6.95 0', 'M12 20h.01'],
  },
  wifiOff: {
    viewBox: '0 0 24 24',
    paths: ['M1 1l22 22', 'M16.72 11.06A10.94 10.94 0 0 1 19 12.55', 'M5 12.55a10.94 10.94 0 0 1 5.17-2.39', 'M10.71 5.05A16 16 0 0 1 22.58 9', 'M1.42 9a15.91 15.91 0 0 1 4.7-2.88', 'M8.53 16.11a6 6 0 0 1 6.95 0', 'M12 20h.01'],
  },
  bluetooth: {
    viewBox: '0 0 24 24',
    paths: ['M6.5 6.5l11 11L12 23V1l5.5 5.5-11 11'],
  },
  cast: {
    viewBox: '0 0 24 24',
    paths: ['M2 16.1A5 5 0 0 1 5.9 20M2 12.05A9 9 0 0 1 9.95 20M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6', 'M2 20h.01'],
  },
  // Navigation icons
  hash: {
    viewBox: '0 0 24 24',
    paths: ['M4 9h16', 'M4 15h16', 'M10 3L8 21', 'M16 3l-2 18'],
  },
  alignLeft: {
    viewBox: '0 0 24 24',
    paths: ['M17 10H3', 'M21 6H3', 'M21 14H3', 'M17 18H3'],
  },
  alignCenter: {
    viewBox: '0 0 24 24',
    paths: ['M21 10H3', 'M21 6H3', 'M21 14H3', 'M21 18H3'],
  },
  alignRight: {
    viewBox: '0 0 24 24',
    paths: ['M21 10H7', 'M21 6H3', 'M21 14H3', 'M21 18H7'],
  },
  paperclip: {
    viewBox: '0 0 24 24',
    paths: ['M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48'],
  },
  save: {
    viewBox: '0 0 24 24',
    paths: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
  },
  scissors: {
    viewBox: '0 0 24 24',
    paths: ['M6 9l6 6 6-6', 'M8 17a4 4 0 1 0 8 0', 'M8 7a4 4 0 1 0 8 0', 'M2.41 13.41L6 17l-3.59 3.59', 'M17.59 13.41L21 17l-3.59 3.59'],
  },
}

const iconAliases: Record<string, string> = {
  'check-circle': 'checkCircle',
  'rotate-ccw': 'rotateCcw',
  'search-x': 'searchX',
  'star-solid': 'starSolid',
}

const normalizedIcon = computed(() => {
  const raw = props.icon
  if (!raw) return raw

  const alias = iconAliases[raw]
  if (alias) return alias

  const camel = raw.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
  return iconAliases[camel] || camel
})

const definition = computed(() => {
  return iconDefinitions[normalizedIcon.value] || iconDefinitions[props.icon] || { viewBox: '0 0 24 24', paths: [] }
})

const viewBox = computed(() => definition.value?.viewBox ?? '0 0 24 24')
const paths = computed(() => definition.value?.paths ?? [])
</script>

<style scoped>
.icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: -0.125em;
}
</style>
