/**
 * GET /api/memory - List memories from the live SQLite-backed memory service
 */

import {
  createMemoryService,
  type EnhancedMemory,
} from '../utils/memory/index'

interface MemoryResponse {
  memories: EnhancedMemory[]
  total: number
}

export default defineEventHandler(async (event): Promise<MemoryResponse> => {
  const query = getQuery(event)
  const projectPath = query.project ? String(query.project) : process.cwd()
  const memoryService = await createMemoryService(projectPath, process.env)

  try {
    const filter = {
      types: query.types ? String(query.types).split(',') as any : undefined,
      sources: query.sources ? String(query.sources).split(',') as any : undefined,
      status: query.status ? String(query.status).split(',') as any : undefined,
      tags: query.tags ? String(query.tags).split(',') : undefined,
      sessionId: query.sessionId ? String(query.sessionId) : undefined,
      limit: query.limit ? parseInt(String(query.limit), 10) : 50,
      offset: query.offset ? parseInt(String(query.offset), 10) : 0,
    }

    const searchQuery = query.q ? String(query.q) : undefined

    if (searchQuery) {
      const results = await memoryService.search(searchQuery, filter)
      return {
        memories: results.map((result) => result.memory as EnhancedMemory),
        total: results.length,
      }
    }

    const memories = await memoryService.list(filter)
    const allMemories = await memoryService.list({
      types: filter.types,
      sources: filter.sources,
      status: filter.status,
      tags: filter.tags,
      sessionId: filter.sessionId,
    })

    return {
      memories,
      total: allMemories.length,
    }
  } finally {
    await memoryService.close()
  }
})
