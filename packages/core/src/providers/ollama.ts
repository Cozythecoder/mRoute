/**
 * Ollama provider implementation
 * Connects to local or remote Ollama instances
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

interface OllamaMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  images?: string[];
  tool_calls?: Array<{
    function: { name: string; arguments: Record<string, unknown> };
  }>;
}

interface OllamaRequest {
  model: string;
  messages: OllamaMessage[];
  stream?: boolean;
  format?: "json";
  options?: {
    temperature?: number;
    num_predict?: number;
    top_p?: number;
    top_k?: number;
    stop?: string[];
    frequency_penalty?: number;
    presence_penalty?: number;
  };
  tools?: Array<{
    type: "function";
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  keep_alive?: string;
}

interface OllamaResponse {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
    tool_calls?: Array<{
      function: { name: string; arguments: Record<string, unknown> };
    }>;
  };
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

export class OllamaProvider extends BaseProvider {
  readonly name: LLMProvider = "ollama";

  readonly capabilities = {
    supportedModels: [
      "llama3.2",
      "llama3.1",
      "llama3",
      "mistral",
      "mixtral",
      "codellama",
      "phi-4",
      "phi3",
      "deepseek-coder",
      "deepseek-coder-v2",
      "gemma2",
      "gemma2:9b",
      "qwen2.5",
      "qwen2.5-coder",
      "nomic-embed-text",
      "mxbai-embed-large",
    ] as LLMModel[],
    maxContextLength: {
      "llama3.2": 128000,
      "llama3.1": 128000,
      "llama3": 8192,
      "mistral": 32768,
      "mixtral": 32768,
      "codellama": 16384,
      "phi-4": 16384,
      "phi3": 128000,
      "deepseek-coder": 16384,
      "deepseek-coder-v2": 128000,
      "gemma2": 8192,
      "gemma2:9b": 8192,
      "qwen2.5": 128000,
      "qwen2.5-coder": 128000,
      "nomic-embed-text": 8192,
      "mxbai-embed-large": 512,
    } as Record<string, number>,
    maxOutputTokens: {
      "llama3.2": 4096,
      "llama3.1": 4096,
      "llama3": 4096,
      "mistral": 4096,
      "mixtral": 4096,
      "codellama": 4096,
      "phi-4": 4096,
      "phi3": 4096,
      "deepseek-coder": 4096,
      "deepseek-coder-v2": 4096,
      "gemma2": 4096,
      "gemma2:9b": 4096,
      "qwen2.5": 4096,
      "qwen2.5-coder": 4096,
      "nomic-embed-text": 512,
      "mxbai-embed-large": 512,
    } as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: false, // Some Ollama models support vision, but varies by model
    supportsAudio: false,
    // Ollama is free (local) or pay-per-use for cloud instances
    pricing: {
      "llama3.2": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "llama3.1": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "llama3": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "mistral": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "mixtral": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "codellama": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "phi-4": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "phi3": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "deepseek-coder": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "deepseek-coder-v2": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "gemma2": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "gemma2:9b": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "qwen2.5": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "qwen2.5-coder": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "nomic-embed-text": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "mxbai-embed-large": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private baseUrl: string = "http://localhost:11434";
  private availableModels: string[] = [];

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    this.baseUrl = this.config.apiUrl || "http://localhost:11434";

    // Validate connection
    try {
      const health = await this.doHealthCheck();
      if (!health.healthy) {
        this.logger.warn(
          `Ollama at ${this.baseUrl} is not healthy. ` +
          "Ensure Ollama is running or set OLLAMA_BASE_URL."
        );
      }
    } catch {
      this.logger.warn(
        `Could not connect to Ollama at ${this.baseUrl}. ` +
        "Ensure Ollama is running or set OLLAMA_BASE_URL."
      );
    }

    // Fetch available models
    try {
      const models = await this.listModels();
      this.availableModels = models;
      this.logger.info(`Ollama initialized with ${models.length} models available`);
    } catch {
      this.logger.warn("Could not fetch Ollama models");
    }
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const ollamaRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout || 120000 // Longer timeout for local models
    );

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(ollamaRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as OllamaResponse;
      return this.transformResponse(data, request);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent> {
    const ollamaRequest = this.buildRequest(request, true);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      (this.config.timeout || 120000) * 2
    );

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(ollamaRequest),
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
      let finalData: OllamaResponse | undefined;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (line.trim()) {
              try {
                const event = JSON.parse(line) as OllamaResponse;

                if (event.message?.content) {
                  yield {
                    type: "content",
                    delta: { content: event.message.content },
                  };
                }

                // Track tool calls
                if (event.message?.tool_calls) {
                  for (const tc of event.message.tool_calls) {
                    yield {
                      type: "tool_call",
                      delta: {
                        toolCall: {
                          id: `tool_${Date.now()}`,
                          type: "function",
                          function: {
                            name: tc.function.name,
                            arguments: JSON.stringify(tc.function.arguments || {}),
                          },
                        },
                      },
                    };
                  }
                }

                // Track final data for done event
                if (event.done) {
                  finalData = event;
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

      // Yield final done event with usage if available
      yield {
        type: "done",
        usage: finalData
          ? {
              promptTokens: finalData.prompt_eval_count || 0,
              completionTokens: finalData.eval_count || 0,
              totalTokens:
                (finalData.prompt_eval_count || 0) + (finalData.eval_count || 0),
            }
          : undefined,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  protected async doHealthCheck(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: "GET",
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
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: "GET",
      });

      if (!response.ok) {
        return this.capabilities.supportedModels;
      }

      const data = (await response.json()) as {
        models: Array<{ name: string; model: string }>;
      };
      return data.models.map((m) => m.name);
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
      "llama3.2": {
        name: "Llama 3.2",
        description: "Meta's latest lightweight Llama model",
      },
      "llama3.1": {
        name: "Llama 3.1",
        description: "Meta's Llama 3.1 with 128K context",
      },
      "llama3": {
        name: "Llama 3",
        description: "Meta's Llama 3 model",
      },
      "mistral": {
        name: "Mistral",
        description: "Mistral AI's base model",
      },
      "mixtral": {
        name: "Mixtral",
        description: "Mistral AI's MoE model",
      },
      "codellama": {
        name: "CodeLlama",
        description: "Meta's code-specialized Llama",
      },
      "phi-4": {
        name: "Phi-4",
        description: "Microsoft's Phi-4 model",
      },
      "phi3": {
        name: "Phi-3",
        description: "Microsoft's Phi-3 model",
      },
      "deepseek-coder": {
        name: "DeepSeek Coder",
        description: "DeepSeek's code model",
      },
      "deepseek-coder-v2": {
        name: "DeepSeek Coder V2",
        description: "DeepSeek's latest code model",
      },
      "gemma2": {
        name: "Gemma 2",
        description: "Google's Gemma 2 27B",
      },
      "gemma2:9b": {
        name: "Gemma 2 9B",
        description: "Google's Gemma 2 9B",
      },
      "qwen2.5": {
        name: "Qwen 2.5",
        description: "Alibaba's Qwen 2.5",
      },
      "qwen2.5-coder": {
        name: "Qwen 2.5 Coder",
        description: "Alibaba's Qwen 2.5 Coder",
      },
    };

    const info = modelInfo[model] || { name: model, description: "Ollama model" };
    const maxContextLengths = this.capabilities.maxContextLength as Record<string, number>;
    const maxOutputTokensMap = this.capabilities.maxOutputTokens as Record<string, number>;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;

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

  private buildRequest(request: LLMRequest, stream = false): OllamaRequest {
    const messages: OllamaMessage[] = request.messages.map((msg) => ({
      role: msg.role,
      content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
      ...(msg.toolCalls && {
        tool_calls: msg.toolCalls.map((tc) => ({
          function: {
            name: tc.function.name,
            arguments: JSON.parse(tc.function.arguments || "{}"),
          },
        })),
      }),
    }));

    const result: OllamaRequest = {
      model: request.model || this.config.model || "llama3.2",
      messages,
      stream,
    };

    if (
      request.temperature !== undefined ||
      request.maxTokens !== undefined ||
      request.topP !== undefined ||
      request.topK !== undefined ||
      request.stopSequences !== undefined ||
      request.frequencyPenalty !== undefined ||
      request.presencePenalty !== undefined
    ) {
      result.options = {};

      if (request.temperature !== undefined) {
        result.options.temperature = request.temperature;
      }

      if (request.maxTokens !== undefined) {
        result.options.num_predict = request.maxTokens;
      }

      if (request.topP !== undefined) {
        result.options.top_p = request.topP;
      }

      if (request.topK !== undefined) {
        result.options.top_k = request.topK;
      }

      if (request.stopSequences) {
        result.options.stop = request.stopSequences;
      }

      if (request.frequencyPenalty !== undefined) {
        result.options.frequency_penalty = request.frequencyPenalty;
      }

      if (request.presencePenalty !== undefined) {
        result.options.presence_penalty = request.presencePenalty;
      }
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

  private transformResponse(data: OllamaResponse, request: LLMRequest): LLMResponse {
    const model = (request.model || this.config.model) as string;

    const promptTokens = data.prompt_eval_count || this.estimateTokens(JSON.stringify(request.messages));
    const completionTokens = data.eval_count || this.estimateTokens(data.message?.content || "");

    const content = data.message?.content || "";

    const toolCalls = data.message?.tool_calls?.map((tc) => ({
      id: `tool_${Date.now()}`,
      type: "function" as const,
      function: {
        name: tc.function.name,
        arguments: JSON.stringify(tc.function.arguments || {}),
      },
    }));

    // Calculate latency from duration metrics if available
    const latencyMs = data.total_duration ? data.total_duration / 1_000_000 : undefined;

    return {
      id: `ollama-${Date.now()}`,
      model: model as LLMModel,
      provider: "ollama",
      content,
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
      cost: {
        promptCost: 0,
        completionCost: 0,
        totalCost: 0,
        currency: "USD",
      },
      latency: latencyMs,
      finishReason: "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError } = await import("../types.js");

    throw new LLMProviderError(
      `Ollama API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "ollama",
      response.status,
      true // Retryable - local models can be busy loading
    );
  }

  /**
   * Pull a model from Ollama
   */
  async pullModel(model: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/pull`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: model, stream: false }),
    });

    if (!response.ok) {
      throw new Error(`Failed to pull model ${model}: ${await response.text()}`);
    }
  }

  /**
   * Check if a model is available locally
   */
  async isModelAvailable(model: string): Promise<boolean> {
    const models = await this.listModels();
    return models.includes(model);
  }
}
