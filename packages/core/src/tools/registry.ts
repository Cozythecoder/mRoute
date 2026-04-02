/**
 * mRoute Core - Tool Registry
 * Central registry for all tools with metadata tracking
 */

import type {
  ITool,
  ToolDefinition,
  ToolRegistryEntry,
  ToolRegistryStats,
  ToolCategory,
  DeferredTool,
  ToolSearchRequest,
  ToolSearchResponse,
} from './types.js';

export class ToolRegistry {
  private tools = new Map<string, ToolRegistryEntry>();
  private aliases = new Map<string, string>(); // alias -> canonical name
  private static instance: ToolRegistry;

  static getInstance(): ToolRegistry {
    if (!ToolRegistry.instance) {
      ToolRegistry.instance = new ToolRegistry();
    }
    return ToolRegistry.instance;
  }

  // Register a tool
  register(tool: ITool): void {
    const definition = tool.definition;
    const name = definition.name.toLowerCase();

    if (this.tools.has(name)) {
      throw new Error(`Tool "${name}" is already registered`);
    }

    this.tools.set(name, {
      definition,
      factory: () => tool,
      instance: tool,
      metadata: {
        registeredAt: new Date(),
        executionCount: 0,
        errorCount: 0,
        averageExecutionTime: 0,
      },
    });

    // Register aliases
    if (definition.aliases) {
      for (const alias of definition.aliases) {
        const aliasLower = alias.toLowerCase();
        if (this.aliases.has(aliasLower)) {
          console.warn(`Alias "${alias}" is already registered for tool "${this.aliases.get(aliasLower)}"`);
        } else {
          this.aliases.set(aliasLower, name);
        }
      }
    }
  }

  // Register a tool factory (for lazy instantiation)
  registerFactory(definition: ToolDefinition, factory: () => ITool): void {
    const name = definition.name.toLowerCase();

    if (this.tools.has(name)) {
      throw new Error(`Tool "${name}" is already registered`);
    }

    this.tools.set(name, {
      definition,
      factory,
      metadata: {
        registeredAt: new Date(),
        executionCount: 0,
        errorCount: 0,
        averageExecutionTime: 0,
      },
    });

    // Register aliases
    if (definition.aliases) {
      for (const alias of definition.aliases) {
        const aliasLower = alias.toLowerCase();
        this.aliases.set(aliasLower, name);
      }
    }
  }

  // Get a tool by name or alias
  get(name: string): ITool | undefined {
    const lookupName = name.toLowerCase();

    // Try direct lookup
    let entry = this.tools.get(lookupName);

    // Try alias lookup
    if (!entry) {
      const canonicalName = this.aliases.get(lookupName);
      if (canonicalName) {
        entry = this.tools.get(canonicalName);
      }
    }

    if (!entry) {
      return undefined;
    }

    // Instantiate if needed
    if (!entry.instance) {
      entry.instance = entry.factory();
    }

    return entry.instance;
  }

  // Get tool definition without instantiating
  getDefinition(name: string): ToolDefinition | undefined {
    const lookupName = name.toLowerCase();
    const entry = this.tools.get(lookupName) || this.tools.get(this.aliases.get(lookupName) || '');
    return entry?.definition;
  }

  // Check if a tool exists
  has(name: string): boolean {
    const lookupName = name.toLowerCase();
    return this.tools.has(lookupName) || this.aliases.has(lookupName);
  }

  // Get all tool definitions
  getAllDefinitions(): ToolDefinition[] {
    return Array.from(this.tools.values()).map(entry => entry.definition);
  }

  // Get tools by category
  getByCategory(category: ToolCategory): ToolDefinition[] {
    return this.getAllDefinitions().filter(def => def.category === category);
  }

  // Get tools requiring approval
  getRequiringApproval(): ToolDefinition[] {
    return this.getAllDefinitions().filter(def => def.requiresApproval);
  }

  // Get dangerous tools
  getDangerous(): ToolDefinition[] {
    return this.getAllDefinitions().filter(def => def.dangerous);
  }

