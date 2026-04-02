/**
 * CLI Provider - Connects to LLMs via CLI stdio using JSON-RPC
 * Supports tools like 'claude', 'codex' that expose LLM capabilities over stdio
 */

import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { BaseProvider, type BaseProviderOptions } from "../base-provider.js";
import type {
  LLMProvider,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  HealthCheckResult,
  LLMModel,
  LLMMessage,
  LLMTool,
  LLMToolCall,
} from "../types.js";
import { LLMProviderError } from "../types.js";

export interface CLIProviderConfig {
  provider: "cli";
  cliCommand: string; // e.g., 'claude', 'codex'
  cliArgs?: string[]; // e.g., ['--json-rpc']
  workingDirectory?: string;
  env?: Record<string, string>;
  startupTimeoutMs?: number;
  responseTimeoutMs?: number;
  // BaseProvider options
  apiKey?: string;
  apiUrl?: string;
  model?: LLMModel;
  timeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
}

interface JSONRPCRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: unknown;
}

interface JSONRPCResponse {
  jsonrpc: "2.0";
  id: string | number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
  timeout?: ReturnType<typeof setTimeout>;
}

function createDeferred<T>(timeoutMs?: number, onTimeout?: () => void): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  const deferred: Deferred<T> = { promise, resolve, reject };

  if (timeoutMs && timeoutMs > 0) {
    deferred.timeout = setTimeout(() => {
      onTimeout?.();
      reject(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  }

  return deferred;
}

export class CLIProvider extends BaseProvider {
  readonly name: LLMProvider = "cli";

  readonly capabilities = {
    supportedModels: [
      "claude-3-5-sonnet-20241022",
      "claude-3-5-sonnet-latest",
      "claude-3-opus-20240229",
      "claude-3-sonnet-20240229",
      "claude-3-haiku-20240307",
      "gpt-4o",
      "gpt-4o-mini",
      "gpt-4-turbo",
      "codex",
    ] as LLMModel[],
    maxContextLength: {
      "claude-3-5-sonnet-20241022": 200000,
      "claude-3-5-sonnet-latest": 200000,
      "claude-3-opus-20240229": 200000,
      "claude-3-sonnet-20240229": 200000,
      "claude-3-haiku-20240307": 200000,
      "gpt-4o": 128000,
      "gpt-4o-mini": 128000,
      "gpt-4-turbo": 128000,
      codex: 128000,
    } as Record<string, number>,
    maxOutputTokens: {
      "claude-3-5-sonnet-20241022": 8192,
      "claude-3-5-sonnet-latest": 8192,
      "claude-3-opus-20240229": 4096,
      "claude-3-sonnet-20240229": 4096,
      "claude-3-haiku-20240307": 4096,
      "gpt-4o": 4096,
      "gpt-4o-mini": 4096,
      "gpt-4-turbo": 4096,
      codex: 4096,
    } as Record<string, number>,
    supportsStreaming: true,
    supportsToolCalling: true,
    supportsSystemMessages: true,
    supportsVision: true,
    supportsAudio: false,
    pricing: {
      "claude-3-5-sonnet-20241022": { promptCostPer1k: 3, completionCostPer1k: 15, currency: "USD" },
      "claude-3-5-sonnet-latest": { promptCostPer1k: 3, completionCostPer1k: 15, currency: "USD" },
      "claude-3-opus-20240229": { promptCostPer1k: 15, completionCostPer1k: 75, currency: "USD" },
      "claude-3-sonnet-20240229": { promptCostPer1k: 3, completionCostPer1k: 15, currency: "USD" },
      "claude-3-haiku-20240307": { promptCostPer1k: 0.25, completionCostPer1k: 1.25, currency: "USD" },
      "gpt-4o": { promptCostPer1k: 5, completionCostPer1k: 15, currency: "USD" },
      "gpt-4o-mini": { promptCostPer1k: 0.15, completionCostPer1k: 0.6, currency: "USD" },
      "gpt-4-turbo": { promptCostPer1k: 10, completionCostPer1k: 30, currency: "USD" },
      codex: { promptCostPer1k: 0, completionCostPer1k: 0, currency: "USD" },
    } as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>,
  };

  private process: ChildProcess | null = null;
  private cliConfig: CLIProviderConfig;
  private messageId = 0;
  private pendingResponses = new Map<string | number, Deferred<unknown>>();
  private buffer = "";
  private connected = false;
  private autoRestart = true;
  private restartAttempts = 0;
  private maxRestartAttempts = 3;
  private eventEmitter = new EventEmitter();

  constructor(config: CLIProviderConfig) {
    super({ config } as BaseProviderOptions);
    this.cliConfig = config;
  }

  // Required abstract implementations
  protected async doInitialize(): Promise<void> {
    // 1. Verify CLI is installed
    await this.verifyCLI();

    // 2. Spawn process with cliArgs
    await this.spawnCLI();

    // 3. Set up message handlers
    this.setupMessageHandlers();

    // 4. Wait for ready signal or timeout
    const startupTimeout = this.cliConfig.startupTimeoutMs || 30000;

    try {
      await this.waitForReady(startupTimeout);
      this.connected = true;
      this.restartAttempts = 0;
      this.logger.info(`CLI provider initialized: ${this.cliConfig.cliCommand}`);
    } catch (error) {
      this.destroy();
      throw new LLMProviderError(
        `CLI provider failed to initialize: ${error}`,
        "INIT_FAILED",
        "cli",
        undefined,
        true
      );
    }
  }

  protected async doComplete(request: LLMRequest): Promise<LLMResponse> {
    if (!this.process || !this.connected) {
      if (this.autoRestart && this.restartAttempts < this.maxRestartAttempts) {
        await this.restart();
      } else {
        throw new ProviderUnavailableError();
      }
    }

    const method = "chat/completions";
    const params = this.buildRequestParams(request, false);

    const response = await this.sendRequest(method, params);
    return this.transformResponse(response, request);
  }

  protected async *doStreamComplete(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
    if (!this.process || !this.connected) {
      if (this.autoRestart && this.restartAttempts < this.maxRestartAttempts) {
        await this.restart();
      } else {
        throw new ProviderUnavailableError();
      }
    }

    const method = "chat/completions";
    const params = this.buildRequestParams(request, true);

    // Set up a listener for streaming events
    const streamDeferred = createDeferred<void>();
    const chunks: LLMStreamEvent[] = [];
    let done = false;

    const onChunk = (chunk: LLMStreamEvent) => {
      chunks.push(chunk);
      if (chunk.type === "done" || chunk.type === "error") {
        done = true;
        streamDeferred.resolve();
      }
    };

    this.eventEmitter.on("stream_chunk", onChunk);

    try {
      // Send the streaming request
      const streamId = this.generateMessageId();
      const jsonRpcRequest: JSONRPCRequest = {
        jsonrpc: "2.0",
        id: streamId,
        method,
        params: { ...(params as Record<string, unknown>), stream: true, streamId },
      };

      this.sendRawRequest(jsonRpcRequest);

      // Wait for stream to complete while yielding chunks
      while (!done) {
        // Yield any available chunks
        while (chunks.length > 0) {
          const chunk = chunks.shift()!;
          yield chunk;
        }

        // Small delay to prevent busy waiting
        if (!done) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      }

      // Yield any remaining chunks
      while (chunks.length > 0) {
        yield chunks.shift()!;
      }
    } finally {
      this.eventEmitter.off("stream_chunk", onChunk);
    }
  }

  protected async doHealthCheck(): Promise<HealthCheckResult> {
    const startTime = Date.now();

    if (!this.process || !this.connected) {
      return {
        healthy: false,
        latency: Date.now() - startTime,
        error: "CLI process not connected",
        timestamp: new Date(),
      };
    }

    try {
      await this.sendRequest("ping", {});
      return {
        healthy: true,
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

  // Additional required methods
  async listModels(): Promise<string[]> {
    try {
      const response = await this.sendRequest("models/list", {});
      if (Array.isArray(response)) {
        return response.map((m: { id?: string; model?: string }) => m.id || m.model || "").filter(Boolean);
      }
      return this.capabilities.supportedModels;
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
      "claude-3-5-sonnet-20241022": {
        name: "Claude 3.5 Sonnet",
        description: "Anthropic's Claude 3.5 Sonnet via CLI",
      },
      "claude-3-5-sonnet-latest": {
        name: "Claude 3.5 Sonnet (Latest)",
        description: "Latest Claude 3.5 Sonnet via CLI",
      },
      "claude-3-opus-20240229": {
        name: "Claude 3 Opus",
        description: "Anthropic's most capable model via CLI",
      },
      "claude-3-sonnet-20240229": {
        name: "Claude 3 Sonnet",
        description: "Balanced Claude 3 model via CLI",
      },
      "claude-3-haiku-20240307": {
        name: "Claude 3 Haiku",
        description: "Fast Claude 3 model via CLI",
      },
      "gpt-4o": {
        name: "GPT-4o",
        description: "OpenAI's GPT-4o via CLI",
      },
      "gpt-4o-mini": {
        name: "GPT-4o Mini",
        description: "Efficient GPT-4o via CLI",
      },
      "gpt-4-turbo": {
        name: "GPT-4 Turbo",
        description: "GPT-4 Turbo via CLI",
      },
      codex: {
        name: "Codex",
        description: "OpenAI's Codex model via CLI",
      },
    };

    const info = modelInfo[model] || { name: model, description: "CLI model" };
    const maxContextLengths = this.capabilities.maxContextLength as Record<string, number>;
    const maxOutputTokensMap = this.capabilities.maxOutputTokens as Record<string, number>;
    const pricingMap = this.capabilities.pricing as Record<string, { promptCostPer1k: number; completionCostPer1k: number; currency: string }>;

    return {
      model,
      name: info.name,
      description: info.description,
      contextLength: maxContextLengths[model] ?? 128000,
      maxOutputTokens: maxOutputTokensMap[model] ?? 4096,
      supportedFeatures: [
        this.capabilities.supportsStreaming && "streaming",
        this.capabilities.supportsToolCalling && "tool-calling",
        this.capabilities.supportsSystemMessages && "system-messages",
        this.capabilities.supportsVision && "vision",
      ].filter(Boolean) as string[],
      pricing: pricingMap[model],
    };
  }

  // Cleanup
  destroy(): void {
    this.autoRestart = false;
    this.connected = false;

    // Reject all pending responses
    for (const [id, deferred] of Array.from(this.pendingResponses.entries())) {
      if (deferred.timeout) {
        clearTimeout(deferred.timeout);
      }
      deferred.reject(new Error("Provider destroyed"));
    }
    this.pendingResponses.clear();

    // Kill process
    if (this.process) {
      this.process.kill("SIGTERM");
      this.process = null;
    }

    this.eventEmitter.removeAllListeners();
    super.destroy();
  }

  // Helpers
  private async verifyCLI(): Promise<void> {
    return new Promise((resolve, reject) => {
      const checkProcess = spawn("which", [this.cliConfig.cliCommand], {
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      checkProcess.stdout?.on("data", (data: Buffer) => {
        stdout += data.toString();
      });

      checkProcess.stderr?.on("data", (data: Buffer) => {
        stderr += data.toString();
      });

      checkProcess.on("close", (code) => {
        if (code === 0 && stdout.trim()) {
          resolve();
        } else {
          reject(new Error(`CLI command '${this.cliConfig.cliCommand}' not found in PATH`));
        }
      });

      checkProcess.on("error", (error) => {
        reject(new Error(`Failed to verify CLI: ${error.message}`));
      });

      // Timeout for Windows where 'which' might not exist
      setTimeout(() => {
        checkProcess.kill();
        // On Windows, just try to spawn it directly
        resolve();
      }, 5000);
    });
  }

  private spawnCLI(): Promise<void> {
    return new Promise((resolve, reject) => {
      const args = this.cliConfig.cliArgs || [];

      this.process = spawn(this.cliConfig.cliCommand, args, {
        env: { ...process.env, ...this.cliConfig.env },
        cwd: this.cliConfig.workingDirectory,
        stdio: ["pipe", "pipe", "pipe"],
      });

      // Handle stdout for JSON-RPC responses
      this.process.stdout?.on("data", (data: Buffer) => {
        this.handleMessage(data.toString("utf8"));
      });

      // Handle stderr for logging
      this.process.stderr?.on("data", (data: Buffer) => {
        const stderr = data.toString("utf8");
        this.logger.warn(`CLI stderr: ${stderr}`);
        this.emit("stderr", stderr);
      });

      // Handle process exit
      this.process.on("exit", (code) => {
        this.setConnected(false);
        if (code !== 0 && code !== null) {
          this.logger.error(`CLI process exited with code ${code}`);
          this.handleError(new Error(`Process exited with code ${code}`));

          // Auto-restart if enabled
          if (this.autoRestart && this.restartAttempts < this.maxRestartAttempts) {
            this.logger.info("Attempting to restart CLI process...");
            this.restart().catch((err) => {
              this.logger.error("Failed to restart CLI process", err);
            });
          }
        }
      });

      this.process.on("error", (error) => {
        this.handleError(error);
        reject(error);
      });

      // Give process time to start
      setTimeout(() => {
        resolve();
      }, 500);
    });
  }

  private setupMessageHandlers(): void {
    // Handlers are set up in spawnCLI
  }

  private async waitForReady(timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Timeout waiting for CLI ready (${timeoutMs}ms)`));
      }, timeoutMs);

      // Try to ping the process
      const checkReady = async () => {
        try {
          await this.sendRequest("initialize", { client: "mroute", version: "1.0.0" });
          clearTimeout(timeout);
          resolve();
        } catch {
          // Retry after a short delay
          setTimeout(checkReady, 100);
        }
      };

      checkReady();
    });
  }

  private async restart(): Promise<void> {
    this.restartAttempts++;
    this.destroy();
    await this.doInitialize();
  }

  private generateMessageId(): string {
    return `${Date.now()}-${++this.messageId}`;
  }

  private sendRequest(method: string, params: unknown): Promise<unknown> {
    const id = this.generateMessageId();
    const deferred = createDeferred<unknown>(
      this.cliConfig.responseTimeoutMs || 60000,
      () => {
        this.pendingResponses.delete(id);
      }
    );

    this.pendingResponses.set(id, deferred);

    const request: JSONRPCRequest = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };

    this.sendRawRequest(request);

    return deferred.promise;
  }

  private sendRawRequest(request: JSONRPCRequest): void {
    if (!this.process?.stdin?.writable) {
      throw new Error("CLI process not writable");
    }

    const data = JSON.stringify(request);
    this.process.stdin.write(data + "\n");
  }

  private handleMessage(data: string): void {
    this.buffer += data;
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() || ""; // Keep incomplete line in buffer

    for (const line of lines) {
      if (line.trim()) {
        try {
          const message = JSON.parse(line) as JSONRPCResponse | LLMStreamEvent & { streamId?: string };

          // Check if it's a stream event
          if ("streamId" in message && message.streamId) {
            this.eventEmitter.emit("stream_chunk", message);
            continue;
          }

          // Handle JSON-RPC response
          if ("jsonrpc" in message && message.id !== undefined) {
            const deferred = this.pendingResponses.get(message.id);
            if (deferred) {
              if (deferred.timeout) {
                clearTimeout(deferred.timeout);
              }
              this.pendingResponses.delete(message.id);

              if (message.error) {
                deferred.reject(new Error(message.error.message));
              } else {
                deferred.resolve(message.result);
              }
            }
          }
        } catch (error) {
          this.logger.warn(`Failed to parse CLI message: ${line}`, { error });
          this.emit("parse_error", line, error);
        }
      }
    }
  }

  private handleError(error: Error): void {
    this.emit("error", { provider: this.name, error });

    // Reject all pending responses on fatal error
    for (const [id, deferred] of Array.from(this.pendingResponses.entries())) {
      if (deferred.timeout) {
        clearTimeout(deferred.timeout);
      }
      deferred.reject(error);
    }
    this.pendingResponses.clear();
  }

  private setConnected(value: boolean): void {
    this.connected = value;
    this.emit(value ? "connected" : "disconnected", { provider: this.name });
  }

  private buildRequestParams(request: LLMRequest, stream: boolean): unknown {
    const messages = request.messages.map((msg) => this.transformMessage(msg));

    const params: Record<string, unknown> = {
      model: request.model || this.config.model || "claude-3-5-sonnet-20241022",
      messages,
      stream,
    };

    if (request.temperature !== undefined) {
      params.temperature = request.temperature;
    }

    if (request.maxTokens !== undefined) {
      params.max_tokens = request.maxTokens;
    }

    if (request.topP !== undefined) {
      params.top_p = request.topP;
    }

    if (request.topK !== undefined) {
      params.top_k = request.topK;
    }

    if (request.frequencyPenalty !== undefined) {
      params.frequency_penalty = request.frequencyPenalty;
    }

    if (request.presencePenalty !== undefined) {
      params.presence_penalty = request.presencePenalty;
    }

    if (request.stopSequences) {
      params.stop = request.stopSequences;
    }

    if (request.tools && request.tools.length > 0) {
      params.tools = request.tools.map((tool) => this.transformTool(tool));
    }

    if (request.toolChoice) {
      params.tool_choice = request.toolChoice;
    }

    return params;
  }

  private transformMessage(msg: LLMMessage): unknown {
    const content = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);

    const result: Record<string, unknown> = {
      role: msg.role,
      content,
    };

    if (msg.name) {
      result.name = msg.name;
    }

    if (msg.toolCallId) {
      result.tool_call_id = msg.toolCallId;
    }

    if (msg.toolCalls) {
      result.tool_calls = msg.toolCalls.map((tc) => this.transformToolCall(tc));
    }

    return result;
  }

  private transformTool(tool: LLMTool): unknown {
    return {
      type: "function",
      function: {
        name: tool.function.name,
        description: tool.function.description,
        parameters: tool.function.parameters,
      },
    };
  }

  private transformToolCall(tc: LLMToolCall): unknown {
    return {
      id: tc.id,
      type: tc.type,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    };
  }

  private transformResponse(data: unknown, request: LLMRequest): LLMResponse {
    const response = data as {
      id?: string;
      model?: string;
      content?: string;
      message?: { content?: string; role?: string };
      choices?: Array<{ message?: { content?: string; role?: string; tool_calls?: unknown[] } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      tool_calls?: LLMToolCall[];
    };

    const model = (request.model || this.config.model || "cli") as LLMModel;
    const content = response.content ||
      response.message?.content ||
      response.choices?.[0]?.message?.content ||
      "";

    const promptTokens = response.usage?.prompt_tokens || this.estimateTokens(JSON.stringify(request.messages));
    const completionTokens = response.usage?.completion_tokens || this.estimateTokens(content);

    const toolCalls = response.tool_calls ||
      (response.choices?.[0]?.message as { tool_calls?: LLMToolCall[] })?.tool_calls;

    return {
      id: response.id || `cli-${Date.now()}`,
      model,
      provider: "cli",
      content,
      toolCalls: toolCalls?.length ? toolCalls : undefined,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: response.usage?.total_tokens || promptTokens + completionTokens,
      },
      cost: this.calculateCost(model, promptTokens, completionTokens),
      finishReason: "stop",
    };
  }

  private calculateCost(
    model: string,
    promptTokens: number,
    completionTokens: number
  ): LLMResponse["cost"] {
    const pricing = this.capabilities.pricing[model];
    if (!pricing) {
      return { promptCost: 0, completionCost: 0, totalCost: 0, currency: "USD" };
    }

    const promptCost = (promptTokens / 1000) * pricing.promptCostPer1k;
    const completionCost = (completionTokens / 1000) * pricing.completionCostPer1k;

    return {
      promptCost,
      completionCost,
      totalCost: promptCost + completionCost,
      currency: pricing.currency,
    };
  }
}

// Helper class for errors
class ProviderUnavailableError extends Error {
  constructor() {
    super("CLI provider is unavailable");
    this.name = "ProviderUnavailableError";
  }
}
