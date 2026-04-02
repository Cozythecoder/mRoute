import { ref } from 'vue'

export const useAnimation = () => {
  // Simple CSS animation utilities
  const fadeIn = (el: Element, duration = 300) => {
    el.classList.add('animate-fade-in')
    return new Promise(resolve => setTimeout(resolve, duration))
  }

  const slideIn = (el: Element, direction: 'left' | 'right' | 'up' | 'down' = 'left', duration = 300) => {
    el.classList.add('animate-slide-in')
    return new Promise(resolve => setTimeout(resolve, duration))
  }

  const scaleIn = (el: Element, duration = 200) => {
    el.classList.add('animate-scale-in')
    return new Promise(resolve => setTimeout(resolve, duration))
  }

  return {
    fadeIn,
    slideIn,
    scaleIn,
  }
}