  // Search tools (for deferred loading)
  search(request: ToolSearchRequest): ToolSearchResponse {
    const query = request.query.toLowerCase();
    const limit = request.limit ?? 10;

    const results: DeferredTool[] = [];

    for (const entry of this.tools.values()) {
      const def = entry.definition;

      // Filter by category if specified
      if (request.category && def.category !== request.category) {
        continue;
      }

      // Search in name, description, and aliases
      const searchable = [
        def.name,
        def.description,
        ...(def.aliases || []),
      ].join(' ').toLowerCase();

      if (searchable.includes(query)) {
        results.push({
          id: def.name,
          name: def.name,
          description: def.description,
          category: def.category,
          requiresApproval: def.requiresApproval,
        });

        if (results.length >= limit) {
          break;
        }
      }
    }

    return {
      tools: results,
      total: results.length,
    };
  }

  // Get all as deferred tools
  getAllDeferred(): DeferredTool[] {
    return this.getAllDefinitions().map(def => ({
      id: def.name,
      name: def.name,
      description: def.description,
      category: def.category,
      requiresApproval: def.requiresApproval,
    }));
  }

  // Update execution statistics
  recordExecution(name: string, executionTime: number, error: boolean): void {
    const entry = this.tools.get(name.toLowerCase());
    if (entry) {
      entry.metadata.executionCount++;
      if (error) {
        entry.metadata.errorCount++;
      }

      // Update running average
      const n = entry.metadata.executionCount;
      entry.metadata.averageExecutionTime =
        (entry.metadata.averageExecutionTime * (n - 1) + executionTime) / n;
    }
  }

  // Get registry statistics
  getStats(): ToolRegistryStats {
    const byCategory: Record<string, number> = {};
    let totalExecutions = 0;
    let totalErrors = 0;

    for (const entry of this.tools.values()) {
      const cat = entry.definition.category;
      byCategory[cat] = (byCategory[cat] || 0) + 1;
      totalExecutions += entry.metadata.executionCount;
      totalErrors += entry.metadata.errorCount;
    }

    return {
      totalTools: this.tools.size,
      byCategory: byCategory as Record<ToolCategory, number>,
      totalExecutions,
      totalErrors,
    };
  }

  // Unregister a tool
  unregister(name: string): boolean {
    const lookupName = name.toLowerCase();
    const entry = this.tools.get(lookupName);

    if (!entry) {
      return false;
    }

    // Remove aliases
    if (entry.definition.aliases) {
      for (const alias of entry.definition.aliases) {
        this.aliases.delete(alias.toLowerCase());
      }
    }

    return this.tools.delete(lookupName);
  }

  // Clear all tools
  clear(): void {
    this.tools.clear();
    this.aliases.clear();
  }

  // Get tool categories
  getCategories(): ToolCategory[] {
    const categories = new Set<ToolCategory>();
    for (const entry of this.tools.values()) {
      categories.add(entry.definition.category);
    }
    return Array.from(categories);
  }

  // Get tools grouped by category
  getGroupedByCategory(): Record<ToolCategory, ToolDefinition[]> {
    const grouped: Partial<Record<ToolCategory, ToolDefinition[]>> = {};

    for (const entry of this.tools.values()) {
      const cat = entry.definition.category;
      if (!grouped[cat]) {
        grouped[cat] = [];
      }
      grouped[cat]!.push(entry.definition);
    }

    return grouped as Record<ToolCategory, ToolDefinition[]>;
  }
}

// Global registry instance
export const toolRegistry = ToolRegistry.getInstance();

// Helper to register multiple tools
export function registerTools(tools: ITool[]): void {
  for (const tool of tools) {
    toolRegistry.register(tool);
  }
}

// Helper to get or create singleton tool
export function getOrCreateTool<T extends ITool>(
  name: string,
  factory: () => T
): T {
  const existing = toolRegistry.get(name);
  if (existing) {
    return existing as T;
  }
  const tool = factory();
  toolRegistry.register(tool);
  return tool;
}
