/**
 * Tools List API Endpoint
 * GET /api/tools/list
 * Returns all available tools with their schemas
 */

// Import types only for TypeScript
import type { ToolDefinition } from '@mroute/core';

export default defineEventHandler(async (event) => {
  try {
    // Dynamic import to avoid build issues and ensure tools are loaded
    const { toolRegistry, ensureToolsRegistered } = await import('@mroute/core') as any;

    // Ensure tools are registered
    ensureToolsRegistered();

    // Get query parameters for filtering
    const query = getQuery(event);
    const category = query.category as string | undefined;
    const includeSchema = query.schema !== 'false'; // Include schema by default

    let definitions = toolRegistry.getAllDefinitions() as ToolDefinition[];

    // Filter by category if provided
    if (category) {
      definitions = definitions.filter((def: ToolDefinition) => def.category === category);
    }

    // Map to response format
    const tools = definitions.map((def: ToolDefinition) => {
      const tool: Record<string, unknown> = {
        name: def.name,
        description: def.description,
        category: def.category,
        requiresApproval: def.requiresApproval,
        dangerous: def.dangerous,
        aliases: def.aliases || [],
        deprecated: def.deprecated || false,
        experimental: def.experimental || false,
      };

      if (includeSchema) {
        // Convert Zod schema to JSON schema
        tool.inputSchema = zodToJsonSchema(def.inputSchema);
      }

      if (def.examples) {
        tool.examples = def.examples;
      }

      return tool;
    });

    // Group by category for easier navigation
    const grouped = toolRegistry.getGroupedByCategory() as Record<string, ToolDefinition[]>;
    const categories = Object.keys(grouped);

    return {
      success: true,
      data: {
        tools,
        categories,
        total: tools.length,
        stats: toolRegistry.getStats() as Record<string, number>,
      },
    };
  } catch (error) {
    console.error('Failed to list tools:', error);

    throw createError({
      statusCode: 500,
      statusMessage: `Failed to list tools: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});

// Helper to convert Zod schema to JSON schema
function zodToJsonSchema(schema: any): unknown {
  // Simple conversion - in production, use zod-to-json-schema package
  if (!schema) return { type: 'object' };

  const def = schema._def;

  if (!def) {
    return { type: 'object' };
  }

  const typeName = def.typeName;

  switch (typeName) {
    case 'ZodObject': {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];

      for (const [key, value] of Object.entries(def.shape() || {})) {
        properties[key] = zodToJsonSchema(value);
        // Check if field is required (not optional)
        if (!(value as any).isOptional?.()) {
          required.push(key);
        }
      }

      return {
        type: 'object',
        properties,
        required: required.length > 0 ? required : undefined,
      };
    }

    case 'ZodString':
      return { type: 'string', description: def.description };

    case 'ZodNumber':
      return { type: 'number', description: def.description };

    case 'ZodBoolean':
      return { type: 'boolean', description: def.description };

    case 'ZodArray': {
      return {
        type: 'array',
        items: zodToJsonSchema(def.type),
        description: def.description,
      };
    }

    case 'ZodOptional':
      return zodToJsonSchema(def.innerType);

    case 'ZodEnum':
      return {
        type: 'string',
        enum: def.values,
        description: def.description,
      };

    case 'ZodUnion':
      return {
        anyOf: def.options.map((opt: any) => zodToJsonSchema(opt)),
        description: def.description,
      };

    case 'ZodRecord':
      return {
        type: 'object',
        additionalProperties: zodToJsonSchema(def.valueType),
        description: def.description,
      };

    case 'ZodDefault':
      return {
        ...(zodToJsonSchema(def.innerType) as Record<string, unknown>),
        default: def.defaultValue(),
      };

    case 'ZodNullable':
      return {
        ...(zodToJsonSchema(def.innerType) as Record<string, unknown>),
        nullable: true,
      };

    default:
      return { type: 'object', description: def.description };
  }
}
