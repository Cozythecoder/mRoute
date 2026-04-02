/**
 * Tool Detail API Endpoint
 * GET /api/tools/:name
 * Returns details and input schema for a specific tool
 */

// Ensure tools are registered
async function getToolRegistry() {
  const { toolRegistry, ensureToolsRegistered } = await import('@mroute/core') as any;
  ensureToolsRegistered();
  return { toolRegistry };
}

export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name');

  if (!name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Tool name is required',
    });
  }

  try {
    const { toolRegistry } = await getToolRegistry();
    const definition = toolRegistry.getDefinition(name);

    if (!definition) {
      throw createError({
        statusCode: 404,
        statusMessage: `Tool "${name}" not found`,
      });
    }

    // Get stats from registry
    const stats = toolRegistry.getStats();

    // Convert Zod schema to JSON schema
    const response: Record<string, unknown> = {
      name: definition.name,
      description: definition.description,
      category: definition.category,
      requiresApproval: definition.requiresApproval,
      dangerous: definition.dangerous,
      deprecated: definition.deprecated || false,
      experimental: definition.experimental || false,
      aliases: definition.aliases || [],
      inputSchema: zodToJsonSchema(definition.inputSchema),
    };

    if (definition.examples) {
      response.examples = definition.examples;
    }

    return {
      success: true,
      data: response,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: `Failed to get tool details: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});

// Helper to convert Zod schema to JSON schema
function zodToJsonSchema(schema: any): unknown {
  if (!schema) return { type: 'object' };

  const def = schema._def;
  if (!def) return { type: 'object' };

  switch (def.typeName) {
    case 'ZodObject': {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      const descriptions: Record<string, string> = {};

      for (const [key, value] of Object.entries(def.shape() || {})) {
        const fieldSchema = value as any;
        properties[key] = zodToJsonSchema(fieldSchema);

        // Extract description from Zod schema
        if (fieldSchema.description) {
          descriptions[key] = fieldSchema.description;
        }

        // Check if field is required
        if (!fieldSchema.isOptional || !fieldSchema.isOptional()) {
          required.push(key);
        }
      }

      return {
        type: 'object',
        properties,
        required: required.length > 0 ? required : undefined,
        descriptions: Object.keys(descriptions).length > 0 ? descriptions : undefined,
      };
    }

    case 'ZodString': {
      const result: Record<string, unknown> = { type: 'string' };
      if (def.description) result.description = def.description;
      if (def.checks) {
        for (const check of def.checks) {
          if (check.kind === 'min') result.minLength = check.value;
          if (check.kind === 'max') result.maxLength = check.value;
          if (check.kind === 'email') result.format = 'email';
          if (check.kind === 'url') result.format = 'uri';
        }
      }
      return result;
    }

    case 'ZodNumber': {
      const result: Record<string, unknown> = { type: 'number' };
      if (def.description) result.description = def.description;
      if (def.checks) {
        for (const check of def.checks) {
          if (check.kind === 'min') result.minimum = check.value;
          if (check.kind === 'max') result.maximum = check.value;
          if (check.kind === 'int') result.type = 'integer';
        }
      }
      return result;
    }

    case 'ZodBoolean':
      return {
        type: 'boolean',
        description: def.description,
      };

    case 'ZodArray': {
      return {
        type: 'array',
        items: zodToJsonSchema(def.type),
        description: def.description,
      };
    }

    case 'ZodOptional':
      return zodToJsonSchema(def.innerType);

    case 'ZodNullable':
      return zodToJsonSchema(def.innerType);

    case 'ZodEnum':
      return {
        type: 'string',
        enum: def.values,
        description: def.description,
      };

    case 'ZodUnion': {
      const options = def.options || [];
      return {
        anyOf: options.map((opt: any) => zodToJsonSchema(opt)),
        description: def.description,
      };
    }

    case 'ZodRecord': {
      return {
        type: 'object',
        additionalProperties: zodToJsonSchema(def.valueType),
        description: def.description,
      };
    }

    case 'ZodDefault': {
      const innerSchema = zodToJsonSchema(def.innerType) as Record<string, unknown>;
      return {
        ...innerSchema,
        default: def.defaultValue(),
      };
    }

    case 'ZodLiteral':
      return {
        type: typeof def.value,
        const: def.value,
        description: def.description,
      };

    default:
      return {
        type: 'object',
        description: def.description,
      };
  }
}
