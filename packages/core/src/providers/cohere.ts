/**
 * Cohere provider implementation
 * Direct API connection with no OpenRouter dependency
 */

import { BaseProvider, type BaseProviderOptions } from "../base-provider.js";
import type {
  LLMProvider,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  HealthCheckResult,
  LLMMessage,
  LLMModel,
} from "../types.js";

interface CohereMessage {
  role: "SYSTEM" | "USER" | "CHATBOT" | "TOOL";
  message?: string;
  tool_calls?: Array<{
    name: string;
    parameters: Record<string, unknown>;
  }>;
}

interface CohereRequest {
  model: string;
  messages: CohereMessage[];
  temperature?: number;
  max_tokens?: number;
  p?: number;
  k?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop_sequences?: string[];
  stream?: boolean;
  tools?: Array<{
    type: "function";
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  tool_results?: Array<{
    call: { name: string; parameters: Record<string, unknown> };
    outputs: Array<Record<string, unknown>>;
  }>;
}

interface CohereResponse {
  id: string;
  message?: {
    role: "assistant";
    content: Array<{
      type: "text";
      text: string;
    } | {
      type: "tool_call";
      tool_call: {
        name: string;
        parameters: Record<string, unknown>;
      };
    }>;
  };
  text?: string;
  generation_id?: string;
  finish_reason: "COMPLETE" | "MAX_TOKENS" | "ERROR";
  token_count?: {
    prompt_tokens: number;
    response_tokens: number;
    total_tokens: number;
    billed_tokens: number;
  };
  meta?: {
    api_version: { version: string };
    billed_units: { input_tokens: number; output_tokens: number };
  };
}

export class CohereProvider extends BaseProvider {
  readonly name: LLMProvider = "cohere";

  readonly capabilities = {
    supportedModels: [
      "command-r",
      "command-r-plus",
      "command-r-08-2024",
      "command-r-plus-08-2024",
      "command",
      "command-nightly",
      "command-light",
      "command-light-nightly",
    ] as LLMModel[],
    maxContextLength: {
      "command-r": 128000,
      "command-r-plus": 128000,
      "command-r-08-2024": 128000,
      "command-r-plus-08-2024": 128000,
      "command": 4096,
      "command-nightly": 4096,
      "command-light": 4096,
      "command-light-nightly": 4096,
    } as Record<string, number>,
    maxOutputTokens: {
      "command-r": 4096,
      "command-r-plus": 4096,
      "command-r-08-2024": 4096,
      "command-r-plus-08-2024": 4096,
      "command": 4096,
      "command-nightly": 4096,
      "command-light": 4096,
      "command-light-nightly": 4096,
    } as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: false,
    supportsAudio: false,
    pricing: {
      "command-r": {
        promptCostPer1k: 0.0005,
        completionCostPer1k: 0.0015,
        currency: "USD",
      },
      "command-r-plus": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "command-r-08-2024": {
        promptCostPer1k: 0.0005,
        completionCostPer1k: 0.0015,
        currency: "USD",
      },
      "command-r-plus-08-2024": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "command": {
        promptCostPer1k: 0.001,
        completionCostPer1k: 0.002,
        currency: "USD",
      },
      "command-nightly": {
        promptCostPer1k: 0.001,
        completionCostPer1k: 0.002,
        currency: "USD",
      },
      "command-light": {
        promptCostPer1k: 0.0003,
        completionCostPer1k: 0.0006,
        currency: "USD",
      },
      "command-light-nightly": {
        promptCostPer1k: 0.0003,
        completionCostPer1k: 0.0006,
        currency: "USD",
      },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private baseUrl: string = "https://api.cohere.com/v2";
  private headers: Record<string, string> = {};

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    if (!this.config.apiKey) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError("Cohere API key is required", "cohere");
    }

    this.baseUrl = this.config.apiUrl || "https://api.cohere.com/v2";
    this.headers = {
      Authorization: `Bearer ${this.config.apiKey}`,
      "Content-Type": "application/json",
      "X-Client-Name": "ruflo-mroute",
    };
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const cohereRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout || 60000
    );

