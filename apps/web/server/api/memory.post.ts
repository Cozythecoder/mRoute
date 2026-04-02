/**
 * POST /api/memory - Create a memory in the live SQLite-backed memory service
 */

import { createMemoryService, type EnhancedMemory } from '../utils/memory/index'
import type { MemoryType } from '@mroute/core'

interface CreateMemoryRequest {
  content: string
  type: MemoryType
  source?: 'session' | 'durable' | 'team'
  projectPath?: string
  sessionId?: string
  tags?: string[]
  importance?: number
  metadata?: Record<string, unknown>
}

interface CreateMemoryResponse {
  memory: EnhancedMemory
}

export default defineEventHandler(async (event): Promise<CreateMemoryResponse> => {
  const body = await readBody<CreateMemoryRequest>(event)

  if (!body.content || !body.type) {
    throw createError({
      statusCode: 400,
      statusMessage: 'content and type are required',
    })
  }

  const projectPath = body.projectPath || process.cwd()
  const memoryService = await createMemoryService(projectPath, process.env)

  try {
    const { randomUUID } = await import('node:crypto')

    const memory: EnhancedMemory = {
      id: randomUUID(),
      content: body.content,
      type: body.type,
      source: body.source || 'durable',
      status: 'active',
      projectPath,
      sessionId: body.sessionId,
      tags: body.tags || [body.type, 'manual'],
      createdAt: new Date(),
      updatedAt: new Date(),
      importance: body.importance ?? 0.5,
      originalImportance: body.importance ?? 0.5,
      recallCount: 0,
      lastAccessedAt: new Date(),
      isConsolidated: false,
      metadata: {
        ...body.metadata,
        manuallyCreated: true,
        createdFrom: 'api',
      },
    }

    await memoryService.save(memory)

    const saved = await memoryService.get(memory.id)
    if (!saved) {
      throw createError({ statusCode: 500, statusMessage: 'Failed to save memory' })
    }

    return { memory: saved }
  } finally {
    await memoryService.close()
  }
})
