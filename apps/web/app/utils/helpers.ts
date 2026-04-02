// Time formatting utilities
export const formatTime = (date: Date | string): string => {
  const now = new Date()
  const then = new Date(date)
  const seconds = Math.floor((now.getTime() - then.getTime()) / 1000)

  let interval = Math.floor(seconds / 31536000)
  if (interval >= 1) return `${interval} year${interval > 1 ? 's' : ''} ago`

  interval = Math.floor(seconds / 2592000)
  if (interval >= 1) return `${interval} month${interval > 1 ? 's' : ''} ago`

  interval = Math.floor(seconds / 86400)
  if (interval >= 1) return `${interval} day${interval > 1 ? 's' : ''} ago`

  interval = Math.floor(seconds / 3600)
  if (interval >= 1) return `${interval} hour${interval > 1 ? 's' : ''} ago`

  interval = Math.floor(seconds / 60)
  if (interval >= 1) return `${interval} min${interval > 1 ? 's' : ''} ago`

  return `${Math.floor(seconds)} second${seconds > 1 ? 's' : ''} ago`
}

// Number formatting utilities
export const formatNumber = (num: number): string => {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
  return num.toString()
}

// Percentage formatting
export const formatPercent = (value: number, decimals = 1): string => {
  return `${value.toFixed(decimals)}%`
}

// URL slug generation
export const slugify = (text: string): string => {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

// Truncate text
export const truncate = (text: string, length: number): string => {
  if (text.length <= length) return text
  return `${text.slice(0, length)}...`
}

// Deep clone object
export const deepClone = <T>(obj: T): T => {
  return JSON.parse(JSON.stringify(obj))
}

// Convert raw API/runtime errors into user-facing copy
export const getUserFriendlyError = (
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string => {
  if (!error) return fallback

  const rawMessage = typeof error === 'string'
    ? error
    : error instanceof Error
      ? error.message
      : fallback

  const message = rawMessage.trim()
  if (!message) return fallback

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return 'Connection lost while loading data. Check the gateway and try again.'
  }

  if (/401|unauthorized|forbidden/i.test(message)) {
    return 'You do not have access to this action right now.'
  }

  if (/404|not found/i.test(message)) {
    return 'The requested resource is no longer available.'
  }

  if (/timeout|timed out/i.test(message)) {
    return 'The request took too long. Please try again.'
  }

  return message
}

export const formatRelativeTime = (value?: string | number | Date | null): string => {
  if (!value) return 'Never'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Unknown'

  const diffMs = Date.now() - date.getTime()
  const seconds = Math.max(0, Math.floor(diffMs / 1000))

  if (seconds < 10) return 'just now'
  if (seconds < 60) return `${seconds}s ago`

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`

  return date.toLocaleDateString()
}