    try {
      const response = await fetch(`${this.baseUrl}/chat`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(cohereRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as CohereResponse;
      return this.transformResponse(data, request);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent> {
    const cohereRequest = this.buildRequest(request, true);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      (this.config.timeout || 60000) * 2
    );

    try {
      const response = await fetch(`${this.baseUrl}/chat`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(cohereRequest),
        signal: controller.signal,
      });

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      if (!response.body) {
        throw new Error("No response body for streaming");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") {
                yield { type: "done" };
                continue;
              }

              try {
                const event = JSON.parse(data) as CohereResponse;

                // Handle text content
                if (event.text) {
                  yield {
                    type: "content",
                    delta: { content: event.text },
                  };
                }

                // Handle message content array
                if (event.message?.content) {
                  for (const content of event.message.content) {
                    if (content.type === "text" && content.text) {
                      yield {
                        type: "content",
                        delta: { content: content.text },
                      };
                    }
                    if (content.type === "tool_call" && content.tool_call) {
                      yield {
                        type: "tool_call",
                        delta: {
                          toolCall: {
                            id: `tool_${Date.now()}`,
                            type: "function",
                            function: {
                              name: content.tool_call.name,
                              arguments: JSON.stringify(content.tool_call.parameters),
                            },
                          },
                        },
                      };
                    }
                  }
                }

                // Handle finish
                if (event.finish_reason) {
                  yield { type: "done" };
                }
              } catch {
                // Ignore malformed events
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  protected async doHealthCheck(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: "GET",
        headers: this.headers,
      });

      return {
        healthy: response.ok,
        latency: Date.now() - startTime,
        timestamp: new Date(),
      };
    } catch (error) {
      return {
        healthy: false,
        latency: Date.now() - startTime,
        error: String(error),
        timestamp: new Date(),
      };
    }
  }

  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: "GET",
        headers: this.headers,
      });

      if (!response.ok) {
        return this.capabilities.supportedModels;
      }

