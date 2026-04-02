/**
 * Local provider implementation
 * Generic interface for local model servers (llama.cpp, text-generation-inference, etc.)
 * Compatible with OpenAI-compatible API endpoints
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

interface LocalMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

interface LocalRequest {
  model: string;
  messages: LocalMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  top_k?: number;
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
    | { type: "function"; function: { name: string } };
}

interface LocalResponse {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: LocalMessage;
    finish_reason: "stop" | "length" | "tool_calls" | "content_filter";
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface LocalStreamEvent {
  id: string;
  object: "chat.completion.chunk";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<LocalMessage>;
    finish_reason: string | null;
  }>;
}

export class LocalProvider extends BaseProvider {
  readonly name: LLMProvider = "local";

  readonly capabilities = {
    supportedModels: [
      "local-model",
      "llama-cpp",
      "text-generation-inference",
      "vllm",
      "tabbyapi",
      "koboldcpp",
      "aphrodite",
      "exllamav2",
      "tensorrt-llm",
    ] as LLMModel[],
    maxContextLength: {
      "local-model": 32768,
      "llama-cpp": 32768,
      "text-generation-inference": 32768,
      "vllm": 32768,
      "tabbyapi": 65536,
      "koboldcpp": 8192,
      "aphrodite": 32768,
      "exllamav2": 32768,
      "tensorrt-llm": 65536,
    } as Record<string, number>,
    maxOutputTokens: {
      "local-model": 4096,
      "llama-cpp": 4096,
      "text-generation-inference": 4096,
      "vllm": 4096,
      "tabbyapi": 4096,
      "koboldcpp": 4096,
      "aphrodite": 4096,
      "exllamav2": 4096,
      "tensorrt-llm": 4096,
    } as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true, // Depends on local backend
    supportsSystemMessages: true,
    supportsVision: false, // Depends on local backend
    supportsAudio: false,
    // Local models are free (hardware costs only)
    pricing: {
      "local-model": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "llama-cpp": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "text-generation-inference": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "vllm": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "tabbyapi": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "koboldcpp": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "aphrodite": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "exllamav2": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
      "tensorrt-llm": { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private baseUrl: string = "http://localhost:5000";
  private headers: Record<string, string> = {};
  private actualModel: string = "local-model";

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    this.baseUrl = this.config.apiUrl || "http://localhost:5000";
    this.actualModel = this.config.model || "local-model";

    // Headers for local APIs (typically no auth needed)
    this.headers = {
      "Content-Type": "application/json",
    };

    // Some local servers support API key auth
    if (this.config.apiKey) {
      this.headers["Authorization"] = `Bearer ${this.config.apiKey}`;
    }

    // Validate connection
    const health = await this.doHealthCheck();
    if (!health.healthy) {
      this.logger.warn(
        `Local provider at ${this.baseUrl} is not healthy. ` +
        "Ensure your local model server is running."
      );
    }
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const localRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout || 300000 // 5 minute timeout for local models
    );

    try {
      const response = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(localRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as LocalResponse;
      return this.transformResponse(data, request);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent> {
    const localRequest = this.buildRequest(request, true);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      (this.config.timeout || 300000) * 2
    );

    try {
      const response = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: this.headers,
        body: JSON.stringify(localRequest),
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
                const event = JSON.parse(data) as LocalStreamEvent;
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
                          id: toolCall.id || `tool_${Date.now()}`,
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

    // Try multiple common health endpoints
    const endpoints = [
      "/v1/models",
      "/health",
      "/api/v1/models",
      "/models",
    ];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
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
      } catch {
        // Try next endpoint
        continue;
      }
    }

    return {
      healthy: false,
      latency: Date.now() - startTime,
      error: "No health endpoint responded",
      timestamp: new Date(),
    };
  }

  async listModels(): Promise<string[]> {
    const endpoints = ["/v1/models", "/api/v1/models", "/models"];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
          method: "GET",
          headers: this.headers,
        });

        if (response.ok) {
          const data = (await response.json()) as {
            data?: Array<{ id: string }>;
            models?: Array<{ id: string } | { name: string }>;
          };

          if (data.data) {
            return data.data.map((m) => m.id);
          }
          if (data.models) {
            return data.models.map((m: Record<string, string>) => m.id || m.name || "unknown");
          }
        }
      } catch {
        continue;
      }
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
    const modelInfo: Record<string, { name: string; description: string }> = {
      "local-model": {
        name: "Local Model",
        description: "Generic local model endpoint",
      },
      "llama-cpp": {
        name: "llama.cpp",
        description: "llama.cpp server (OpenAI-compatible)",
      },
      "text-generation-inference": {
        name: "Text Generation Inference",
        description: "HuggingFace TGI server",
      },
      "vllm": {
        name: "vLLM",
        description: "vLLM high-throughput inference",
      },
      "tabbyapi": {
        name: "TabbyAPI",
        description: "TabbyAPI for EXL2/GPTQ models",
      },
      "koboldcpp": {
        name: "KoboldCPP",
        description: "KoboldCPP server",
      },
      "aphrodite": {
        name: "Aphrodite",
        description: "Aphrodite engine (exllamav2 fork)",
      },
      "exllamav2": {
        name: "ExLlamaV2",
        description: "ExLlamaV2 inference",
      },
      "tensorrt-llm": {
        name: "TensorRT-LLM",
        description: "NVIDIA TensorRT-LLM",
      },
    };

    const info = modelInfo[model] || { name: model, description: "Local model" };

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: this.capabilities.maxContextLength[model as keyof typeof this.capabilities.maxContextLength] ?? 32768,
      maxOutputTokens: this.capabilities.maxOutputTokens[model as keyof typeof this.capabilities.maxOutputTokens] ?? 4096,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
      ].filter(Boolean) as string[],
      pricing: this.capabilities.pricing[model as keyof typeof this.capabilities.pricing],
    };
  }

  private buildRequest(request: LLMRequest, stream = false): LocalRequest {
    const messages: LocalMessage[] = request.messages.map((msg) => {
      const message: LocalMessage = {
        role: msg.role,
        content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
      };

      if (msg.name) {
        message.name = msg.name;
      }

      if (msg.toolCallId) {
        message.tool_call_id = msg.toolCallId;
      }

      if (msg.toolCalls) {
        message.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.function.name,
            arguments: tc.function.arguments,
          },
        }));
      }

      return message;
    });

    const result: LocalRequest = {
      model: this.actualModel,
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

    if (request.topK !== undefined) {
      result.top_k = request.topK;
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

  private transformResponse(data: LocalResponse, request: LLMRequest): LLMResponse {
    const model = (request.model || this.config.model || "local-model") as string;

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

    const usage = data.usage || {
      prompt_tokens: this.estimateTokens(JSON.stringify(request.messages)),
      completion_tokens: this.estimateTokens(content),
      total_tokens: 0,
    };

    return {
      id: data.id || `local-${Date.now()}`,
      model: model as LLMModel,
      provider: "local",
      content,
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      usage: {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens || usage.prompt_tokens + usage.completion_tokens,
      },
      cost: {
        promptCost: 0,
        completionCost: 0,
        totalCost: 0,
        currency: "USD",
      },
      finishReason: choice?.finish_reason || "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError } = await import("../types.js");

    throw new LLMProviderError(
      `Local API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "local",
      response.status,
      true // Local models are always retryable
    );
  }

  /**
   * Detect local server type from the endpoint
   */
  async detectServerType(): Promise<string> {
    try {
      // Try to detect server type from various endpoints
      const checks = [
        { endpoint: "/v1/models", type: "openai-compatible" },
        { endpoint: "/health", type: "generic" },
        { endpoint: "/api/extra/version", type: "koboldcpp" },
        { endpoint: "/api/v1/models", type: "tabbyapi" },
      ];

      for (const check of checks) {
        try {
          const response = await fetch(`${this.baseUrl}${check.endpoint}`, {
            method: "GET",
            headers: this.headers,
          });

          if (response.ok) {
            return check.type;
          }
        } catch {
          continue;
        }
      }
    } catch {
      // Ignore detection errors
    }

    return "unknown";
  }
}
