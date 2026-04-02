/**
 * Anthropic Claude provider implementation
 * Direct API connection with no OpenRouter dependency
 */

import { BaseProvider, type BaseProviderOptions } from "../base-provider.js";
import type {
  LLMProvider,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  HealthCheckResult,
  LLMModel,
} from "../types.js";

interface AnthropicMessage {
  role: "user" | "assistant";
  content: string | Array<{ type: "text"; text: string } | { type: "image"; source: { type: "base64"; media_type: string; data: string } }>;
}

interface AnthropicRequest {
  model: string;
  messages: AnthropicMessage[];
  system?: string;
  max_tokens: number;
  temperature?: number;
  top_p?: number;
  stream?: boolean;
  tools?: Array<{
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
  }>;
}

interface AnthropicContentBlock {
  type: "text" | "tool_use";
  text?: string;
  name?: string;
  input?: Record<string, unknown>;
  id?: string;
}

interface AnthropicResponse {
  id: string;
  type: "message";
  role: "assistant";
  content: AnthropicContentBlock[];
  model: string;
  stop_reason: "end_turn" | "max_tokens" | "stop_sequence" | "tool_use";
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

export class AnthropicProvider extends BaseProvider {
  readonly name: LLMProvider = "anthropic";

  readonly capabilities = {
    supportedModels: [
      "claude-3-5-sonnet-20241022",
      "claude-3-5-sonnet-latest",
      "claude-3-opus-20240229",
      "claude-3-sonnet-20240229",
      "claude-3-haiku-20240307",
    ] as LLMModel[],
    maxContextLength: {
      "claude-3-5-sonnet-20241022": 200000,
      "claude-3-5-sonnet-latest": 200000,
      "claude-3-opus-20240229": 200000,
      "claude-3-sonnet-20240229": 200000,
      "claude-3-haiku-20240307": 200000,
    },
    maxOutputTokens: {
      "claude-3-5-sonnet-20241022": 8192,
      "claude-3-5-sonnet-latest": 8192,
      "claude-3-opus-20240229": 4096,
      "claude-3-sonnet-20240229": 4096,
      "claude-3-haiku-20240307": 4096,
    },
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: true,
    supportsAudio: false,
    pricing: {
      "claude-3-5-sonnet-20241022": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "claude-3-5-sonnet-latest": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "claude-3-opus-20240229": {
        promptCostPer1k: 0.015,
        completionCostPer1k: 0.075,
        currency: "USD",
      },
      "claude-3-sonnet-20240229": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "claude-3-haiku-20240307": {
        promptCostPer1k: 0.00025,
        completionCostPer1k: 0.00125,
        currency: "USD",
      },
    },
  };

  private baseUrl: string = "https://api.anthropic.com/v1";
  private headers: Record<string, string> = {};

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    if (!this.config.apiKey) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError("Anthropic API key is required", "anthropic");
    }

