/**
 * OpenAI provider implementation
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

interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

interface OpenAIRequest {
  model: string;
  messages: OpenAIMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string[];
  stream?: boolean;
  tools?: Array<{
    type: "function";
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  tool_choice?:
    | "auto"
    | "none"
    | "required"
    | { type: "function"; function: { name: string } };
}

interface OpenAIResponse {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: OpenAIMessage;
    finish_reason: "stop" | "length" | "tool_calls" | "content_filter";
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIStreamEvent {
  id: string;
  object: "chat.completion.chunk";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<OpenAIMessage>;
    finish_reason: string | null;
  }>;
}

export class OpenAIProvider extends BaseProvider {
  readonly name: LLMProvider = "openai";

  readonly capabilities = {
    supportedModels: [
      "gpt-4o",
      "gpt-4o-mini",
      "gpt-4-turbo",
      "gpt-4",
      "gpt-3.5-turbo",
      "o1-preview",
      "o1-mini",
      "o3-mini",
    ] as LLMModel[],
    maxContextLength: {
      "gpt-4o": 128000,
      "gpt-4o-mini": 128000,
      "gpt-4-turbo": 128000,
      "gpt-4": 8192,
      "gpt-3.5-turbo": 16385,
      "o1-preview": 128000,
      "o1-mini": 128000,
      "o3-mini": 200000,
    } as Record<string, number>,
    maxOutputTokens: {
      "gpt-4o": 16384,
      "gpt-4o-mini": 16384,
      "gpt-4-turbo": 4096,
      "gpt-4": 8192,
      "gpt-3.5-turbo": 4096,
      "o1-preview": 32768,
      "o1-mini": 65536,
      "o3-mini": 100000,
    } as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: true,
    supportsAudio: false,
    pricing: {
      "gpt-4o": {
        promptCostPer1k: 0.0025,
        completionCostPer1k: 0.01,
        currency: "USD",
      },
      "gpt-4o-mini": {
        promptCostPer1k: 0.00015,
        completionCostPer1k: 0.0006,
        currency: "USD",
      },
      "gpt-4-turbo": {
        promptCostPer1k: 0.01,
        completionCostPer1k: 0.03,
        currency: "USD",
      },
      "gpt-4": {
        promptCostPer1k: 0.03,
        completionCostPer1k: 0.06,
        currency: "USD",
      },
      "gpt-3.5-turbo": {
        promptCostPer1k: 0.0005,
        completionCostPer1k: 0.0015,
        currency: "USD",
      },
      "o1-preview": {
        promptCostPer1k: 0.015,
        completionCostPer1k: 0.06,
        currency: "USD",
      },
      "o1-mini": {
        promptCostPer1k: 0.0011,
        completionCostPer1k: 0.0044,
        currency: "USD",
      },
      "o3-mini": {
        promptCostPer1k: 0.0011,
        completionCostPer1k: 0.0044,
        currency: "USD",
      },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private baseUrl: string = "https://api.openai.com/v1";
  private headers: Record<string, string> = {};

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    if (!this.config.apiKey) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError("OpenAI API key is required", "openai");
    }

    this.baseUrl = this.config.apiUrl || "https://api.openai.com/v1";
    this.headers = {
      Authorization: `Bearer ${this.config.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const openaiRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout || 60000
    );

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(openaiRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as OpenAIResponse;
      return this.transformResponse(data, request);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent> {
    const openaiRequest = this.buildRequest(request, true);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      (this.config.timeout || 60000) * 2
    );

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(openaiRequest),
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
                const event = JSON.parse(data) as OpenAIStreamEvent;
                const delta = event.choices[0]?.delta;

                if (delta?.content) {
                  yield {
                    type: "content",
                    delta: { content: delta.content },
                  };
                }

                if (delta?.tool_calls) {
                  for (const toolCall of delta.tool_calls) {
                    yield {
                      type: "tool_call",
                      delta: {
                        toolCall: {
                          id: toolCall.id,
                          type: "function",
                          function: {
                            name: toolCall.function?.name || "",
                            arguments: toolCall.function?.arguments || "",
                          },
                        },
                      },
                    };
                  }
                }

                if (event.choices[0]?.finish_reason) {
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
        data: Array<{ id: string }>;
      };
      return data.data
        .map((m) => m.id)
        .filter((id) => id.includes("gpt") || id.includes("o1") || id.includes("o3"));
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
      "gpt-4o": {
        name: "GPT-4o",
        description: "OpenAI's most capable multimodal model",
      },
      "gpt-4o-mini": {
        name: "GPT-4o Mini",
        description: "Fast, affordable small model for focused tasks",
      },
      "gpt-4-turbo": {
        name: "GPT-4 Turbo",
        description: "Previous generation GPT-4 with 128k context",
      },
      "o1-preview": {
        name: "o1 Preview",
        description: "Reasoning model for complex tasks",
      },
      "o1-mini": {
        name: "o1 Mini",
        description: "Fast reasoning model",
      },
      "o3-mini": {
        name: "o3 Mini",
        description: "Latest reasoning model",
      },
    };

    const info = modelInfo[model] || { name: model, description: "OpenAI model" };
    const maxContextLengths = this.capabilities.maxContextLength as Record<string, number>;
    const maxOutputTokensMap = this.capabilities.maxOutputTokens as Record<string, number>;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: maxContextLengths[model] ?? 8192,
      maxOutputTokens: maxOutputTokensMap[model] ?? 4096,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
        this.capabilities.supportsVision && "vision",
      ].filter(Boolean) as string[],
      pricing: pricingMap[model],
    };
  }

  private buildRequest(request: LLMRequest, stream = false): OpenAIRequest {
    const messages: OpenAIMessage[] = request.messages.map((msg) => {
      if (msg.role === "tool") {
        return {
          role: "tool",
          content:
            typeof msg.content === "string"
              ? msg.content
              : JSON.stringify(msg.content),
          tool_call_id: msg.toolCallId,
        };
      }

      if (msg.role === "assistant" && msg.toolCalls) {
        return {
          role: "assistant",
          content: typeof msg.content === "string" ? msg.content : null,
          tool_calls: msg.toolCalls.map((tc) => ({
            id: tc.id,
            type: "function" as const,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments,
            },
          })),
        };
      }

      return {
        role: msg.role,
        content:
          typeof msg.content === "string"
            ? msg.content
            : JSON.stringify(msg.content),
      };
    });

    const result: OpenAIRequest = {
      model: request.model || this.config.model || "gpt-4o",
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
      result.top_p = request.topP;
    }

    if (request.frequencyPenalty !== undefined) {
      result.frequency_penalty = request.frequencyPenalty;
    }

    if (request.presencePenalty !== undefined) {
      result.presence_penalty = request.presencePenalty;
    }

    if (request.stopSequences) {
      result.stop = request.stopSequences;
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
      result.tool_choice = (request.toolChoice || "auto") as "auto" | "none" | { type: "function"; function: { name: string } };
    }

    return result;
  }

  private transformResponse(data: OpenAIResponse, request: LLMRequest): LLMResponse {
    const model = (request.model || this.config.model) as string;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;
    const pricing = pricingMap[model];

    const promptCost = pricing
      ? (data.usage.prompt_tokens / 1000) * pricing.promptCostPer1k
      : 0;
    const completionCost = pricing
      ? (data.usage.completion_tokens / 1000) * pricing.completionCostPer1k
      : 0;

    const choice = data.choices[0];
    const content = choice?.message?.content || "";

    const toolCalls = choice?.message?.tool_calls?.map((tc) => ({
      id: tc.id,
      type: "function" as const,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    }));

    return {
      id: data.id,
      model: model as LLMModel,
      provider: "openai",
      content,
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      usage: {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
      },
      cost: {
        promptCost,
        completionCost,
        totalCost: promptCost + completionCost,
        currency: "USD",
      },
      finishReason: choice?.finish_reason || "stop",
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
        "openai",
        retryAfter ? parseInt(retryAfter, 10) : undefined
      );
    }

    if (response.status === 401) {
      throw new AuthenticationError(`Authentication failed: ${body}`, "openai");
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "openai",
      response.status,
      response.status >= 500
    );
  }
}
