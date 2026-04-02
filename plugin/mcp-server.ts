/**
 * mRoute MCP Server - Model Context Protocol implementation
 * Exposes mRoute functionality to MCP clients
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { MRoute } from "mroute";

// Initialize mRoute client
const client = new MRoute();
await client.initialize();

// Create MCP server
const server = new Server(
  {
    name: "mroute-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Define available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "mroute_list_providers",
        description: "List available LLM providers",
        inputSchema: {
          type: "object",
          properties: {},
          required: [],
        },
      },
      {
        name: "mroute_list_models",
        description: "List available models across all providers",
        inputSchema: {
          type: "object",
          properties: {
            provider: {
              type: "string",
              description: "Optional provider to filter by",
            },
          },
          required: [],
        },
      },
      {
        name: "mroute_chat",
        description: "Send a chat request to an LLM",
        inputSchema: {
          type: "object",
          properties: {
            messages: {
              type: "array",
              description: "Array of messages",
              items: {
                type: "object",
                properties: {
                  role: { type: "string", enum: ["system", "user", "assistant"] },
                  content: { type: "string" },
                },
                required: ["role", "content"],
              },
            },
            provider: {
              type: "string",
              description: "Provider name (anthropic, openai, etc.)",
            },
            model: {
              type: "string",
              description: "Model ID",
            },
            temperature: {
              type: "number",
              description: "Temperature (0-1)",
            },
          },
          required: ["messages"],
        },
      },
      {
        name: "mroute_spawn_agent",
        description: "Spawn a specialized agent for a task",
        inputSchema: {
          type: "object",
          properties: {
            agent: {
              type: "string",
              description: "Agent type (architect, coder, reviewer, tester, security-architect, devops)",
              enum: ["architect", "coder", "reviewer", "tester", "security-architect", "devops"],
            },
            task: {
              type: "string",
              description: "Task description",
            },
          },
          required: ["agent", "task"],
        },
      },
      {
        name: "mroute_get_agent_config",
        description: "Get agent configuration",
        inputSchema: {
          type: "object",
          properties: {
            agent: {
              type: "string",
              description: "Agent type",
            },
          },
          required: ["agent"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case "mroute_list_providers": {
      const providers = client.listProviders();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(providers, null, 2),
          },
        ],
      };
    }

    case "mroute_list_models": {
      const models = await client.listModels();
      const filtered = args?.provider
        ? models.filter((m) => m.startsWith(args.provider))
        : models;
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(filtered, null, 2),
          },
        ],
      };
    }

    case "mroute_chat": {
      const response = await client.chat({
        messages: args.messages,
        provider: args.provider,
        model: args.model,
        temperature: args.temperature,
      });
      return {
        content: [
          {
            type: "text",
            text: response.content,
          },
          {
            type: "text",
            text: `\n\n---\nProvider: ${response.provider}\nModel: ${response.model}\nTokens: ${response.usage.totalTokens}\nCost: $${response.cost?.totalCost?.toFixed(6) || "N/A"}`,
          },
        ],
      };
    }

    case "mroute_spawn_agent": {
      // In a real implementation, this would spawn the agent
      return {
        content: [
          {
            type: "text",
            text: `Spawning ${args.agent} agent for task: ${args.task}`,
          },
        ],
      };
    }

    case "mroute_get_agent_config": {
      // Return agent configuration
      const configs: Record<string, unknown> = {
        architect: {
          capabilities: ["system-design", "api-design", "documentation"],
          preferredProvider: "anthropic",
          models: ["claude-3-opus-20240229", "claude-3-5-sonnet-20241022"],
        },
        coder: {
          capabilities: ["code-generation", "refactoring", "debugging"],
          preferredProvider: "anthropic",
          models: ["claude-3-5-sonnet-20241022", "claude-3-haiku-20240307"],
        },
        reviewer: {
          capabilities: ["code-review", "security-review", "performance-analysis"],
          preferredProvider: "anthropic",
          models: ["claude-3-5-sonnet-20241022"],
        },
      };

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(configs[args.agent] || { error: "Agent not found" }, null, 2),
          },
        ],
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("mRoute MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