    this.baseUrl = this.config.apiUrl || "https://api.anthropic.com/v1";
    this.headers = {
      "x-api-key": this.config.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    };
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const anthropicRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout || 60000
    );

    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(anthropicRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as AnthropicResponse;
      return this.transformResponse(data, request);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent> {
    const anthropicRequest = this.buildRequest(request, true);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      (this.config.timeout || 60000) * 2
    );

    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(anthropicRequest),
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
              if (data === "[DONE]") continue;

              try {
                const event = JSON.parse(data);
                if (event.type === "content_block_delta" && event.delta?.text) {
                  yield {
                    type: "content",
                    delta: { content: event.delta.text },
                  };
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

      yield { type: "done" };
    } finally {
      clearTimeout(timeout);
    }
  }

  protected async doHealthCheck(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify({
          model: this.config.model || "claude-3-haiku-20240307",
          max_tokens: 1,
          messages: [{ role: "user", content: "Hi" }],
        }),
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
    return this.capabilities.supportedModels;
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
      "claude-3-5-sonnet-20241022": {
        name: "Claude 3.5 Sonnet",
        description: "Most capable Claude model for complex tasks",
      },
      "claude-3-opus-20240229": {
        name: "Claude 3 Opus",
        description: "Powerful model for demanding workloads",
      },
      "claude-3-haiku-20240307": {
        name: "Claude 3 Haiku",
        description: "Fastest Claude model for everyday tasks",
      },
    };

    const info = modelInfo[model] || { name: model, description: "Claude model" };
    const maxContextLengths = this.capabilities.maxContextLength as Record<string, number>;
    const maxOutputTokensMap = this.capabilities.maxOutputTokens as Record<string, number>;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: maxContextLengths[model] ?? 200000,
      maxOutputTokens: maxOutputTokensMap[model] ?? 4096,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
        this.capabilities.supportsVision && "vision",
      ].filter(Boolean) as string[],
      pricing: pricingMap[model],
    };
  }

  private buildRequest(request: LLMRequest, stream = false): AnthropicRequest {
    const systemMessage = request.messages.find((m) => m.role === "system");
    const otherMessages = request.messages.filter((m) => m.role !== "system");

    const messages: AnthropicMessage[] = otherMessages.map((msg) => ({
      role: msg.role as "user" | "assistant",
      content:
        typeof msg.content === "string"
          ? msg.content
          : JSON.stringify(msg.content),
    }));

    const result: AnthropicRequest = {
      model: request.model || this.config.model || "claude-3-5-sonnet-20241022",
      messages,
      max_tokens: request.maxTokens || this.config.maxTokens || 4096,
      stream,
    };

    if (systemMessage) {
      result.system =
        typeof systemMessage.content === "string"
          ? systemMessage.content
          : JSON.stringify(systemMessage.content);
    }

    if (request.temperature !== undefined) {
      result.temperature = request.temperature;
    }

    if (request.topP !== undefined) {
      result.top_p = request.topP;
    }

    if (request.tools && request.tools.length > 0) {
      result.tools = request.tools.map((tool) => ({
        name: tool.function.name,
        description: tool.function.description,
        input_schema: tool.function.parameters,
      }));
    }

    return result;
  }

  private transformResponse(data: AnthropicResponse, request: LLMRequest): LLMResponse {
    const model = (request.model || this.config.model) as string;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;
    const pricing = pricingMap[model];

    const promptCost = pricing
      ? (data.usage.input_tokens / 1000) * pricing.promptCostPer1k
      : 0;
    const completionCost = pricing
      ? (data.usage.output_tokens / 1000) * pricing.completionCostPer1k
      : 0;

    const content = data.content
      .filter((c) => c.type === "text")
      .map((c) => c.text || "")
      .join("");

    const toolCalls = data.content
      .filter((c) => c.type === "tool_use")
      .map((c) => ({
        id: c.id || `tool_${Date.now()}`,
        type: "function" as const,
        function: {
          name: c.name || "",
          arguments: JSON.stringify(c.input || {}),
        },
      }));

    return {
      id: data.id,
      model: model as LLMModel,
      provider: "anthropic",
      content,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage: {
        promptTokens: data.usage.input_tokens,
        completionTokens: data.usage.output_tokens,
        totalTokens: data.usage.input_tokens + data.usage.output_tokens,
      },
      cost: {
        promptCost,
        completionCost,
        totalCost: promptCost + completionCost,
        currency: "USD",
      },
      finishReason:
        data.stop_reason === "tool_use"
          ? "tool_calls"
          : data.stop_reason === "max_tokens"
            ? "length"
            : "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError, RateLimitError, AuthenticationError } = await import(
      "../types.js"
    );

    if (response.status === 429) {
      const retryAfter = response.headers.get("retry-after");
      throw new RateLimitError(
        `Rate limited: ${body}`,
        "anthropic",
        retryAfter ? parseInt(retryAfter, 10) : undefined
      );
    }

    if (response.status === 401) {
      throw new AuthenticationError(`Authentication failed: ${body}`, "anthropic");
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "anthropic",
      response.status,
      response.status >= 500 // Retryable if server error
    );
  }
}