      const data = (await response.json()) as {
        models: Array<{ name: string; endpoints?: string[] }>;
      };
      return data.models
        .filter((m) => m.endpoints?.includes("chat"))
        .map((m) => m.name);
    } catch {
      return this.capabilities.supportedModels;
    }
  }

  async getModelInfo(model: string): Promise<{
    model: string;
    name: string;
    description: string;
    contextLength: number;
    maxOutputTokens: number;
    supportedFeatures: string[];
    pricing?: { promptCostPer1k: number; completionCostPer1k: number; currency: string };
  }> {
    const modelInfo: Record<string, { name: string; description: string }> = {
      "command-r": {
        name: "Command R",
        description: "Cohere's conversational model with RAG capabilities",
      },
      "command-r-plus": {
        name: "Command R+",
        description: "Most capable Cohere model for complex tasks",
      },
      "command-r-08-2024": {
        name: "Command R (08-2024)",
        description: "Updated Command R with latest improvements",
      },
      "command-r-plus-08-2024": {
        name: "Command R+ (08-2024)",
        description: "Updated Command R+ with latest improvements",
      },
      "command": {
        name: "Command",
        description: "General-purpose instruction-following model",
      },
      "command-light": {
        name: "Command Light",
        description: "Smaller, faster variant of Command",
      },
    };

    const info = modelInfo[model] || { name: model, description: "Cohere model" };

    const maxContextLengths = this.capabilities.maxContextLength as Record<string, number>;
    const maxOutputTokensMap = this.capabilities.maxOutputTokens as Record<string, number>;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string } | undefined>;

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: maxContextLengths[model] ?? 4096,
      maxOutputTokens: maxOutputTokensMap[model] ?? 4096,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
      ].filter(Boolean) as string[],
      pricing: pricingMap[model],
    };
  }

  private buildRequest(request: LLMRequest, stream = false): CohereRequest {
    const messages: CohereMessage[] = request.messages.map((msg) => {
      const roleMap: Record<string, "SYSTEM" | "USER" | "CHATBOT" | "TOOL"> = {
        system: "SYSTEM",
        user: "USER",
        assistant: "CHATBOT",
        tool: "TOOL",
      };

      const message: CohereMessage = {
        role: roleMap[msg.role] || "USER",
      };

      if (typeof msg.content === "string") {
        message.message = msg.content;
      }

      if (msg.toolCalls && msg.role === "assistant") {
        message.tool_calls = msg.toolCalls.map((tc) => ({
          name: tc.function.name,
          parameters: JSON.parse(tc.function.arguments || "{}"),
        }));
      }

      return message;
    });

    const result: CohereRequest = {
      model: request.model || this.config.model || "command-r",
      messages,
      stream,
    };

    if (request.temperature !== undefined) {
      result.temperature = request.temperature;
    }

    if (request.maxTokens !== undefined) {
      result.max_tokens = request.maxTokens;
    }

    if (request.topP !== undefined) {
      result.p = request.topP;
    }

    if (request.topK !== undefined) {
      result.k = request.topK;
    }

    if (request.frequencyPenalty !== undefined) {
      result.frequency_penalty = request.frequencyPenalty;
    }

    if (request.presencePenalty !== undefined) {
      result.presence_penalty = request.presencePenalty;
    }

    if (request.stopSequences) {
      result.stop_sequences = request.stopSequences;
    }

    if (request.tools && request.tools.length > 0) {
      result.tools = request.tools.map((tool) => ({
        type: "function",
        function: {
          name: tool.function.name,
          description: tool.function.description,
          parameters: tool.function.parameters,
        },
      }));
    }

    return result;
  }

  private transformResponse(data: CohereResponse, request: LLMRequest): LLMResponse {
    const model = (request.model || this.config.model) as string;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string } | undefined>;
    const pricing = pricingMap[model];

    // Get usage from token_count or meta.billed_units
    const promptTokens = data.token_count?.prompt_tokens ||
      data.meta?.billed_units?.input_tokens ||
      this.estimateTokens(JSON.stringify(request.messages));

    const completionTokens = data.token_count?.response_tokens ||
      data.meta?.billed_units?.output_tokens ||
      0;

    const promptCost = pricing ? (promptTokens / 1000) * pricing.promptCostPer1k : 0;
    const completionCost = pricing ? (completionTokens / 1000) * pricing.completionCostPer1k : 0;

    // Extract content
    let content = "";
    const toolCalls: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }> = [];

    if (data.text) {
      content = data.text;
    } else if (data.message?.content) {
      for (const item of data.message.content) {
        if (item.type === "text" && "text" in item) {
          content += item.text;
        }
        if (item.type === "tool_call" && "tool_call" in item) {
          toolCalls.push({
            id: `tool_${Date.now()}_${toolCalls.length}`,
            type: "function",
            function: {
              name: item.tool_call.name,
              arguments: JSON.stringify(item.tool_call.parameters || {}),
            },
          });
        }
      }
    }

    return {
      id: data.id || data.generation_id || `cohere-${Date.now()}`,
      model: model as LLMModel,
      provider: "cohere",
      content,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: data.token_count?.total_tokens || promptTokens + completionTokens,
      },
      cost: {
        promptCost,
        completionCost,
        totalCost: promptCost + completionCost,
        currency: "USD",
      },
      finishReason:
        data.finish_reason === "MAX_TOKENS"
          ? "length"
          : data.finish_reason === "ERROR"
            ? "stop"
            : "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError, RateLimitError, AuthenticationError } = await import(
      "../types.js"
    );

    if (response.status === 429) {
      throw new RateLimitError(`Rate limited: ${body}`, "cohere");
    }

    if (response.status === 401) {
      throw new AuthenticationError(`Authentication failed: ${body}`, "cohere");
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "cohere",
      response.status,
      response.status >= 500
    );
  }
}
