/**
 * AWS Bedrock provider implementation
 * Direct API connection using AWS Signature V4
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

// AWS Bedrock model IDs
const BEDROCK_MODELS = {
  "anthropic.claude-3-5-sonnet-20241022-v2:0": {
    name: "Claude 3.5 Sonnet",
    description: "Most capable Claude model on Bedrock",
    contextLength: 200000,
    maxOutputTokens: 8192,
  },
  "anthropic.claude-3-opus-20240229-v1:0": {
    name: "Claude 3 Opus",
    description: "Powerful Claude model on Bedrock",
    contextLength: 200000,
    maxOutputTokens: 4096,
  },
  "anthropic.claude-3-sonnet-20240229-v1:0": {
    name: "Claude 3 Sonnet",
    description: "Balanced Claude model on Bedrock",
    contextLength: 200000,
    maxOutputTokens: 4096,
  },
  "anthropic.claude-3-haiku-20240307-v1:0": {
    name: "Claude 3 Haiku",
    description: "Fastest Claude model on Bedrock",
    contextLength: 200000,
    maxOutputTokens: 4096,
  },
  "amazon.titan-text-express-v1": {
    name: "Titan Text Express",
    description: "Amazon Titan model",
    contextLength: 8192,
    maxOutputTokens: 4096,
  },
  "amazon.titan-text-lite-v1": {
    name: "Titan Text Lite",
    description: "Lightweight Amazon Titan model",
    contextLength: 4096,
    maxOutputTokens: 4096,
  },
  "meta.llama3-70b-instruct-v1:0": {
    name: "Llama 3 70B",
    description: "Meta Llama 3 70B on Bedrock",
    contextLength: 8192,
    maxOutputTokens: 4096,
  },
  "meta.llama3-8b-instruct-v1:0": {
    name: "Llama 3 8B",
    description: "Meta Llama 3 8B on Bedrock",
    contextLength: 8192,
    maxOutputTokens: 4096,
  },
  "mistral.mistral-large-2402-v1:0": {
    name: "Mistral Large",
    description: "Mistral Large on Bedrock",
    contextLength: 32000,
    maxOutputTokens: 4096,
  },
  "mistral.mixtral-8x7b-instruct-v0:1": {
    name: "Mixtral 8x7B",
    description: "Mixtral 8x7B on Bedrock",
    contextLength: 32000,
    maxOutputTokens: 4096,
  },
};

interface BedrockMessage {
  role: "user" | "assistant";
  content: Array<{ type: "text"; text: string }>;
}

interface BedrockRequest {
  anthropic_version: string;
  max_tokens: number;
  messages: BedrockMessage[];
  system?: string;
  temperature?: number;
  top_p?: number;
  stop_sequences?: string[];
}

interface BedrockResponse {
  id: string;
  type: "message";
  role: "assistant";
  content: Array<{ type: "text"; text: string }>;
  model: string;
  stop_reason: "end_turn" | "max_tokens" | "stop_sequence";
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

export class BedrockProvider extends BaseProvider {
  readonly name: LLMProvider = "bedrock";

  readonly capabilities = {
    supportedModels: Object.keys(BEDROCK_MODELS) as LLMModel[],
    maxContextLength: Object.fromEntries(
      Object.entries(BEDROCK_MODELS).map(([k, v]) => [k, v.contextLength])
    ),
    maxOutputTokens: Object.fromEntries(
      Object.entries(BEDROCK_MODELS).map(([k, v]) => [k, v.maxOutputTokens])
    ),
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: true,
    supportsAudio: false,
    pricing: {
      "anthropic.claude-3-5-sonnet-20241022-v2:0": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "anthropic.claude-3-opus-20240229-v1:0": {
        promptCostPer1k: 0.015,
        completionCostPer1k: 0.075,
        currency: "USD",
      },
      "anthropic.claude-3-sonnet-20240229-v1:0": {
        promptCostPer1k: 0.003,
        completionCostPer1k: 0.015,
        currency: "USD",
      },
      "anthropic.claude-3-haiku-20240307-v1:0": {
        promptCostPer1k: 0.00025,
        completionCostPer1k: 0.00125,
        currency: "USD",
      },
      "amazon.titan-text-express-v1": {
        promptCostPer1k: 0.0008,
        completionCostPer1k: 0.0016,
        currency: "USD",
      },
      "amazon.titan-text-lite-v1": {
        promptCostPer1k: 0.0003,
        completionCostPer1k: 0.0006,
        currency: "USD",
      },
      "meta.llama3-70b-instruct-v1:0": {
        promptCostPer1k: 0.00265,
        completionCostPer1k: 0.0035,
        currency: "USD",
      },
      "meta.llama3-8b-instruct-v1:0": {
        promptCostPer1k: 0.0003,
        completionCostPer1k: 0.0006,
        currency: "USD",
      },
      "mistral.mistral-large-2402-v1:0": {
        promptCostPer1k: 0.004,
        completionCostPer1k: 0.012,
        currency: "USD",
      },
      "mistral.mixtral-8x7b-instruct-v0:1": {
        promptCostPer1k: 0.0004,
        completionCostPer1k: 0.0006,
        currency: "USD",
      },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private region: string = "us-east-1";
  private accessKeyId: string = "";
  private secretAccessKey: string = "";
  private sessionToken?: string;

  constructor(options: BaseProviderOptions) {
    super(options);
  }

  protected async doInitialize(): Promise<void> {
    // AWS credentials can come from config or environment
    this.accessKeyId = this.config.providerOptions?.accessKeyId as string ||
      process.env.AWS_ACCESS_KEY_ID || "";
    this.secretAccessKey = this.config.providerOptions?.secretAccessKey as string ||
      process.env.AWS_SECRET_ACCESS_KEY || "";
    this.sessionToken = this.config.providerOptions?.sessionToken as string ||
      process.env.AWS_SESSION_TOKEN;
    this.region = this.config.providerOptions?.region as string ||
      process.env.AWS_REGION ||
      process.env.AWS_DEFAULT_REGION ||
      "us-east-1";

    if (!this.accessKeyId || !this.secretAccessKey) {
      const { AuthenticationError } = await import("../types.js");
      throw new AuthenticationError(
        "AWS credentials required (accessKeyId and secretAccessKey)",
        "bedrock"
      );
    }
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    const modelId = request.model || this.config.model || "anthropic.claude-3-5-sonnet-20241022-v2:0";
    const bedrockRequest = this.buildRequest(request);

    const url = `https://bedrock-runtime.${this.region}.amazonaws.com/model/${encodeURIComponent(modelId)}/invoke`;
    const headers = await this.signRequest(url, "POST", bedrockRequest);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeout || 60000);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(bedrockRequest),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = (await response.json()) as BedrockResponse;
      return this.transformResponse(data, modelId);
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  protected async *doStreamComplete(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
    const modelId = request.model || this.config.model || "anthropic.claude-3-5-sonnet-20241022-v2:0";
    const bedrockRequest = this.buildRequest(request, true);

    const url = `https://bedrock-runtime.${this.region}.amazonaws.com/model/${encodeURIComponent(modelId)}/invoke-with-response-stream`;
    const headers = await this.signRequest(url, "POST", bedrockRequest);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), (this.config.timeout || 60000) * 2);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(bedrockRequest),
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
          // Parse event stream format
          const lines = chunk.split("\n");
          for (const line of lines) {
            if (line.startsWith("{") && line.includes("bytes")) {
              try {
                const event = JSON.parse(line);
                if (event.bytes) {
                  const decoded = JSON.parse(Buffer.from(event.bytes, "base64").toString());
                  if (decoded.type === "content_block_delta" && decoded.delta?.text) {
                    yield {
                      type: "content",
                      delta: { content: decoded.delta.text },
                    };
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
      const modelId = "anthropic.claude-3-haiku-20240307-v1:0";
      const url = `https://bedrock-runtime.${this.region}.amazonaws.com/model/${encodeURIComponent(modelId)}/invoke`;
      const request = this.buildRequest({
        messages: [{ role: "user", content: "Hi" }],
        maxTokens: 1,
      });
      const headers = await this.signRequest(url, "POST", request);

      const response = await fetch(url, {
        method: "POST",
        headers,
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
    const info = BEDROCK_MODELS[model as keyof typeof BEDROCK_MODELS] || {
      name: model,
      description: "Bedrock model",
      contextLength: 4096,
      maxOutputTokens: 4096,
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
      ].filter(Boolean) as string[],
      pricing: (this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>)[model],
    };
  }

  private buildRequest(request: LLMRequest, stream = false): BedrockRequest {
    const systemMessage = request.messages.find((m) => m.role === "system");
    const otherMessages = request.messages.filter((m) => m.role !== "system");

    const messages: BedrockMessage[] = otherMessages.map((msg) => ({
      role: msg.role as "user" | "assistant",
      content: [{ type: "text", text: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content) }],
    }));

    const result: BedrockRequest = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: request.maxTokens || this.config.maxTokens || 4096,
      messages,
    };

    if (systemMessage) {
      result.system = typeof systemMessage.content === "string"
        ? systemMessage.content
        : JSON.stringify(systemMessage.content);
    }

    if (request.temperature !== undefined) {
      result.temperature = request.temperature;
    }

    if (request.topP !== undefined) {
      result.top_p = request.topP;
    }

    if (request.stopSequences) {
      result.stop_sequences = request.stopSequences;
    }

    return result;
  }

  private transformResponse(data: BedrockResponse, modelId: string): LLMResponse {
    const pricing = this.capabilities.pricing[modelId as keyof typeof this.capabilities.pricing];

    const promptCost = pricing
      ? (data.usage.input_tokens / 1000) * pricing.promptCostPer1k
      : 0;
    const completionCost = pricing
      ? (data.usage.output_tokens / 1000) * pricing.completionCostPer1k
      : 0;

    return {
      id: data.id,
      model: modelId as LLMModel,
      provider: "bedrock",
      content: data.content.map((c) => c.text).join(""),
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
      finishReason: data.stop_reason === "max_tokens" ? "length" : "stop",
    };
  }

  private async signRequest(url: string, method: string, body: unknown): Promise<Record<string, string>> {
    // Simplified AWS Signature V4 implementation
    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
    const timeStamp = now.toISOString().replace(/[-:]|[.]\d{3}/g, "").slice(0, 15) + "Z";

    const host = new URL(url).host;
    const service = "bedrock";

    // Create canonical request
    const payloadHash = await this.hashSha256(JSON.stringify(body));
    const canonicalHeaders = `host:${host}\nx-amz-date:${timeStamp}\n`;
    const signedHeaders = "host;x-amz-date";
    const canonicalRequest = [
      method,
      new URL(url).pathname,
      new URL(url).search.slice(1),
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    // Create string to sign
    const credentialScope = `${dateStamp}/${this.region}/${service}/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      timeStamp,
      credentialScope,
      await this.hashSha256(canonicalRequest),
    ].join("\n");

    // Calculate signature
    const signingKey = await this.getSigningKey(dateStamp, this.region, service);
    const signature = await this.hmacSha256Hex(signingKey, stringToSign);

    // Create authorization header
    const authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const headers: Record<string, string> = {
      "Host": host,
      "X-Amz-Date": timeStamp,
      "Authorization": authorization,
      "Content-Type": "application/json",
    };

    if (this.sessionToken) {
      headers["X-Amz-Security-Token"] = this.sessionToken;
    }

    return headers;
  }

  private async hashSha256(message: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(message);
    const hashBuffer = await crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  private async hmacSha256(key: ArrayBuffer, message: string): Promise<ArrayBuffer> {
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      key,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  }

  private async hmacSha256Hex(key: ArrayBuffer, message: string): Promise<string> {
    const result = await this.hmacSha256(key, message);
    const array = Array.from(new Uint8Array(result));
    return array.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  private async getSigningKey(dateStamp: string, region: string, service: string): Promise<ArrayBuffer> {
    const encoder = new TextEncoder();
    const kDate = await this.hmacSha256(encoder.encode(`AWS4${this.secretAccessKey}`).buffer as ArrayBuffer, dateStamp);
    const kRegion = await this.hmacSha256(kDate, region);
    const kService = await this.hmacSha256(kRegion, service);
    const kSigning = await this.hmacSha256(kService, "aws4_request");
    return kSigning;
  }

  private async handleErrorResponse(response: Response): Promise<void> {
    const body = await response.text();
    const { LLMProviderError, RateLimitError, AuthenticationError } = await import("../types.js");

    if (response.status === 429) {
      throw new RateLimitError(`Rate limited: ${body}`, "bedrock");
    }

    if (response.status === 401 || response.status === 403) {
      throw new AuthenticationError(`Authentication failed: ${body}`, "bedrock");
    }

    throw new LLMProviderError(
      `API error ${response.status}: ${body}`,
      `HTTP_${response.status}`,
      "bedrock",
      response.status,
      response.status >= 500
    );
  }
}
