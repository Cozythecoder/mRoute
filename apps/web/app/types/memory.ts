import type { Memory, MemorySource, MemoryStatus, MemoryType } from '@mroute/core'

export interface AppMemory extends Omit<Memory, 'createdAt' | 'updatedAt'> {
  type: MemoryType
  source: MemorySource
  status: MemoryStatus
  createdAt: Date | string
  updatedAt: Date | string
  importance?: number
  originalImportance?: number
  recallCount?: number
  lastAccessedAt?: Date | string
  isConsolidated?: boolean
  summary?: string
  embedding?: number[]
  metadata?: Record<string, unknown>
}
