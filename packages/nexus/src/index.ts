/**
 * Flow Nexus - Main Entry Point
 * Cloud-based AI swarm deployment, E2B sandbox integration, and app deployment platform
 */

import type {
  FlowNexusConfig,
  SystemHealth,
  ApiResponse,
  UserProfile,
  CreditBalance,
  SwarmInstance,
  SandboxInstance,
  WorkflowExecution,
  DeploymentInstance,
  Challenge,
  LeaderboardEntry,
} from "./types.js";

import { AuthManager } from "./auth/index.js";
import { CloudSwarmManager } from "./cloud/index.js";
import { E2BSandboxManager } from "./e2b/index.js";
import { WorkflowEngine } from "./workflow/index.js";
import { DeploymentManager } from "./deployment/index.js";
import { PaymentManager } from "./payments/index.js";
import { ChallengeManager } from "./challenges/index.js";
import { EventEmitter } from "./utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders } from "./utils/http.js";

/**
 * FlowNexus - Central orchestrator for cloud-based AI operations
 *
 * Provides unified access to:
 * - Authentication and user management
 * - Cloud-based AI swarm deployment
 * - E2B sandbox integration
 * - Event-driven workflow automation
 * - App deployment platform
 * - Payments and credits
 * - Challenge system
 */
