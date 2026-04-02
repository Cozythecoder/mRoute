import { stdin, stdout } from "node:process";

import type { LLMProvider, LLMResponse, LLMMessage } from "mroute";
import { MRoute } from "mroute";

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: {
    code: number;
    message: string;
  };
}

// MCP Client interface - minimal subset of MRoute methods used by the server
export interface McpClient {
  listProviders(): Array<{ name: LLMProvider; available: boolean }>;
  listModels(): Promise<string[]>;
  chat(request: {
    messages: LLMMessage[];
    model?: string;
    provider?: LLMProvider;
    temperature?: number;
    maxTokens?: number;
  }): Promise<LLMResponse>;
}

function createMcpClient(): McpClient {
  // Initialize with default configuration - providers configured via environment
  return new MRoute();
}

function textResult(value: unknown, isError = false): { content: Array<{ type: "text"; text: string }>; isError: boolean } {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(value, null, 2)
      }
    ],
    isError
  };
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export class MRouteMcpServer {
  public constructor(private readonly client: McpClient = createMcpClient()) {}

  public async handleRequest(message: JsonRpcRequest): Promise<JsonRpcResponse | undefined> {
    if (message.method === "notifications/initialized") {
      return undefined;
    }

    if (message.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id: message.id ?? null,
        result: {
          protocolVersion: "2025-06-18",
          serverInfo: {
            name: "mroute-mcp",
            version: "0.1.0"
          },
          capabilities: {
            tools: {
              listChanged: false
            }
          }
        }
      };
    }

    if (message.method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id: message.id ?? null,
        result: {
          tools: [
            {
              name: "list_providers",
              title: "List Providers",
              description: "Return mRoute's configured LLM providers and their availability status.",
              inputSchema: {
                type: "object",
                properties: {}
              }
            },
            {
              name: "list_models",
              title: "List Models",
              description: "Return all available models from all configured providers in provider/model format.",
              inputSchema: {
                type: "object",
                properties: {}
              }
            },
            {
              name: "chat",
              title: "Chat",
              description: "Send a chat request through mRoute using a provider/model route ID.",
              inputSchema: {
                type: "object",
                properties: {
                  prompt: { type: "string" },
                  messages: { type: "array" },
                  provider: { type: "string" },
                  model: { type: "string" },
                  temperature: { type: "number" },
                  maxTokens: { type: "number" }
                }
              }
            }
          ]
        }
      };
    }

    if (message.method === "tools/call") {
      try {
        const name = asString(message.params?.name);
        const args = (message.params?.arguments as Record<string, unknown> | undefined) ?? {};

        if (name === "list_providers") {
          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({ providers: this.client.listProviders() })
          };
        }

        if (name === "list_models") {
          const models = await this.client.listModels();

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({ models })
          };
        }

        if (name === "chat") {
          const prompt = asString(args.prompt);
          const rawMessages = Array.isArray(args.messages) ? args.messages as Array<{ role: string; content: string }> : undefined;
          const messages: LLMMessage[] = rawMessages
            ? rawMessages.map(m => ({
                role: m.role as LLMMessage["role"],
                content: m.content
              }))
            : prompt
              ? [{ role: "user" as const, content: prompt }]
              : [];

          if (messages.length === 0) {
            return {
              jsonrpc: "2.0",
              id: message.id ?? null,
              result: textResult({ error: "Provide either prompt or messages." }, true)
            };
          }

          const response = await this.client.chat({
            messages,
            ...(typeof args.provider === "string" ? { provider: args.provider } : {}),
            ...(typeof args.model === "string" ? { model: args.model } : {}),
            ...(typeof args.temperature === "number" ? { temperature: args.temperature } : {}),
            ...(typeof args.maxTokens === "number" ? { maxTokens: args.maxTokens } : {}),
          });

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({
              model: response.model,
              response
            })
          };
        }

        return {
          jsonrpc: "2.0",
          id: message.id ?? null,
          result: textResult({ error: `Unknown tool: ${name ?? "undefined"}` }, true)
        };
      } catch (error) {
        return {
          jsonrpc: "2.0",
          id: message.id ?? null,
          result: textResult({ error: error instanceof Error ? error.message : "Tool call failed." }, true)
        };
      }
    }

    return {
      jsonrpc: "2.0",
      id: message.id ?? null,
      error: {
        code: -32601,
        message: `Method not found: ${message.method}`
      }
    };
  }
}

function encodeMessage(message: JsonRpcResponse): string {
  const payload = JSON.stringify(message);
  const contentLength = Buffer.byteLength(payload, "utf8");

  return `Content-Length: ${contentLength}\r\n\r\n${payload}`;
}

async function* decodeMessages(): AsyncGenerator<JsonRpcRequest> {
  let buffer = "";

  for await (const chunk of stdin) {
    buffer += chunk.toString("utf8");

    while (true) {
      const separator = buffer.indexOf("\r\n\r\n");

      if (separator === -1) {
        break;
      }

      const headerBlock = buffer.slice(0, separator);
      const headers = new Map(
        headerBlock.split("\r\n").map((line) => {
          const [name, ...rest] = line.split(":");
          return [name?.toLowerCase() ?? "", rest.join(":").trim()];
        })
      );
      const contentLength = Number(headers.get("content-length") ?? "0");
      const bodyStart = separator + 4;
      const bodyEnd = bodyStart + contentLength;

      if (buffer.length < bodyEnd) {
        break;
      }

      const body = buffer.slice(bodyStart, bodyEnd);
      buffer = buffer.slice(bodyEnd);

      yield JSON.parse(body) as JsonRpcRequest;
    }
  }
}

export async function runStdioServer(server = new MRouteMcpServer()): Promise<void> {
  for await (const message of decodeMessages()) {
    const response = await server.handleRequest(message);

    if (response) {
      stdout.write(encodeMessage(response));
    }
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  void runStdioServer();
}
