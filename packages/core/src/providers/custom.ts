/**
 * Custom provider implementation
 * Allows users to configure any OpenAI-compatible API endpoint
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

interface CustomModelInfo {
  name: string;
  description: string;
  contextLength: number;
  maxOutputTokens: number;
  pricing?: {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  };
}

interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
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
  tool_choice?: "auto" | "none" | "required" | { type: "function"; function: { name: string } };
}

interface OpenAIResponse {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string | null;
      tool_calls?: Array<{
        id: string;
        type: "function";
        function: { name: string; arguments: string };
      }>;
    };
    finish_reason: "stop" | "length" | "tool_calls" | "content_filter" | null;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export class CustomProvider extends BaseProvider {
  readonly name: LLMProvider = "custom";
  private providerName: string = "custom";

  readonly capabilities = {
    supportedModels: [] as LLMModel[],
    maxContextLength: {} as Record<string, number>,
    maxOutputTokens: {} as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: false,
    supportsAudio: false,
    pricing: {} as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private baseUrl: string = "";
  private headers: Record<string, string> = {};
  private modelsConfig: Record<string, CustomModelInfo> = {};
  private authType: "apiKey" | "bearer" | "header" | "none" = "apiKey";
  private authKey: string = "Authorization";
  private authPrefix: string = "Bearer ";

  constructor(options: BaseProviderOptions) {
    super(options);

    // Set custom provider name if specified
    if (this.config.providerOptions?.providerName) {
      this.providerName = this.config.providerOptions.providerName as string;
    }

    // Configure from providerOptions
    if (this.config.providerOptions?.models) {
      this.modelsConfig = this.config.providerOptions.models as Record<string, CustomModelInfo>;
      this.capabilities.supportedModels = Object.keys(this.modelsConfig);
      this.capabilities.maxContextLength = Object.fromEntries(
        Object.entries(this.modelsConfig).map(([k, v]) => [k, v.contextLength || 4096])
      );
      this.capabilities.maxOutputTokens = Object.fromEntries(
        Object.entries(this.modelsConfig).map(([k, v]) => [k, v.maxOutputTokens || 4096])
      );
      this.capabilities.pricing = Object.fromEntries(
        Object.entries(this.modelsConfig)
          .filter(([_, v]) => v.pricing)
          .map(([k, v]) => [k, v.pricing!])
      );
    }

    // Configure authentication
    if (this.config.providerOptions?.authType) {
      this.authType = this.config.providerOptions.authType as typeof this.authType;
    }
    if (this.config.providerOptions?.authKey) {
      this.authKey = this.config.providerOptions.authKey as string;
    }
    if (this.config.providerOptions?.authPrefix !== undefined) {
      this.authPrefix = this.config.providerOptions.authPrefix as string;
    }
  }

  protected async doInitialize(): Promise<void> {
    // Validate configuration
    if (!this.config.apiUrl) {
      throw new Error("Custom provider requires apiUrl");
    }

    this.baseUrl = this.config.apiUrl.replace(/\/$/, ""); // Remove trailing slash

    // Setup default models if none specified
    if (this.capabilities.supportedModels.length === 0) {
      // Add some generic models
      this.capabilities.supportedModels = ["custom-model"];
      this.capabilities.maxContextLength = { "custom-model": 4096 };
      this.capabilities.maxOutputTokens = { "custom-model": 4096 };
    }

    // Setup headers
    this.headers = {
      "Content-Type": "application/json",
      ...(this.config.providerOptions?.headers as Record<string, string> || {}),
    };

    // Setup authentication
    if (this.config.apiKey) {
      switch (this.authType) {
        case "apiKey":
          this.headers[this.authKey] = `${this.authPrefix}${this.config.apiKey}`;
          break;
        case "bearer":
          this.headers["Authorization"] = `Bearer ${this.config.apiKey}`;
          break;
        case "header":
          this.headers[this.authKey] = this.config.apiKey;
          break;
        case "none":
          // No auth
          break;
      }
    }
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const openAIRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeout || 60000);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(openAIRequest),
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

  protected async *doStreamComplete(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
    const openAIRequest = this.buildRequest(request, true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), (this.config.timeout || 60000) * 2);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(openAIRequest),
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
                const delta = event.choices?.[0]?.delta;
                if (delta?.content) {
                  yield {
                    type: "content",
                    delta: { content: delta.content },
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
      // Try models endpoint first
      const response = await fetch(`${this.baseUrl}/models`, {
        method: "GET",
        headers: this.headers,
      });

      if (response.ok) {
        return {
          healthy: true,
          latency: Date.now() - startTime,
          timestamp: new Date(),
        };
      }

      // Fallback to a simple completion request
      const testRequest = this.buildRequest({
        messages: [{ role: "user", content: "Hi" }],
        maxTokens: 1,
      });

      const chatResponse = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(testRequest),
      });

      return {
        healthy: chatResponse.ok,
        latency: Date.now() - startTime,
        timestamp: new Date(),
        error: chatResponse.ok ? undefined : await chatResponse.text(),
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
    // Try to fetch models from the API
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        method: "GET",
        headers: this.headers,
      });

      if (response.ok) {
        const data = await response.json() as { data?: Array<{ id: string }> };
        if (data.data) {
          return data.data.map((m) => m.id);
        }
      }
    } catch {
      // Ignore errors and return configured models
    }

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
    const config = this.modelsConfig[model] || {
      name: model,
      description: "Custom model",
      contextLength: 4096,
      maxOutputTokens: 4096,
    };

    return {
      model,
      name: config.name || model,
      description: config.description || "Custom provider model",
      contextLength: config.contextLength || 4096,
      maxOutputTokens: config.maxOutputTokens || 4096,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
        this.capabilities.supportsSystemMessages && "system-messages",
      ].filter(Boolean) as string[],
      pricing: config.pricing,
    };
  }

  private buildRequest(request: LLMRequest, stream = false): OpenAIRequest {
    const messages: OpenAIMessage[] = request.messages.map((msg) => ({
      role: msg.role,
      content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
      ...(msg.name && { name: msg.name }),
      ...(msg.toolCallId && { tool_call_id: msg.toolCallId }),
    }));

    const result: OpenAIRequest = {
      model: request.model || this.config.model || this.capabilities.supportedModels[0] || "custom-model",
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
      result.tools = request.tools;
      if (request.toolChoice) {
        result.tool_choice = request.toolChoice;
      }
    }

    return result;
  }

  private transformResponse(data: OpenAIResponse, request: LLMRequest): LLMResponse {
    const choice = data.choices?.[0];
    const model = data.model || (request.model as string);
    const pricing = this.capabilities.pricing[model];

    const content = choice?.message?.content || "";
    const toolCalls = choice?.message?.tool_calls?.map((tc) => ({
      id: tc.id,
      type: "function" as const,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    }));

    const promptCost = pricing
      ? ((data.usage?.prompt_tokens || 0) / 1000) * pricing.promptCostPer1k
      : 0;
    const completionCost = pricing
      ? ((data.usage?.completion_tokens || 0) / 1000) * pricing.completionCostPer1k
      : 0;

    return {
      id: data.id,
      model: model as LLMModel,
      provider: this.providerName as LLMProvider,
      content,
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      usage: {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
        totalTokens: data.usage?.total_tokens || 0,
      },
      cost: {
        promptCost,
        completionCost,
        totalCost: promptCost + completionCost,
        currency: "USD",
      },
      finishReason: choice?.finish_reason === "length" ? "length" :
        choice?.finish_reason === "tool_calls" ? "tool_calls" : "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError, RateLimitError, AuthenticationError } = await import("../types.js");

    if (response.status === 429) {
      throw new RateLimitError(`Rate limited: ${body}`, this.providerName);
    }

    if (response.status === 401) {
      throw new AuthenticationError(`Authentication failed: ${body}`, this.providerName);
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      this.providerName,
      response.status,
      response.status >= 500
    );
  }
}
