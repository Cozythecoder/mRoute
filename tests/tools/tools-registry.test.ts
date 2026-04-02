/**
 * Tools Registry Tests
 * Comprehensive tests for the ToolRegistry class
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ToolRegistry,
  toolRegistry,
  registerTools,
  getOrCreateTool,
  BaseTool,
  ToolDefinition,
  ToolContext,
  ToolOutput,
} from '@mroute/core';

// ============================================
// Mock Tool Classes (without Zod for testing)
// ============================================

class MockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'MockTool',
    description: 'A mock tool for testing',
    category: 'system',
    inputSchema: {} as any, // Simplified for registry testing
    requiresApproval: false,
    dangerous: false,
    aliases: ['mock', 'test'],
  };

  protected async doExecute(): Promise<unknown> {
    return { type: 'text', content: 'mock result' };
  }

  // Override validate to avoid Zod dependency
  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

class DangerousMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'DangerousMockTool',
    description: 'A dangerous mock tool',
    category: 'file',
    inputSchema: {} as any,
    requiresApproval: true,
    dangerous: true,
    aliases: ['dangerous'],
  };

  protected async doExecute(): Promise<unknown> {
    return { type: 'text', content: 'dangerous result' };
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

class DeprecatedMockTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'DeprecatedMockTool',
    description: 'A deprecated mock tool',
    category: 'system',
    inputSchema: {} as any,
    requiresApproval: false,
    dangerous: false,
    deprecated: true,
    aliases: ['old'],
  };

  protected async doExecute(): Promise<unknown> {
    return { type: 'text', content: 'deprecated result' };
  }

  validate(): { valid: boolean; errors?: string[] } {
    return { valid: true };
  }
}

describe('ToolRegistry', () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    registry = new ToolRegistry();
    // Clear the singleton instance for clean tests
    (ToolRegistry as any).instance = undefined;
  });

  describe('Registration', () => {
    it('should register a tool successfully', () => {
      const tool = new MockTool();
      registry.register(tool);

      expect(registry.has('MockTool')).toBe(true);
      expect(registry.get('MockTool')).toBe(tool);
    });

    it('should register tool with aliases', () => {
      const tool = new MockTool();
      registry.register(tool);

      expect(registry.has('mock')).toBe(true);
      expect(registry.has('test')).toBe(true);
      expect(registry.get('mock')).toBe(tool);
      expect(registry.get('test')).toBe(tool);
    });

    it('should throw when registering duplicate tool', () => {
      const tool = new MockTool();
      registry.register(tool);

      expect(() => registry.register(tool)).toThrow('Tool "mocktool" is already registered');
    });

    it('should warn when registering duplicate alias', () => {
      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const tool1 = new MockTool();
      registry.register(tool1);

      class AnotherMockTool extends BaseTool {
        readonly definition: ToolDefinition = {
          name: 'AnotherMockTool',
          description: 'Another mock tool',
          category: 'system',
          inputSchema: {} as any,
          requiresApproval: false,
          dangerous: false,
          aliases: ['mock'], // Duplicate alias
        };

        protected async doExecute(): Promise<unknown> {
          return { type: 'text', content: 'another result' };
        }

        validate(): { valid: boolean; errors?: string[] } {
          return { valid: true };
        }
      }

      const tool2 = new AnotherMockTool();
      registry.register(tool2);

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Alias "mock" is already registered')
      );

      consoleSpy.mockRestore();
    });

    it('should register tool factory for lazy instantiation', () => {
      const definition: ToolDefinition = {
        name: 'LazyTool',
        description: 'A lazy tool',
        category: 'system',
        inputSchema: {} as any,
        requiresApproval: false,
        dangerous: false,
      };

      const factory = vi.fn().mockReturnValue(new MockTool());
      registry.registerFactory(definition, factory);

      expect(registry.has('LazyTool')).toBe(true);
      expect(factory).not.toHaveBeenCalled();

      const tool = registry.get('LazyTool');
      expect(factory).toHaveBeenCalled();
      expect(tool).toBeDefined();
    });
  });

  describe('Retrieval', () => {
    beforeEach(() => {
      registry.register(new MockTool());
      registry.register(new DangerousMockTool());
      registry.register(new DeprecatedMockTool());
    });

    it('should get tool by name (case insensitive)', () => {
      expect(registry.get('mocktool')).toBeDefined();
      expect(registry.get('MOCKTOOL')).toBeDefined();
      expect(registry.get('MockTool')).toBeDefined();
    });

    it('should get tool by alias', () => {
      expect(registry.get('mock')).toBeDefined();
      expect(registry.get('dangerous')).toBeDefined();
    });

    it('should return undefined for non-existent tool', () => {
      expect(registry.get('nonexistent')).toBeUndefined();
    });

    it('should get tool definition without instantiating', () => {
      const definition = registry.getDefinition('mocktool');
      expect(definition).toBeDefined();
      expect(definition?.name).toBe('MockTool');
    });

    it('should check if tool exists', () => {
      expect(registry.has('mocktool')).toBe(true);
      expect(registry.has('nonexistent')).toBe(false);
    });

    it('should get all tool definitions', () => {
      const definitions = registry.getAllDefinitions();
      expect(definitions).toHaveLength(3);
      expect(definitions.map(d => d.name)).toContain('MockTool');
      expect(definitions.map(d => d.name)).toContain('DangerousMockTool');
    });

    it('should get tools by category', () => {
      const systemTools = registry.getByCategory('system');
      expect(systemTools).toHaveLength(2); // MockTool and DeprecatedMockTool

      const fileTools = registry.getByCategory('file');
      expect(fileTools).toHaveLength(1);
      expect(fileTools[0]?.name).toBe('DangerousMockTool');
    });

    it('should get tools requiring approval', () => {
      const approvalTools = registry.getRequiringApproval();
      expect(approvalTools).toHaveLength(1);
      expect(approvalTools[0]?.name).toBe('DangerousMockTool');
    });

    it('should get dangerous tools', () => {
      const dangerousTools = registry.getDangerous();
      expect(dangerousTools).toHaveLength(1);
      expect(dangerousTools[0]?.name).toBe('DangerousMockTool');
    });
  });

  describe('Search', () => {
    beforeEach(() => {
      registry.register(new MockTool());
      registry.register(new DangerousMockTool());
      registry.register(new DeprecatedMockTool());
    });

    it('should search tools by name', () => {
      const results = registry.search({ query: 'Mock' });
      expect(results.tools.length).toBeGreaterThan(0);
      expect(results.tools.every(t => t.name.toLowerCase().includes('mock'))).toBe(true);
    });

    it('should search tools by description', () => {
      const results = registry.search({ query: 'dangerous' });
      expect(results.tools.length).toBe(1);
      expect(results.tools[0]?.name).toBe('DangerousMockTool');
    });

    it('should filter by category', () => {
      const results = registry.search({ query: 'mock', category: 'file' });
      expect(results.tools.length).toBe(1);
      expect(results.tools[0]?.category).toBe('file');
    });

    it('should limit search results', () => {
      const results = registry.search({ query: 'tool', limit: 2 });
      expect(results.tools.length).toBeLessThanOrEqual(2);
    });

    it('should get all as deferred tools', () => {
      const deferred = registry.getAllDeferred();
      expect(deferred).toHaveLength(3);
      expect(deferred[0]).toHaveProperty('id');
      expect(deferred[0]).toHaveProperty('name');
      expect(deferred[0]).toHaveProperty('description');
      expect(deferred[0]).toHaveProperty('category');
      expect(deferred[0]).toHaveProperty('requiresApproval');
    });
  });

  describe('Statistics', () => {
    beforeEach(() => {
      registry.register(new MockTool());
      registry.register(new DangerousMockTool());
    });

    it('should record execution statistics', () => {
      registry.recordExecution('mocktool', 100, false);
      registry.recordExecution('mocktool', 150, false);
      registry.recordExecution('dangerousmocktool', 200, true);

      const stats = registry.getStats();
      expect(stats.totalExecutions).toBe(3);
      expect(stats.totalErrors).toBe(1);
    });

    it('should track execution count per tool', () => {
      registry.recordExecution('mocktool', 100, false);
      registry.recordExecution('mocktool', 100, false);

      const entry = (registry as any).tools.get('mocktool');
      expect(entry.metadata.executionCount).toBe(2);
    });

    it('should calculate average execution time', () => {
      registry.recordExecution('mocktool', 100, false);
      registry.recordExecution('mocktool', 200, false);
      registry.recordExecution('mocktool', 300, false);

      const entry = (registry as any).tools.get('mocktool');
      expect(entry.metadata.averageExecutionTime).toBe(200);
    });

    it('should return registry statistics', () => {
      const stats = registry.getStats();
      expect(stats.totalTools).toBe(2);
      expect(stats.byCategory).toHaveProperty('system');
      expect(stats.byCategory).toHaveProperty('file');
    });
  });

  describe('Management', () => {
    beforeEach(() => {
      registry.register(new MockTool());
      registry.register(new DangerousMockTool());
    });

    it('should unregister a tool', () => {
      const result = registry.unregister('mocktool');
      expect(result).toBe(true);
      expect(registry.has('mocktool')).toBe(false);
      expect(registry.has('mock')).toBe(false); // Alias should also be removed
    });

    it('should return false when unregistering non-existent tool', () => {
      const result = registry.unregister('nonexistent');
      expect(result).toBe(false);
    });

    it('should clear all tools', () => {
      registry.clear();
      expect(registry.getAllDefinitions()).toHaveLength(0);
      expect(registry.has('mocktool')).toBe(false);
    });

    it('should get tool categories', () => {
      const categories = registry.getCategories();
      expect(categories).toContain('system');
      expect(categories).toContain('file');
    });

    it('should get tools grouped by category', () => {
      const grouped = registry.getGroupedByCategory();
      expect(grouped.system).toHaveLength(1);
      expect(grouped.file).toHaveLength(1);
    });
  });

  describe('Singleton Instance', () => {
    it('should return same instance', () => {
      const instance1 = ToolRegistry.getInstance();
      const instance2 = ToolRegistry.getInstance();
      expect(instance1).toBe(instance2);
    });

    it('should use global toolRegistry export', () => {
      expect(toolRegistry).toBeDefined();
      expect(toolRegistry).toStrictEqual(ToolRegistry.getInstance());
    });
  });

  describe('Helper Functions', () => {
    it('should register multiple tools with registerTools', () => {
      const tools = [new MockTool(), new DangerousMockTool()];
      registerTools(tools);

      expect(toolRegistry.has('mocktool')).toBe(true);
      expect(toolRegistry.has('dangerousmocktool')).toBe(true);

      // Clean up
      toolRegistry.unregister('mocktool');
      toolRegistry.unregister('dangerousmocktool');
    });

    it('should get or create tool with getOrCreateTool', () => {
      let callCount = 0;
      const factory = () => {
        callCount++;
        return new MockTool();
      };

      const tool1 = getOrCreateTool('MockTool', factory);
      expect(callCount).toBe(1);

      const tool2 = getOrCreateTool('MockTool', factory);
      expect(callCount).toBe(1); // Factory not called again
      expect(tool1).toBe(tool2);

      // Clean up
      toolRegistry.unregister('mocktool');
    });
  });
});
