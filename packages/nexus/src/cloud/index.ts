/**
 * Cloud Swarm Manager - Cloud-based AI swarm deployment
 */

import type {
  FlowNexusConfig,
  SwarmConfig,
  SwarmInstance,
  AgentType,
  ApiResponse,
  PaginatedResponse,
  SwarmMetrics,
  AgentInstance,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl } from "../utils/http.js";

export class CloudSwarmManager extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private activeSwarms: Map<string, SwarmInstance> = new Map();
  private pollingIntervals: Map<string, NodeJS.Timeout> = new Map();

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
  }

  /**
   * Initialize new AI agent swarm
   */
  async initSwarm(config: SwarmConfig): Promise<SwarmInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/swarms"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(config),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Failed to initialize swarm");
    }

    const result: ApiResponse<SwarmInstance> = await response.json();
    const swarm = result.data!;
    this.activeSwarms.set(swarm.id, swarm);

    // Start polling for status updates
    this.startPolling(swarm.id);

    this.emit("swarm:initialized", { swarm });
    return swarm;
  }

  /**
   * Get swarm status
   */
  async getSwarmStatus(swarmId: string): Promise<SwarmInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error(`Failed to get swarm status: ${response.statusText}`);
    }

    const result: ApiResponse<SwarmInstance> = await response.json();
    this.activeSwarms.set(swarmId, result.data!);
    return result.data!;
  }

  /**
   * Scale swarm up or down
   */
  async scaleSwarm(swarmId: string, targetAgents: number): Promise<SwarmInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/scale`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({ target_agents: targetAgents }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Failed to scale swarm");
    }

    const result: ApiResponse<SwarmInstance> = await response.json();
    this.activeSwarms.set(swarmId, result.data!);

    this.emit("swarm:scaled", {
      swarm: result.data,
      previousAgents: this.activeSwarms.get(swarmId)?.agents.length,
      targetAgents,
    });

    return result.data!;
  }

  /**
   * Spawn agent in swarm
   */
  async spawnAgent(
    swarmId: string,
    type: AgentType,
    name: string,
    capabilities?: string[]
  ): Promise<AgentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/agents`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          type,
          name,
          capabilities,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to spawn agent");
    }

    const result: ApiResponse<AgentInstance> = await response.json();
    this.emit("agent:spawned", { swarmId, agent: result.data });
    return result.data!;
  }

  /**
   * Get agent status
   */
  async getAgentStatus(swarmId: string, agentId: string): Promise<AgentInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/agents/${agentId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get agent status");
    }

    const result: ApiResponse<AgentInstance> = await response.json();
    return result.data!;
  }

  /**
   * Destroy agent
   */
  async destroyAgent(swarmId: string, agentId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/agents/${agentId}`),
      {
        method: "DELETE",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to destroy agent");
    }

    this.emit("agent:destroyed", { swarmId, agentId });
  }

  /**
   * Destroy swarm
   */
  async destroySwarm(swarmId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    // Stop polling
    this.stopPolling(swarmId);

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}`),
      {
        method: "DELETE",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to destroy swarm");
    }

    this.activeSwarms.delete(swarmId);
    this.emit("swarm:destroyed", { swarmId });
  }

  /**
   * List active swarms
   */
  async listSwarms(options?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<SwarmInstance[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/swarms", {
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
      throw new Error("Failed to list swarms");
    }

    const result: PaginatedResponse<SwarmInstance> = await response.json();
    return result.data || [];
  }

  /**
   * Get swarm metrics
   */
  async getSwarmMetrics(swarmId: string): Promise<SwarmMetrics> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/metrics`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get swarm metrics");
    }

    const result: ApiResponse<SwarmMetrics> = await response.json();
    return result.data!;
  }

  /**
   * Pause swarm (pause all agents)
   */
  async pauseSwarm(swarmId: string): Promise<SwarmInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/pause`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to pause swarm");
    }

    const result: ApiResponse<SwarmInstance> = await response.json();
    this.emit("swarm:paused", { swarm: result.data });
    return result.data!;
  }

  /**
   * Resume swarm
   */
  async resumeSwarm(swarmId: string): Promise<SwarmInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/resume`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to resume swarm");
    }

    const result: ApiResponse<SwarmInstance> = await response.json();
    this.emit("swarm:resumed", { swarm: result.data });
    return result.data!;
  }

  /**
   * Create swarm from template
   */
  async createFromTemplate(
    templateName: string,
    overrides?: Partial<SwarmConfig>
  ): Promise<SwarmInstance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/swarms/from-template"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          template: templateName,
          overrides,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to create swarm from template");
    }

    const result: ApiResponse<SwarmInstance> = await response.json();
    this.activeSwarms.set(result.data!.id, result.data!);
    this.startPolling(result.data!.id);
    this.emit("swarm:initialized", { swarm: result.data });
    return result.data!;
  }

  /**
   * List available swarm templates
   */
  async listTemplates(options?: {
    category?: string;
    includeStore?: boolean;
  }): Promise<Array<{ name: string; description: string; category: string }>> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/swarms/templates", {
        category: options?.category,
        include_store: options?.includeStore,
      }),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to list templates");
    }

    const result: ApiResponse<
      Array<{ name: string; description: string; category: string }>
    > = await response.json();
    return result.data || [];
  }

  /**
   * Execute task across swarm
   */
  async executeTask(
    swarmId: string,
    task: string,
    options?: {
      strategy?: "parallel" | "sequential" | "adaptive";
      priority?: "low" | "medium" | "high" | "critical";
      timeout?: number;
    }
  ): Promise<{ taskId: string; status: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/swarms/${swarmId}/execute`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          task,
          strategy: options?.strategy,
          priority: options?.priority,
          timeout: options?.timeout,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to execute task");
    }

    const result: ApiResponse<{ taskId: string; status: string }> =
      await response.json();
    this.emit("task:started", { swarmId, taskId: result.data?.taskId, task });
    return result.data!;
  }

  /**
   * Get active swarm (cached)
   */
  getActiveSwarm(swarmId: string): SwarmInstance | undefined {
    return this.activeSwarms.get(swarmId);
  }

  /**
   * Get all active swarms (cached)
   */
  getAllActiveSwarms(): SwarmInstance[] {
    return Array.from(this.activeSwarms.values());
  }

  /**
   * Start polling for swarm status updates
   */
  private startPolling(swarmId: string, interval = 30000): void {
    // Clear existing polling
    this.stopPolling(swarmId);

    const intervalId = setInterval(async () => {
      try {
        const swarm = await this.getSwarmStatus(swarmId);
        this.emit("swarm:updated", { swarm });

        // Stop polling if swarm is destroyed
        if (swarm.status === "destroyed") {
          this.stopPolling(swarmId);
        }
      } catch (error) {
        this.emit("swarm:error", { swarmId, error });
      }
    }, interval);

    this.pollingIntervals.set(swarmId, intervalId);
  }

  /**
   * Stop polling for swarm status
   */
  private stopPolling(swarmId: string): void {
    const intervalId = this.pollingIntervals.get(swarmId);
    if (intervalId) {
      clearInterval(intervalId);
      this.pollingIntervals.delete(swarmId);
    }
  }

  /**
   * Dispose of all resources
   */
  dispose(): void {
    for (const [swarmId] of this.pollingIntervals) {
      this.stopPolling(swarmId);
    }
    this.activeSwarms.clear();
  }
}
