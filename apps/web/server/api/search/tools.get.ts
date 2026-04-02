import {
  searchTools,
  type ToolDefinition,
  type ToolMatch,
} from '@mroute/core/search';

// In-memory tool registry
const toolRegistry = new Map<string, ToolDefinition>();

/**
 * GET /api/search/tools - Search for tools
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const q = (query.q as string) || '';
  const category = query.category as string | undefined;
  const limit = parseInt(query.limit as string) || 20;
  const exact = query.exact === 'true';
  const includeDeprecated = query.deprecated === 'true';

  // Get all registered tools
  const tools = Array.from(toolRegistry.values());

  // Search tools
  const results = searchTools(tools, {
    query: q,
    category,
    limit,
    exact,
    includeDeprecated,
  });

  return {
    query: q,
    results: results.map((r: ToolMatch) => ({
      name: r.tool.name,
      description: r.tool.description,
      category: r.tool.category,
      score: r.score,
      matchType: r.matchType,
      matchedText: r.matchedText,
      keywords: r.tool.keywords,
      aliases: r.tool.aliases,
      deprecated: r.tool.deprecated,
    })),
    total: results.length,
    categories: [...new Set(tools.map(t => t.category).filter(Boolean))],
  };
});

export function registerTool(tool: ToolDefinition): void {
  toolRegistry.set(tool.name, tool);
}

export function registerTools(tools: ToolDefinition[]): void {
  for (const tool of tools) {
    toolRegistry.set(tool.name, tool);
  }
}

export function unregisterTool(name: string): boolean {
  return toolRegistry.delete(name);
}

export function getRegisteredTools(): ToolDefinition[] {
  return Array.from(toolRegistry.values());
}

export function clearToolRegistry(): void {
  toolRegistry.clear();
}
