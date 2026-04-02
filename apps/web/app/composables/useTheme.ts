import { useColorMode } from '@vueuse/core'
import { computed } from 'vue'

export const useTheme = () => {
  const mode = useColorMode({
    attribute: 'class',
    modes: {
      dark: 'dark',
    },
  })

  const isDark = computed(() => mode.value === 'dark')

  const toggleDarkMode = () => {
    mode.value = mode.value === 'dark' ? 'light' : 'dark'
  }

  const setDarkMode = (isDarkMode: boolean) => {
    mode.value = isDarkMode ? 'dark' : 'light'
  }

  return {
    isDark,
    toggleDarkMode,
    setDarkMode,
    mode,
  }
}