export class FlowNexus extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private authManager: AuthManager;
  private swarmManager: CloudSwarmManager;
  private sandboxManager: E2BSandboxManager;
  private workflowEngine: WorkflowEngine;
  private deploymentManager: DeploymentManager;
  private paymentManager: PaymentManager;
  private challengeManager: ChallengeManager;
  private realtimeConnection: WebSocket | undefined;
  private isConnected = false;

  /**
   * Default configuration values
   */
  private static readonly DEFAULTS = {
    baseUrl: "https://api.flow-nexus.ruv.io/v1",
    websocketUrl: "wss://ws.flow-nexus.ruv.io/v1",
    timeout: 30000,
    retries: 3,
    environment: "production" as const,
  };

  constructor(config: FlowNexusConfig = {}) {
    super();
    this.config = {
      apiKey: config.apiKey ?? process.env.FLOW_NEXUS_API_KEY ?? "",
      baseUrl: config.baseUrl ?? process.env.FLOW_NEXUS_BASE_URL ?? FlowNexus.DEFAULTS.baseUrl,
      websocketUrl: config.websocketUrl ?? process.env.FLOW_NEXUS_WS_URL ?? FlowNexus.DEFAULTS.websocketUrl,
      timeout: config.timeout ?? FlowNexus.DEFAULTS.timeout,
      retries: config.retries ?? FlowNexus.DEFAULTS.retries,
      environment: config.environment ?? FlowNexus.DEFAULTS.environment,
    };

    // Initialize sub-managers
    this.authManager = new AuthManager(this.config);
    this.swarmManager = new CloudSwarmManager(this.config);
    this.sandboxManager = new E2BSandboxManager(this.config);
    this.workflowEngine = new WorkflowEngine(this.config);
    this.deploymentManager = new DeploymentManager(this.config);
    this.paymentManager = new PaymentManager(this.config);
    this.challengeManager = new ChallengeManager(this.config);

    // Connect event emitters
    this.setupEventForwarding();
  }

  /**
   * Create a new FlowNexus instance from environment variables
   */
  static fromEnv(): FlowNexus {
    return new FlowNexus({
      apiKey: process.env.FLOW_NEXUS_API_KEY,
      baseUrl: process.env.FLOW_NEXUS_BASE_URL,
      websocketUrl: process.env.FLOW_NEXUS_WS_URL,
      environment: process.env.FLOW_NEXUS_ENV as any,
    });
  }

  /**
   * Setup event forwarding from sub-managers to main instance
   */
  private setupEventForwarding(): void {
    const managers = [
      { manager: this.authManager, prefix: "auth:" },
      { manager: this.swarmManager, prefix: "swarm:" },
      { manager: this.sandboxManager, prefix: "sandbox:" },
      { manager: this.workflowEngine, prefix: "workflow:" },
      { manager: this.deploymentManager, prefix: "deployment:" },
      { manager: this.paymentManager, prefix: "payment:" },
      { manager: this.challengeManager, prefix: "challenge:" },
    ];

    for (const { manager, prefix } of managers) {
      manager.on("*", (...args: unknown[]) => {
        const event = args[0] as string;
        const data = args[1];
        this.emit(`${prefix}${event}`, data);
      });
    }
  }

  // ============================================================================
  // Connection Management
  // ============================================================================

  /**
   * Initialize connection to Flow Nexus services
   */
  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    try {
      // Verify API connectivity
      const health = await this.checkHealth();
      if (health.status === "unhealthy") {
        throw new Error("Flow Nexus services are currently unavailable");
      }

      // Initialize realtime connection if API key is available
      if (this.config.apiKey) {
        await this.initializeRealtimeConnection();
      }

      this.isConnected = true;
      this.emit("connected", { timestamp: new Date().toISOString() });
    } catch (error) {
      this.emit("error", { error, context: "connect" });
      throw error;
    }
  }

  /**
   * Disconnect from Flow Nexus services
   */
  async disconnect(): Promise<void> {
    if (this.realtimeConnection) {
      this.realtimeConnection.close();
      this.realtimeConnection = undefined;
    }

    this.isConnected = false;
    this.emit("disconnected", { timestamp: new Date().toISOString() });
  }

  /**
   * Check if connected to Flow Nexus
   */
  get connected(): boolean {
    return this.isConnected;
  }

  // ============================================================================
  // System Health
  // ============================================================================

  /**
   * Check system health status
   */
  async checkHealth(): Promise<SystemHealth> {
    const response = await fetchWithRetry(
      `${this.config.baseUrl}/health`,
      { method: "GET" },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error(`Health check failed: ${response.statusText}`);
    }

    const result: ApiResponse<SystemHealth> = await response.json();
    return result.data!;
  }

  // ============================================================================
  // Auth - Direct delegation to AuthManager
  // ============================================================================

  /**
   * Register new user account
   */
  async register(email: string, password: string, fullName: string, username?: string): Promise<UserProfile> {
    return this.authManager.register(email, password, fullName, username);
  }

  /**
   * Login to existing account
   */
  async login(email: string, password: string): Promise<{ user: UserProfile; token: string }> {
    const result = await this.authManager.login(email, password);
    // Update API key after login
    if (result.token) {
      this.config.apiKey = result.token;
      await this.initializeRealtimeConnection();
    }
    return result;
  }

  /**
   * Logout current session
   */
  async logout(): Promise<void> {
    await this.authManager.logout();
    this.config.apiKey = "";
    if (this.realtimeConnection) {
      this.realtimeConnection.close();
      this.realtimeConnection = undefined;
    }
  }

  /**
   * Get current user profile
   */
  async getProfile(): Promise<UserProfile> {
    return this.authManager.getProfile();
  }

  /**
   * Check authentication status
   */
  async checkAuth(): Promise<{ authenticated: boolean; user?: UserProfile }> {
    return this.authManager.checkAuth();
  }

  // ============================================================================
  // Swarm - Direct delegation to CloudSwarmManager
  // ============================================================================

  /**
   * Initialize new AI agent swarm
   */
  async initSwarm(config: Parameters<CloudSwarmManager["initSwarm"]>[0]): Promise<SwarmInstance> {
    return this.swarmManager.initSwarm(config);
  }

  /**
   * Get swarm status
   */
  async getSwarmStatus(swarmId: string): Promise<SwarmInstance> {
    return this.swarmManager.getSwarmStatus(swarmId);
  }

  /**
   * Scale swarm up or down
   */
  async scaleSwarm(swarmId: string, targetAgents: number): Promise<SwarmInstance> {
    return this.swarmManager.scaleSwarm(swarmId, targetAgents);
  }

  /**
   * Destroy swarm
   */
  async destroySwarm(swarmId: string): Promise<void> {
    return this.swarmManager.destroySwarm(swarmId);
  }

  /**
   * List active swarms
   */
  async listSwarms(options?: { status?: string; limit?: number }): Promise<SwarmInstance[]> {
    return this.swarmManager.listSwarms(options);
  }

  // ============================================================================
  // Sandbox - Direct delegation to E2BSandboxManager
  // ============================================================================

  /**
   * Create new E2B sandbox
   */
  async createSandbox(config: Parameters<E2BSandboxManager["createSandbox"]>[0]): Promise<SandboxInstance> {
    return this.sandboxManager.createSandbox(config);
  }

  /**
   * Execute code in sandbox
   */
  async executeInSandbox(
    sandboxId: string,
    code: string,
    options?: Parameters<E2BSandboxManager["executeCode"]>[2]
  ): Promise<import("./types.js").CodeExecutionResult> {
    return this.sandboxManager.executeCode(sandboxId, code, options);
  }

  /**
   * Get sandbox status
   */
  async getSandboxStatus(sandboxId: string): Promise<SandboxInstance> {
    return this.sandboxManager.getSandboxStatus(sandboxId);
  }

  /**
   * Stop sandbox
   */
  async stopSandbox(sandboxId: string): Promise<void> {
    return this.sandboxManager.stopSandbox(sandboxId);
  }

  /**
   * Delete sandbox
   */
  async deleteSandbox(sandboxId: string): Promise<void> {
    return this.sandboxManager.deleteSandbox(sandboxId);
  }

  /**
   * List sandboxes
   */
  async listSandboxes(options?: { status?: string; limit?: number }): Promise<SandboxInstance[]> {
    return this.sandboxManager.listSandboxes(options);
  }

  // ============================================================================
  // Workflow - Direct delegation to WorkflowEngine
  // ============================================================================

  /**
   * Create workflow definition
   */
  async createWorkflow(definition: Parameters<WorkflowEngine["createWorkflow"]>[0]): Promise<{ id: string }> {
    return this.workflowEngine.createWorkflow(definition);
  }

  /**
   * Execute workflow
   */
  async executeWorkflow(
    workflowId: string,
    inputData?: Record<string, unknown>,
    options?: { async?: boolean }
  ): Promise<WorkflowExecution> {
    return this.workflowEngine.executeWorkflow(workflowId, inputData, options);
  }

  /**
   * Get workflow execution status
   */
  async getWorkflowExecution(executionId: string): Promise<WorkflowExecution> {
    return this.workflowEngine.getWorkflowExecution(executionId);
  }

  /**
   * Cancel workflow execution
   */
  async cancelWorkflowExecution(executionId: string): Promise<void> {
    return this.workflowEngine.cancelWorkflowExecution(executionId);
  }

  // ============================================================================
  // Deployment - Direct delegation to DeploymentManager
  // ============================================================================

  /**
   * Deploy application
   */
  async deployApp(config: Parameters<DeploymentManager["deploy"]>[0]): Promise<DeploymentInstance> {
    return this.deploymentManager.deploy(config);
  }

  /**
   * Get deployment status
   */
  async getDeployment(deploymentId: string): Promise<DeploymentInstance> {
    return this.deploymentManager.getDeployment(deploymentId);
  }

  /**
   * Stop deployment
   */
  async stopDeployment(deploymentId: string): Promise<void> {
    return this.deploymentManager.stopDeployment(deploymentId);
  }

  /**
   * List deployments
   */
  async listDeployments(options?: { status?: string; limit?: number }): Promise<DeploymentInstance[]> {
    return this.deploymentManager.listDeployments(options);
  }

  // ============================================================================
  // Payments - Direct delegation to PaymentManager
  // ============================================================================

  /**
   * Get credit balance
   */
  async getBalance(): Promise<CreditBalance> {
    return this.paymentManager.getBalance();
  }

  /**
   * Create payment link for purchasing credits
   */
  async createPaymentLink(amount: number): Promise<{ url: string }> {
    return this.paymentManager.createPaymentLink(amount);
  }

  /**
   * Configure auto-refill
   */
  async configureAutoRefill(config: { enabled: boolean; threshold?: number; amount?: number }): Promise<void> {
    return this.paymentManager.configureAutoRefill(config);
  }

  /**
   * Get transaction history
   */
  async getTransactions(options?: { limit?: number; offset?: number }): Promise<import("./types.js").Transaction[]> {
    return this.paymentManager.getTransactions(options);
  }

  // ============================================================================
  // Challenges - Direct delegation to ChallengeManager
  // ============================================================================

  /**
   * List available challenges
   */
  async listChallenges(options?: Parameters<ChallengeManager["listChallenges"]>[0]): Promise<Challenge[]> {
    return this.challengeManager.listChallenges(options);
  }

  /**
   * Get challenge details
   */
  async getChallenge(challengeId: string): Promise<Challenge> {
    return this.challengeManager.getChallenge(challengeId);
  }

  /**
   * Submit challenge solution
   */
  async submitChallenge(
    challengeId: string,
    code: string,
    language: string
  ): Promise<import("./types.js").ChallengeSubmission> {
    return this.challengeManager.submitChallenge(challengeId, code, language);
  }

  /**
   * Get leaderboard
   */
  async getLeaderboard(options?: Parameters<ChallengeManager["getLeaderboard"]>[0]): Promise<LeaderboardEntry[]> {
    return this.challengeManager.getLeaderboard(options);
  }

  // ============================================================================
  // Real-time Event Handling
  // ============================================================================

  /**
   * Subscribe to real-time events
   */
  subscribeToEvents(
    table: string,
    event: "INSERT" | "UPDATE" | "DELETE" | "*",
    callback: (payload: import("./types.js").RealtimePayload) => void,
    filter?: string
  ): { unsubscribe: () => void } {
    const subscriptionId = `${table}:${event}:${Date.now()}`;

    // Send subscription message via WebSocket
    if (this.realtimeConnection?.readyState === WebSocket.OPEN) {
      this.realtimeConnection.send(
        JSON.stringify({
          type: "subscribe",
          id: subscriptionId,
          table,
          event,
          filter,
        })
      );
    }

    // Register callback
    const handler = (data: unknown) => {
      const payload = data as import("./types.js").RealtimePayload;
      if (payload.table === table && (event === "*" || payload.type === event)) {
        callback(payload);
      }
    };

    this.on(`realtime:${table}`, handler);

    return {
      unsubscribe: () => {
        this.off(`realtime:${table}`, handler);
        if (this.realtimeConnection?.readyState === WebSocket.OPEN) {
          this.realtimeConnection.send(
            JSON.stringify({
              type: "unsubscribe",
              id: subscriptionId,
            })
          );
        }
      },
    };
  }

  /**
   * Initialize WebSocket connection for real-time events
   */
  private async initializeRealtimeConnection(): Promise<void> {
    if (!this.config.apiKey || !this.config.websocketUrl) {
      return;
    }

    return new Promise((resolve, reject) => {
      const wsUrl = `${this.config.websocketUrl}?token=${this.config.apiKey}`;
      this.realtimeConnection = new WebSocket(wsUrl);

      this.realtimeConnection.onopen = () => {
        this.emit("realtime:connected", { timestamp: new Date().toISOString() });
        resolve();
      };

      this.realtimeConnection.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          this.handleRealtimeMessage(payload);
        } catch {
          // Ignore invalid messages
        }
      };

      this.realtimeConnection.onerror = (error) => {
        this.emit("realtime:error", { error });
        reject(error);
      };

      this.realtimeConnection.onclose = () => {
        this.emit("realtime:disconnected", { timestamp: new Date().toISOString() });
        // Attempt reconnection
        setTimeout(() => this.initializeRealtimeConnection(), 5000);
      };
    });
  }

  /**
   * Handle incoming real-time messages
   */
  private handleRealtimeMessage(payload: unknown): void {
    if (typeof payload === "object" && payload !== null) {
      const message = payload as Record<string, unknown>;

      if (message.type === "event" && message.table) {
        this.emit(`realtime:${message.table}`, message.payload);
      }
    }
  }

  // ============================================================================
  // Manager Access (for advanced usage)
  // ============================================================================

  get auth(): AuthManager {
    return this.authManager;
  }

  get swarm(): CloudSwarmManager {
    return this.swarmManager;
  }

  get sandbox(): E2BSandboxManager {
    return this.sandboxManager;
  }

  get workflow(): WorkflowEngine {
    return this.workflowEngine;
  }

  get deployment(): DeploymentManager {
    return this.deploymentManager;
  }

  get payments(): PaymentManager {
    return this.paymentManager;
  }

  get challenges(): ChallengeManager {
    return this.challengeManager;
  }
}

// Export all types and sub-managers
export * from "./types.js";
export { AuthManager } from "./auth/index.js";
export { CloudSwarmManager } from "./cloud/index.js";
export { E2BSandboxManager } from "./e2b/index.js";
export { WorkflowEngine } from "./workflow/index.js";
export { DeploymentManager } from "./deployment/index.js";
export { PaymentManager } from "./payments/index.js";
export { ChallengeManager } from "./challenges/index.js";
export { EventEmitter } from "./utils/event-emitter.js";
