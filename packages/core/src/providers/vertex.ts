/**
 * Google Vertex AI provider implementation
 * Direct API connection using GCP service account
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

// Vertex AI model IDs
const VERTEX_MODELS = {
  "gemini-2.0-flash": {
    name: "Gemini 2.0 Flash",
    description: "Fastest Gemini model with multimodal capabilities",
    contextLength: 1048576,
    maxOutputTokens: 8192,
  },
  "gemini-1.5-pro": {
    name: "Gemini 1.5 Pro",
    description: "Advanced Gemini model for complex tasks",
    contextLength: 2097152,
    maxOutputTokens: 8192,
  },
  "gemini-1.5-flash": {
    name: "Gemini 1.5 Flash",
    description: "Fast and efficient Gemini model",
    contextLength: 1048576,
    maxOutputTokens: 8192,
  },
  "gemini-1.0-pro": {
    name: "Gemini 1.0 Pro",
    description: "First generation Gemini model",
    contextLength: 32768,
    maxOutputTokens: 2048,
  },
};

interface VertexContent {
  role: "user" | "model";
  parts: Array<{ text: string } | { inline_data?: { mime_type: string; data: string } }>;
}

interface VertexRequest {
  contents: VertexContent[];
  system_instruction?: { parts: Array<{ text: string }> };
  generation_config?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    max_output_tokens?: number;
    stop_sequences?: string[];
  };
  safety_settings?: Array<{
    category: string;
    threshold: string;
  }>;
}

interface VertexResponse {
  candidates: Array<{
    content: {
      role: string;
      parts: Array<{ text: string }>;
    };
    finishReason: string;
    safetyRatings: Array<{ category: string; probability: string }>;
  }>;
  usageMetadata: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
  modelVersion: string;
}

export class VertexProvider extends BaseProvider {
  readonly name: LLMProvider = "vertex";

  readonly capabilities = {
    supportedModels: Object.keys(VERTEX_MODELS) as LLMModel[],
    maxContextLength: Object.fromEntries(
      Object.entries(VERTEX_MODELS).map(([k, v]) => [k, v.contextLength])
    ),
    maxOutputTokens: Object.fromEntries(
      Object.entries(VERTEX_MODELS).map(([k, v]) => [k, v.maxOutputTokens])
    ),
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: true,
    supportsAudio: true,
    pricing: {
      "gemini-2.0-flash": {
        promptCostPer1k: 0.000075,
        completionCostPer1k: 0.0003,
        currency: "USD",
      },
      "gemini-1.5-pro": {
        promptCostPer1k: 0.00125,
        completionCostPer1k: 0.005,
        currency: "USD",
      },
      "gemini-1.5-flash": {
        promptCostPer1k: 0.000075,
        completionCostPer1k: 0.0003,
        currency: "USD",
      },
      "gemini-1.0-pro": {
        promptCostPer1k: 0.0005,
        completionCostPer1k: 0.0015,
        currency: "USD",
      },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private projectId: string = "";
  private location: string = "us-central1";
  private accessToken: string = "";
  private apiKey: string = "";
  private useApiKey: boolean = false;

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    // GCP configuration
    this.projectId = this.config.providerOptions?.projectId as string ||
      process.env.GOOGLE_CLOUD_PROJECT || "";
    this.location = this.config.providerOptions?.location as string ||
      process.env.GOOGLE_CLOUD_LOCATION ||
      "us-central1";

    // Support both API key and service account authentication
    this.apiKey = this.config.apiKey ||
      this.config.providerOptions?.apiKey as string ||
      process.env.GOOGLE_API_KEY || "";
    this.useApiKey = !!this.apiKey;

    if (!this.useApiKey) {
      // Try to get access token from gcloud or metadata service
      this.accessToken = await this.getAccessToken();
    }

    if (!this.projectId) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError(
        "Google Cloud Project ID required (set GOOGLE_CLOUD_PROJECT)",
        "vertex"
      );
    }

    if (!this.useApiKey && !this.accessToken) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError(
        "GCP authentication required (apiKey, GOOGLE_APPLICATION_CREDENTIALS, or gcloud auth)",
        "vertex"
      );
    }
  }

  private async getAccessToken(): Promise<string> {
    // Try metadata service (when running on GCP)
    try {
      const response = await fetch(
        "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
        { headers: { "Metadata-Flavor": "Google" }, timeout: 5000 } as RequestInit
      );
      if (response.ok) {
        const data = await response.json();
        return data.access_token;
      }
    } catch {
      // Not running on GCP or metadata unavailable
    }

    // Try gcloud CLI
    try {
      const { execSync } = await import("child_process");
      return execSync("gcloud auth print-access-token", { encoding: "utf-8" }).trim();
    } catch {
      // gcloud not available or not authenticated
    }

    return "";
  }

  private getBaseUrl(): string {
    if (this.useApiKey) {
      return `https://generativelanguage.googleapis.com/v1beta`;
    }
    return `https://${this.location}-aiplatform.googleapis.com/v1`;
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (this.useApiKey) {
      // API key auth uses query params, not headers
    } else {
      headers["Authorization"] = `Bearer ${this.accessToken}`;
    }

    return headers;
  }

  private getUrl(model: string, stream = false): string {
    const baseUrl = this.getBaseUrl();

    if (this.useApiKey) {
      const path = stream ? "streamGenerateContent" : "generateContent";
      return `${baseUrl}/models/${model}:${path}?key=${this.apiKey}`;
    }

    const path = stream ? "streamGenerateContent" : "generateContent";
    return `${baseUrl}/projects/${this.projectId}/locations/${this.location}/publishers/google/models/${model}:${path}`;
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const modelId = request.model || this.config.model || "gemini-1.5-flash";
    const vertexRequest = this.buildRequest(request);

    const url = this.getUrl(modelId);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeout || 60000);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(vertexRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as VertexResponse;
      return this.transformResponse(data, modelId);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
    const modelId = request.model || this.config.model || "gemini-1.5-flash";
    const vertexRequest = this.buildRequest(request);

    const url = this.getUrl(modelId, true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), (this.config.timeout || 60000) * 2);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(vertexRequest),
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

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n").filter((l) => l.trim());

          for (const line of lines) {
            try {
              const data = JSON.parse(line);
              if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
                yield {
                  type: "content",
                  delta: { content: data.candidates[0].content.parts[0].text },
                };
              }
            } catch {
              // Ignore malformed events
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
      const modelId = "gemini-1.5-flash";
      const url = this.getUrl(modelId);
      const request = this.buildRequest({
        messages: [{ role: "user", content: "Hi" }],
        maxTokens: 1,
      });

      const response = await fetch(url, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(request),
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
    const info = VERTEX_MODELS[model as keyof typeof VERTEX_MODELS] || {
      name: model,
      description: "Vertex AI model",
      contextLength: 32768,
      maxOutputTokens: 2048,
    };

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: info.contextLength,
      maxOutputTokens: info.maxOutputTokens,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
        this.capabilities.supportsVision && "vision",
        this.capabilities.supportsAudio && "audio",
      ].filter(Boolean) as string[],
      pricing: (this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>)[model],
    };
  }

  private buildRequest(request: LLMRequest): VertexRequest {
    const systemMessage = request.messages.find((m) => m.role === "system");
    const otherMessages = request.messages.filter((m) => m.role !== "system");

    const contents: VertexContent[] = otherMessages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content) }],
    }));

    const result: VertexRequest = { contents };

    if (systemMessage) {
      result.system_instruction = {
        parts: [{ text: typeof systemMessage.content === "string" ? systemMessage.content : JSON.stringify(systemMessage.content) }],
      };
    }

    const generationConfig: NonNullable<VertexRequest["generation_config"]> = {};

    if (request.temperature !== undefined) {
      generationConfig.temperature = request.temperature;
    }

    if (request.topP !== undefined) {
      generationConfig.top_p = request.topP;
    }

    if (request.topK !== undefined) {
      generationConfig.top_k = request.topK;
    }

    if (request.maxTokens !== undefined) {
      generationConfig.max_output_tokens = request.maxTokens;
    }

    if (request.stopSequences) {
      generationConfig.stop_sequences = request.stopSequences;
    }

    if (Object.keys(generationConfig).length > 0) {
      result.generation_config = generationConfig;
    }

    // Default safety settings to allow most content
    result.safety_settings = [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
    ];

    return result;
  }

  private transformResponse(data: VertexResponse, modelId: string): LLMResponse {
    const candidate = data.candidates?.[0];
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;
    const pricing = pricingMap[modelId];

    const content = candidate?.content?.parts?.map((p) => p.text).join("") || "";

    const promptCost = pricing
      ? ((data.usageMetadata?.promptTokenCount || 0) / 1000) * pricing.promptCostPer1k
      : 0;
    const completionCost = pricing
      ? ((data.usageMetadata?.candidatesTokenCount || 0) / 1000) * pricing.completionCostPer1k
      : 0;

    return {
      id: `vertex-${Date.now()}`,
      model: modelId as LLMModel,
      provider: "vertex",
      content,
      usage: {
        promptTokens: data.usageMetadata?.promptTokenCount || 0,
        completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
        totalTokens: data.usageMetadata?.totalTokenCount || 0,
      },
      cost: {
        promptCost,
        completionCost,
        totalCost: promptCost + completionCost,
        currency: "USD",
      },
      finishReason: candidate?.finishReason === "MAX_TOKENS" ? "length" : "stop",
    };
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError, RateLimitError, AuthenticationError } = await import("../types.js");

    if (response.status === 429) {
      throw new RateLimitError(`Rate limited: ${body}`, "vertex");
    }

    if (response.status === 401 || response.status === 403) {
      throw new AuthenticationError(`Authentication failed: ${body}`, "vertex");
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "vertex",
      response.status,
      response.status >= 500
    );
  }
}
