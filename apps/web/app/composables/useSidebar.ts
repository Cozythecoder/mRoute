import { ref } from 'vue'

export const useSidebar = () => {
  const isExpanded = ref(true)

  const toggle = () => {
    isExpanded.value = !isExpanded.value
  }

  const expand = () => {
    isExpanded.value = true
  }

  const collapse = () => {
    isExpanded.value = false
  }

  return {
    isExpanded,
    toggle,
    expand,
    collapse,
  }
}
