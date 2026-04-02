/**
 * Google Gemini provider implementation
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

interface GeminiContent {
  role: "user" | "model";
  parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
}

interface GeminiRequest {
  contents: GeminiContent[];
  systemInstruction?: { parts: Array<{ text: string }> };
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    topP?: number;
    topK?: number;
    stopSequences?: string[];
  };
  tools?: Array<{ functionDeclarations: Array<{
    name: string;
    description: string;
    parameters?: Record<string, unknown>;
  }> }>;
}

interface GeminiResponse {
  candidates: Array<{
    content: {
      role: string;
      parts: Array<{ text?: string; functionCall?: { name: string; args: Record<string, unknown> } }>;
    };
    finishReason: "STOP" | "MAX_TOKENS" | "SAFETY" | "RECITATION" | "OTHER";
    safetyRatings?: Array<{ category: string; probability: string }>;
  }>;
  usageMetadata?: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
}

export class GoogleProvider extends BaseProvider {
  readonly name: LLMProvider = "google";

  readonly capabilities = {
    supportedModels: [
      "gemini-2.0-flash",
      "gemini-2.0-flash-001",
      "gemini-1.5-pro",
      "gemini-1.5-pro-001",
      "gemini-1.5-flash",
      "gemini-1.5-flash-001",
    ] as LLMModel[],
    maxContextLength: {
      "gemini-2.0-flash": 1000000,
      "gemini-2.0-flash-001": 1000000,
      "gemini-1.5-pro": 2000000,
      "gemini-1.5-pro-001": 2000000,
      "gemini-1.5-flash": 1000000,
      "gemini-1.5-flash-001": 1000000,
    } as Record<string, number>,
    maxOutputTokens: {
      "gemini-2.0-flash": 8192,
      "gemini-2.0-flash-001": 8192,
      "gemini-1.5-pro": 8192,
      "gemini-1.5-pro-001": 8192,
      "gemini-1.5-flash": 8192,
      "gemini-1.5-flash-001": 8192,
    } as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: true,
    supportsAudio: false,
    pricing: {
      "gemini-2.0-flash": {
        promptCostPer1k: 0.0001,
        completionCostPer1k: 0.0004,
        currency: "USD",
      },
      "gemini-2.0-flash-001": {
        promptCostPer1k: 0.0001,
        completionCostPer1k: 0.0004,
        currency: "USD",
      },
      "gemini-1.5-pro": {
        promptCostPer1k: 0.00125,
        completionCostPer1k: 0.005,
        currency: "USD",
      },
      "gemini-1.5-pro-001": {
        promptCostPer1k: 0.00125,
        completionCostPer1k: 0.005,
        currency: "USD",
      },
      "gemini-1.5-flash": {
        promptCostPer1k: 0.000075,
        completionCostPer1k: 0.0003,
        currency: "USD",
      },
      "gemini-1.5-flash-001": {
        promptCostPer1k: 0.000075,
        completionCostPer1k: 0.0003,
        currency: "USD",
      },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private baseUrl: string = "https://generativelanguage.googleapis.com/v1beta";
  private apiKey: string = "";

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    if (!this.config.apiKey) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError("Google API key is required", "google");
    }

    this.baseUrl = this.config.apiUrl || "https://generativelanguage.googleapis.com/v1beta";
    this.apiKey = this.config.apiKey;
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const model = request.model || this.config.model || "gemini-2.0-flash";
    const geminiRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout || 60000
    );

    try {
      const response = await fetch(
        `${this.baseUrl}/models/${model}:generateContent?key=${this.apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(geminiRequest),
          signal: controller.signal,
        }
      );

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as GeminiResponse;
      return this.transformResponse(data, request);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent> {
    const model = request.model || this.config.model || "gemini-2.0-flash";
    const geminiRequest = this.buildRequest(request);
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      (this.config.timeout || 60000) * 2
    );

    try {
      const response = await fetch(
        `${this.baseUrl}/models/${model}:streamGenerateContent?key=${this.apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(geminiRequest),
          signal: controller.signal,
        }
      );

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
            if (line.trim()) {
              try {
                // Gemini streams chunks as JSON objects, not SSE
                const event = JSON.parse(line) as GeminiResponse;
                const candidate = event.candidates?.[0];
                if (candidate?.content?.parts) {
                  for (const part of candidate.content.parts) {
                    if (part.text) {
                      yield {
                        type: "content",
                        delta: { content: part.text },
                      };
                    }
                  }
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
      const model = this.config.model || "gemini-2.0-flash";
      const response = await fetch(
        `${this.baseUrl}/models/${model}:generateContent?key=${this.apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "Hi" }] }],
            generationConfig: { maxOutputTokens: 1 },
          }),
        }
      );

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
      const response = await fetch(
        `${this.baseUrl}/models?key=${this.apiKey}`
      );

      if (!response.ok) {
        return this.capabilities.supportedModels;
      }

      const data = (await response.json()) as { models: Array<{ name: string }> };
      return data.models
        .map((m) => m.name.replace("models/", ""))
        .filter((id) => id.includes("gemini"));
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
      "gemini-2.0-flash": {
        name: "Gemini 2.0 Flash",
        description: "Google's fastest and most cost-effective model",
      },
      "gemini-2.0-flash-001": {
        name: "Gemini 2.0 Flash 001",
        description: "Gemini 2.0 Flash stable version",
      },
      "gemini-1.5-pro": {
        name: "Gemini 1.5 Pro",
        description: "Advanced model with 2M token context",
      },
      "gemini-1.5-pro-001": {
        name: "Gemini 1.5 Pro 001",
        description: "Gemini 1.5 Pro stable version",
      },
      "gemini-1.5-flash": {
        name: "Gemini 1.5 Flash",
        description: "Fast and cost-efficient model",
      },
      "gemini-1.5-flash-001": {
        name: "Gemini 1.5 Flash 001",
        description: "Gemini 1.5 Flash stable version",
      },
    };

    const info = modelInfo[model] || { name: model, description: "Gemini model" };

    const maxContextLengths = this.capabilities.maxContextLength as Record<string, number>;
    const maxOutputTokensMap = this.capabilities.maxOutputTokens as Record<string, number>;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: maxContextLengths[model] ?? 1000000,
      maxOutputTokens: maxOutputTokensMap[model] ?? 8192,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
        this.capabilities.supportsVision && "vision",
      ].filter(Boolean) as string[],
      pricing: pricingMap[model],
    };
  }

  private buildRequest(request: LLMRequest): GeminiRequest {
    const systemMessage = request.messages.find((m) => m.role === "system");
    const otherMessages = request.messages.filter((m) => m.role !== "system");

    const contents: GeminiContent[] = otherMessages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [
        {
          text:
            typeof msg.content === "string"
              ? msg.content
              : JSON.stringify(msg.content),
        },
      ],
    }));

    const result: GeminiRequest = { contents };

    if (systemMessage) {
      result.systemInstruction = {
        parts: [
          {
            text:
              typeof systemMessage.content === "string"
                ? systemMessage.content
                : JSON.stringify(systemMessage.content),
          },
        ],
      };
    }

    result.generationConfig = {};

    if (request.temperature !== undefined) {
      result.generationConfig.temperature = request.temperature;
    }

    if (request.maxTokens !== undefined) {
      result.generationConfig.maxOutputTokens = request.maxTokens;
    }

    if (request.topP !== undefined) {
      result.generationConfig.topP = request.topP;
    }

    if (request.topK !== undefined) {
      result.generationConfig.topK = request.topK;
    }

    if (request.stopSequences) {
      result.generationConfig.stopSequences = request.stopSequences;
    }

    if (request.tools && request.tools.length > 0) {
      result.tools = [
        {
          functionDeclarations: request.tools.map((tool) => ({
            name: tool.function.name,
            description: tool.function.description,
            parameters: tool.function.parameters,
          })),
        },
      ];
    }

    return result;
  }

  private transformResponse(data: GeminiResponse, request: LLMRequest): LLMResponse {
    const model = (request.model || this.config.model) as string;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;
    const pricing = pricingMap[model];
    const candidate = data.candidates?.[0];

    const content = candidate?.content?.parts
      ?.filter((p) => p.text)
      .map((p) => p.text)
      .join("") || "";

    const toolCalls = candidate?.content?.parts
      ?.filter((p) => p.functionCall)
      .map((p) => ({
        id: `tool_${Date.now()}`,
        type: "function" as const,
        function: {
          name: p.functionCall!.name,
          arguments: JSON.stringify(p.functionCall!.args || {}),
        },
      }));

    const usage = data.usageMetadata || {
      promptTokenCount: this.estimateTokens(JSON.stringify(request.messages)),
      candidatesTokenCount: this.estimateTokens(content),
      totalTokenCount: 0,
    };

    const promptTokens = usage.promptTokenCount;
    const completionTokens = usage.candidatesTokenCount;

    const promptCost = pricing ? (promptTokens / 1000) * pricing.promptCostPer1k : 0;
    const completionCost = pricing ? (completionTokens / 1000) * pricing.completionCostPer1k : 0;

    return {
      id: `gemini-${Date.now()}`,
      model: model as LLMModel,
      provider: "google",
      content,
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: usage.totalTokenCount || promptTokens + completionTokens,
      },
      cost: {
        promptCost,
        completionCost,
        totalCost: promptCost + completionCost,
        currency: "USD",
      },
      finishReason:
        candidate?.finishReason === "MAX_TOKENS"
          ? "length"
          : candidate?.finishReason === "SAFETY"
            ? "content_filter"
            : "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError, RateLimitError, AuthenticationError } = await import(
      "../types.js"
    );

    if (response.status === 429) {
      throw new RateLimitError(`Rate limited: ${body}`, "google");
    }

    if (response.status === 400 && body.includes("API key not valid")) {
      throw new AuthenticationError(`Authentication failed: ${body}`, "google");
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "google",
      response.status,
      response.status >= 500
    );
  }
}
