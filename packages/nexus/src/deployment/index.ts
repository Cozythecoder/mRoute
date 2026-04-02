/**
 * Deployment Manager - App deployment platform
 */

import type {
  FlowNexusConfig,
  AppDefinition,
  DeploymentConfig,
  DeploymentInstance,
  AppCategory,
  ApiResponse,
  PaginatedResponse,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl } from "../utils/http.js";

export class DeploymentManager extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private activeDeployments: Map<string, DeploymentInstance> = new Map();

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
  }

  /**
   * Deploy application
   */
  async deploy(config: DeploymentConfig): Promise<DeploymentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/deployments"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(config),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Deployment failed");
    }

    const result: ApiResponse<DeploymentInstance> = await response.json();
    const deployment = result.data!;
    this.activeDeployments.set(deployment.id, deployment);

    this.emit("deployment:created", { deployment });
    return deployment;
  }

  /**
   * Get deployment status
   */
  async getDeployment(deploymentId: string): Promise<DeploymentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error(`Failed to get deployment: ${response.statusText}`);
    }

    const result: ApiResponse<DeploymentInstance> = await response.json();
    this.activeDeployments.set(deploymentId, result.data!);
    return result.data!;
  }

  /**
   * Stop deployment
   */
  async stopDeployment(deploymentId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}/stop`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to stop deployment");
    }

    this.emit("deployment:stopped", { deploymentId });
  }

  /**
   * Restart deployment
   */
  async restartDeployment(deploymentId: string): Promise<DeploymentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}/restart`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to restart deployment");
    }

    const result: ApiResponse<DeploymentInstance> = await response.json();
    this.activeDeployments.set(deploymentId, result.data!);
    this.emit("deployment:restarted", { deployment: result.data });
    return result.data!;
  }

  /**
   * Delete deployment
   */
  async deleteDeployment(deploymentId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}`),
      {
        method: "DELETE",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to delete deployment");
    }

    this.activeDeployments.delete(deploymentId);
    this.emit("deployment:deleted", { deploymentId });
  }

  /**
   * List deployments
   */
  async listDeployments(options?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<DeploymentInstance[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/deployments", {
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
      throw new Error("Failed to list deployments");
    }

    const result: PaginatedResponse<DeploymentInstance> = await response.json();

    // Update cache
    for (const deployment of result.data || []) {
      this.activeDeployments.set(deployment.id, deployment);
    }

    return result.data || [];
  }

  /**
   * Scale deployment
   */
  async scaleDeployment(
    deploymentId: string,
    replicas: number
  ): Promise<DeploymentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}/scale`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({ replicas }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to scale deployment");
    }

    const result: ApiResponse<DeploymentInstance> = await response.json();
    this.activeDeployments.set(deploymentId, result.data!);
    this.emit("deployment:scaled", { deployment: result.data, replicas });
    return result.data!;
  }

  /**
   * Update deployment environment variables
   */
  async updateEnvVars(
    deploymentId: string,
    envVars: Record<string, string>,
    options?: { restart?: boolean }
  ): Promise<DeploymentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}/env`),
      {
        method: "PATCH",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          env_vars: envVars,
          restart: options?.restart ?? true,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to update environment variables");
    }

    const result: ApiResponse<DeploymentInstance> = await response.json();
    this.activeDeployments.set(deploymentId, result.data!);
    this.emit("deployment:envUpdated", { deployment: result.data });
    return result.data!;
  }

  /**
   * Get deployment logs
   */
  async getLogs(
    deploymentId: string,
    options?: { since?: string; tail?: number }
  ): Promise<string[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/deployments/${deploymentId}/logs`,
        {
          since: options?.since,
          tail: options?.tail,
        }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get deployment logs");
    }

    const result: ApiResponse<string[]> = await response.json();
    return result.data || [];
  }

  /**
   * Get deployment metrics
   */
  async getMetrics(deploymentId: string): Promise<{
    cpu: number;
    memory: number;
    requests: number;
    errors: number;
    latency: number;
  }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/deployments/${deploymentId}/metrics`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get deployment metrics");
    }

    const result: ApiResponse<{
      cpu: number;
      memory: number;
      requests: number;
      errors: number;
      latency: number;
    }> = await response.json();
    return result.data!;
  }

  /**
   * Publish app to store
   */
  async publishApp(app: AppDefinition): Promise<{ id: string; url: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/apps"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(app),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Failed to publish app");
    }

    const result: ApiResponse<{ id: string; url: string }> = await response.json();
    this.emit("app:published", { id: result.data!.id, app });
    return result.data!;
  }

  /**
   * Update published app
   */
  async updateApp(
    appId: string,
    updates: Partial<AppDefinition>
  ): Promise<AppDefinition> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/apps/${appId}`),
      {
        method: "PATCH",
        headers: createAuthHeaders(token),
        body: JSON.stringify(updates),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to update app");
    }

    const result: ApiResponse<AppDefinition> = await response.json();
    this.emit("app:updated", { id: appId, app: result.data });
    return result.data!;
  }

  /**
   * Search apps in store
   */
  async searchApps(options?: {
    search?: string;
    category?: AppCategory;
    featured?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<AppDefinition[]> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/apps", {
        q: options?.search,
        category: options?.category,
        featured: options?.featured,
        limit: options?.limit,
        offset: options?.offset,
      }),
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to search apps");
    }

    const result: PaginatedResponse<AppDefinition> = await response.json();
    return result.data || [];
  }

  /**
   * Get app details
   */
  async getApp(appId: string): Promise<AppDefinition> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/apps/${appId}`),
      {
        method: "GET",
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get app");
    }

    const result: ApiResponse<AppDefinition> = await response.json();
    return result.data!;
  }

  /**
   * Get app analytics
   */
  async getAppAnalytics(
    appId: string,
    options?: { timeframe?: string }
  ): Promise<{
    deployments: number;
    activeUsers: number;
    credits: number;
    rating: number;
  }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/apps/${appId}/analytics`,
        { timeframe: options?.timeframe }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get app analytics");
    }

    const result: ApiResponse<{
      deployments: number;
      activeUsers: number;
      credits: number;
      rating: number;
    }> = await response.json();
    return result.data!;
  }

  /**
   * Deploy template from store
   */
  async deployTemplate(
    templateName: string,
    deploymentName: string,
    variables: Record<string, string>,
    options?: {
      envVars?: Record<string, string>;
      resources?: { replicas?: number; cpu?: number; memory?: number };
    }
  ): Promise<DeploymentInstance> {
    return this.deploy({
      appId: undefined,
      templateName,
      deploymentName,
      variables,
      envVars: options?.envVars,
      resources: options?.resources,
    });
  }

  /**
   * List available templates
   */
  async listTemplates(options?: {
    category?: string;
    tags?: string[];
    featured?: boolean;
    limit?: number;
  }): Promise<
    Array<{
      name: string;
      description: string;
      category: string;
      tags: string[];
    }>
  > {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/templates", {
        category: options?.category,
        tags: options?.tags?.join(","),
        featured: options?.featured,
        limit: options?.limit,
      }),
      {
        method: "GET",
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to list templates");
    }

    const result: ApiResponse<
      Array<{
        name: string;
        description: string;
        category: string;
        tags: string[];
      }>
    > = await response.json();
    return result.data || [];
  }

  /**
   * Get template details
   */
  async getTemplate(
    templateName: string
  ): Promise<{
    name: string;
    description: string;
    category: string;
    tags: string[];
    variables: Array<{ name: string; description: string; required: boolean }>;
    readme: string;
  }> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/templates/${templateName}`),
      {
        method: "GET",
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get template");
    }

    const result: ApiResponse<{
      name: string;
      description: string;
      category: string;
      tags: string[];
      variables: Array<{
        name: string;
        description: string;
        required: boolean;
      }>;
      readme: string;
    }> = await response.json();
    return result.data!;
  }

  /**
   * Get active deployment (cached)
   */
  getActiveDeployment(deploymentId: string): DeploymentInstance | undefined {
    return this.activeDeployments.get(deploymentId);
  }

  /**
   * Get all active deployments (cached)
   */
  getAllActiveDeployments(): DeploymentInstance[] {
    return Array.from(this.activeDeployments.values());
  }
}
