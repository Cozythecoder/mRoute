/**
 * E2B Sandbox Manager - E2B sandbox integration for secure code execution
 */

import type {
  FlowNexusConfig,
  SandboxConfig,
  SandboxInstance,
  CodeExecutionResult,
  SandboxTemplate,
  ApiResponse,
  PaginatedResponse,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl } from "../utils/http.js";

export class E2BSandboxManager extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private activeSandboxes: Map<string, SandboxInstance> = new Map();

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
  }

  /**
   * Create new E2B sandbox
   */
  async createSandbox(config: SandboxConfig): Promise<SandboxInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/sandboxes"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(config),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Failed to create sandbox");
    }

    const result: ApiResponse<SandboxInstance> = await response.json();
    const sandbox = result.data!;
    this.activeSandboxes.set(sandbox.id, sandbox);

    this.emit("sandbox:created", { sandbox });
    return sandbox;
  }

  /**
   * Get sandbox status
   */
  async getSandboxStatus(sandboxId: string): Promise<SandboxInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error(`Failed to get sandbox status: ${response.statusText}`);
    }

    const result: ApiResponse<SandboxInstance> = await response.json();
    this.activeSandboxes.set(sandboxId, result.data!);
    return result.data!;
  }

  /**
   * Execute code in sandbox
   */
  async executeCode(
    sandboxId: string,
    code: string,
    options?: {
      language?: string;
      captureOutput?: boolean;
      timeout?: number;
      workingDir?: string;
      envVars?: Record<string, string>;
    }
  ): Promise<CodeExecutionResult> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}/execute`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          code,
          language: options?.language,
          capture_output: options?.captureOutput ?? true,
          timeout: options?.timeout,
          working_dir: options?.workingDir,
          env_vars: options?.envVars,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Code execution failed");
    }

    const result: ApiResponse<CodeExecutionResult> = await response.json();
    this.emit("sandbox:execution", {
      sandboxId,
      result: result.data,
    });
    return result.data!;
  }

  /**
   * Execute command in sandbox
   */
  async executeCommand(
    sandboxId: string,
    command: string,
    options?: {
      timeout?: number;
      workingDir?: string;
      envVars?: Record<string, string>;
    }
  ): Promise<CodeExecutionResult> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}/command`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          command,
          timeout: options?.timeout,
          working_dir: options?.workingDir,
          env_vars: options?.envVars,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Command execution failed");
    }

    const result: ApiResponse<CodeExecutionResult> = await response.json();
    return result.data!;
  }

  /**
   * Upload file to sandbox
   */
  async uploadFile(
    sandboxId: string,
    filePath: string,
    content: string | Buffer
  ): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}/files`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          path: filePath,
          content:
            typeof content === "string"
              ? content
              : content.toString("base64"),
          encoding: typeof content === "string" ? "utf8" : "base64",
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to upload file");
    }

    this.emit("sandbox:fileUploaded", { sandboxId, filePath });
  }

  /**
   * Download file from sandbox
   */
  async downloadFile(
    sandboxId: string,
    filePath: string
  ): Promise<{ content: string; encoding: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/sandboxes/${sandboxId}/files`,
        { path: filePath }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to download file");
    }

    const result: ApiResponse<{ content: string; encoding: string }> =
      await response.json();
    return result.data!;
  }

  /**
   * Get sandbox logs
   */
  async getLogs(sandboxId: string, options?: { lines?: number }): Promise<string[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/sandboxes/${sandboxId}/logs`,
        { lines: options?.lines }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get logs");
    }

    const result: ApiResponse<string[]> = await response.json();
    return result.data || [];
  }

  /**
   * Stop sandbox
   */
  async stopSandbox(sandboxId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}/stop`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to stop sandbox");
    }

    this.emit("sandbox:stopped", { sandboxId });
  }

  /**
   * Start sandbox
   */
  async startSandbox(sandboxId: string): Promise<SandboxInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}/start`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to start sandbox");
    }

    const result: ApiResponse<SandboxInstance> = await response.json();
    this.activeSandboxes.set(sandboxId, result.data!);
    this.emit("sandbox:started", { sandbox: result.data });
    return result.data!;
  }

  /**
   * Delete sandbox
   */
  async deleteSandbox(sandboxId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}`),
      {
        method: "DELETE",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to delete sandbox");
    }

    this.activeSandboxes.delete(sandboxId);
    this.emit("sandbox:deleted", { sandboxId });
  }

  /**
   * List sandboxes
   */
  async listSandboxes(options?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<SandboxInstance[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/sandboxes", {
        status: options?.status,
        limit: options?.limit,
        offset: options?.offset,
      }),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to list sandboxes");
    }

    const result: PaginatedResponse<SandboxInstance> = await response.json();

    // Update cache
    for (const sandbox of result.data || []) {
      this.activeSandboxes.set(sandbox.id, sandbox);
    }

    return result.data || [];
  }

  /**
   * Configure existing sandbox
   */
  async configureSandbox(
    sandboxId: string,
    updates: Partial<SandboxConfig>
  ): Promise<SandboxInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}`),
      {
        method: "PATCH",
        headers: createAuthHeaders(token),
        body: JSON.stringify(updates),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to configure sandbox");
    }

    const result: ApiResponse<SandboxInstance> = await response.json();
    this.activeSandboxes.set(sandboxId, result.data!);
    this.emit("sandbox:configured", { sandbox: result.data });
    return result.data!;
  }

  /**
   * Clone sandbox
   */
  async cloneSandbox(sandboxId: string, newName?: string): Promise<SandboxInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/sandboxes/${sandboxId}/clone`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({ name: newName }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to clone sandbox");
    }

    const result: ApiResponse<SandboxInstance> = await response.json();
    this.activeSandboxes.set(result.data!.id, result.data!);
    this.emit("sandbox:cloned", {
      originalId: sandboxId,
      sandbox: result.data,
    });
    return result.data!;
  }

  /**
   * Install packages in sandbox
   */
  async installPackages(
    sandboxId: string,
    packages: string[],
    options?: {
      packageManager?: "npm" | "pip" | "yarn" | "pnpm";
      dev?: boolean;
    }
  ): Promise<CodeExecutionResult> {
    const pm = options?.packageManager || "npm";
    const devFlag = options?.dev ? " --save-dev" : "";

    let command: string;
    switch (pm) {
      case "pip":
        command = `pip install ${packages.join(" ")}`;
        break;
      case "yarn":
        command = `yarn add${devFlag} ${packages.join(" ")}`;
        break;
      case "pnpm":
        command = `pnpm add${devFlag} ${packages.join(" ")}`;
        break;
      default:
        command = `npm install${devFlag} ${packages.join(" ")}`;
    }

    return this.executeCommand(sandboxId, command);
  }

  /**
   * Quick create Node.js sandbox
   */
  async createNodeSandbox(
    name: string,
    options?: {
      packages?: string[];
      envVars?: Record<string, string>;
      startupScript?: string;
    }
  ): Promise<SandboxInstance> {
    return this.createSandbox({
      template: "node",
      name,
      installPackages: options?.packages,
      envVars: options?.envVars,
      startupScript: options?.startupScript,
      timeout: undefined,
      metadata: undefined,
      resources: undefined,
      anthropicKey: undefined,
    });
  }

  /**
   * Quick create Python sandbox
   */
  async createPythonSandbox(
    name: string,
    options?: {
      packages?: string[];
      envVars?: Record<string, string>;
      startupScript?: string;
    }
  ): Promise<SandboxInstance> {
    return this.createSandbox({
      template: "python",
      name,
      installPackages: options?.packages,
      envVars: options?.envVars,
      startupScript: options?.startupScript,
      timeout: undefined,
      metadata: undefined,
      resources: undefined,
      anthropicKey: undefined,
    });
  }

  /**
   * Quick create Next.js sandbox
   */
  async createNextJsSandbox(
    name: string,
    options?: {
      packages?: string[];
      envVars?: Record<string, string>;
    }
  ): Promise<SandboxInstance> {
    return this.createSandbox({
      template: "nextjs",
      name,
      installPackages: options?.packages,
      envVars: options?.envVars,
      startupScript: undefined,
      timeout: undefined,
      metadata: undefined,
      resources: undefined,
      anthropicKey: undefined,
    });
  }

  /**
   * Run tests in sandbox
   */
  async runTests(
    sandboxId: string,
    options?: {
      command?: string;
      coverage?: boolean;
    }
  ): Promise<CodeExecutionResult> {
    const cmd = options?.command || "npm test";
    return this.executeCommand(sandboxId, cmd);
  }

  /**
   * Build project in sandbox
   */
  async buildProject(
    sandboxId: string,
    options?: {
      command?: string;
      outputDir?: string;
    }
  ): Promise<CodeExecutionResult> {
    const cmd = options?.command || "npm run build";
    return this.executeCommand(sandboxId, cmd);
  }

  /**
   * Get active sandbox (cached)
   */
  getActiveSandbox(sandboxId: string): SandboxInstance | undefined {
    return this.activeSandboxes.get(sandboxId);
  }

  /**
   * Get all active sandboxes (cached)
   */
  getAllActiveSandboxes(): SandboxInstance[] {
    return Array.from(this.activeSandboxes.values());
  }
}
