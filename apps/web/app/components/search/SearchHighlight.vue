<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  text: string
  matches?: number[]
  startIndex?: number
  length?: number
  highlightAll?: boolean
  query?: string
  terms?: string[]
}

const props = defineProps<Props>()

const segments = computed(() => {
  // Handle multiple search terms
  if (props.terms && props.terms.length > 0) {
    const parts: { text: string; highlighted: boolean }[] = []
    let remainingText = props.text
    let currentIndex = 0

    // Find all term matches and their positions
    const matches: { start: number; end: number }[] = []

    for (const term of props.terms) {
      const lowerTerm = term.toLowerCase()
      const lowerText = remainingText.toLowerCase()
      let index = lowerText.indexOf(lowerTerm)

      while (index !== -1) {
        // Check if this range overlaps with existing matches
        const overlapping = matches.some(
          m => (index >= m.start && index < m.end) || (index + term.length > m.start && index + term.length <= m.end)
        )

        if (!overlapping) {
          matches.push({ start: index, end: index + term.length })
        }

        index = lowerText.indexOf(lowerTerm, index + 1)
      }
    }

    // Sort matches by start position
    matches.sort((a, b) => a.start - b.start)

    // Merge overlapping matches
    const merged: { start: number; end: number }[] = []
    for (const match of matches) {
      const last = merged[merged.length - 1]
      if (last && match.start <= last.end) {
        last.end = Math.max(last.end, match.end)
      } else {
        merged.push(match)
      }
    }

    // Build segments
    let lastEnd = 0
    for (const match of merged) {
      if (match.start > lastEnd) {
        parts.push({
          text: remainingText.slice(lastEnd, match.start),
          highlighted: false,
        })
      }
      parts.push({
        text: remainingText.slice(match.start, match.end),
        highlighted: true,
      })
      lastEnd = match.end
    }

    // Add remaining text
    if (lastEnd < remainingText.length) {
      parts.push({
        text: remainingText.slice(lastEnd),
        highlighted: false,
      })
    }

    return parts.length > 0 ? parts : [{ text: props.text, highlighted: false }]
  }

  // Highlight all occurrences of query
  if (props.highlightAll && props.query) {
    const escapedQuery = escapeRegex(props.query)
    const regex = new RegExp(`(${escapedQuery})`, 'gi')
    const parts = props.text.split(regex)

    return parts.map((part, index) => ({
      text: part,
      highlighted: index % 2 === 1, // Odd indices are matches
    }))
  }

  // Highlight by match positions (array of indices)
  if (props.matches && props.matches.length > 0) {
    const segments: { text: string; highlighted: boolean }[] = []
    let lastIndex = 0

    // Sort matches to ensure proper order
    const sortedMatches = [...props.matches].sort((a, b) => a - b)

    for (const matchIndex of sortedMatches) {
      // Add text before match
      if (matchIndex > lastIndex) {
        segments.push({
          text: props.text.slice(lastIndex, matchIndex),
          highlighted: false,
        })
      }

      // Add matched character
      const char = props.text[matchIndex]
      if (char !== undefined) {
        segments.push({
          text: char,
          highlighted: true,
        })
      }
      lastIndex = matchIndex + 1
    }

    // Add remaining text
    if (lastIndex < props.text.length) {
      segments.push({
        text: props.text.slice(lastIndex),
        highlighted: false,
      })
    }

    return segments
  }

  // Highlight specific range
  if (props.startIndex !== undefined && props.length !== undefined) {
    return [
      { text: props.text.slice(0, props.startIndex), highlighted: false },
      { text: props.text.slice(props.startIndex, props.startIndex + props.length), highlighted: true },
      { text: props.text.slice(props.startIndex + props.length), highlighted: false },
    ].filter(s => s.text.length > 0)
  }

  // No highlighting
  return [{ text: props.text, highlighted: false }]
})

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
</script>

<template>
  <span class="search-highlight">
    <template v-for="(segment, index) in segments" :key="index">
      <mark
        v-if="segment.highlighted"
        class="bg-accent-primary/30 text-accent-primary rounded px-0.5 font-medium"
      >
        {{ segment.text }}
      </mark>
      <template v-else>{{ segment.text }}</template>
    </template>
  </span>
</template>

<style scoped>
.search-highlight {
  display: inline;
}

mark {
  background-color: rgba(6, 182, 212, 0.3);
  color: #06b6d4;
}
</style>
