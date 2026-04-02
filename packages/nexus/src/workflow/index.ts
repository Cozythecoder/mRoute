/**
 * Workflow Engine - Event-driven workflow automation
 */

import type {
  FlowNexusConfig,
  WorkflowDefinition,
  WorkflowExecution,
  WorkflowStep,
  WorkflowLogEntry,
  ApiResponse,
  PaginatedResponse,
  WorkflowTrigger,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl, parseSSEStream } from "../utils/http.js";

export class WorkflowEngine extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private activeExecutions: Map<string, WorkflowExecution> = new Map();
  private runningPollers: Map<string, AbortController> = new Map();

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
  }

  /**
   * Create workflow definition
   */
  async createWorkflow(definition: WorkflowDefinition): Promise<{ id: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/workflows"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(definition),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Failed to create workflow");
    }

    const result: ApiResponse<{ id: string }> = await response.json();
    this.emit("workflow:created", { id: result.data!.id, definition });
    return result.data!;
  }

  /**
   * Get workflow definition
   */
  async getWorkflow(workflowId: string): Promise<WorkflowDefinition> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/workflows/${workflowId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get workflow");
    }

    const result: ApiResponse<WorkflowDefinition> = await response.json();
    return result.data!;
  }

  /**
   * Update workflow definition
   */
  async updateWorkflow(
    workflowId: string,
    updates: Partial<WorkflowDefinition>
  ): Promise<WorkflowDefinition> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/workflows/${workflowId}`),
      {
        method: "PATCH",
        headers: createAuthHeaders(token),
        body: JSON.stringify(updates),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to update workflow");
    }

    const result: ApiResponse<WorkflowDefinition> = await response.json();
    this.emit("workflow:updated", { id: workflowId, workflow: result.data });
    return result.data!;
  }

  /**
   * Delete workflow
   */
  async deleteWorkflow(workflowId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/workflows/${workflowId}`),
      {
        method: "DELETE",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to delete workflow");
    }

    this.emit("workflow:deleted", { id: workflowId });
  }

  /**
   * Execute workflow
   */
  async executeWorkflow(
    workflowId: string,
    inputData?: Record<string, unknown>,
    options?: { async?: boolean }
  ): Promise<WorkflowExecution> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/workflows/${workflowId}/execute`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          input_data: inputData,
          async: options?.async ?? false,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Failed to execute workflow");
    }

    const result: ApiResponse<WorkflowExecution> = await response.json();
    const execution = result.data!;
    this.activeExecutions.set(execution.id, execution);

    // Start polling for updates if async
    if (options?.async) {
      this.startPolling(execution.id);
    }

    this.emit("workflow:executionStarted", { execution });
    return execution;
  }

  /**
   * Get workflow execution status
   */
  async getWorkflowExecution(executionId: string): Promise<WorkflowExecution> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/executions/${executionId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get execution status");
    }

    const result: ApiResponse<WorkflowExecution> = await response.json();
    this.activeExecutions.set(executionId, result.data!);
    return result.data!;
  }

  /**
   * Cancel workflow execution
   */
  async cancelWorkflowExecution(executionId: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    // Stop polling
    this.stopPolling(executionId);

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/executions/${executionId}/cancel`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to cancel execution");
    }

    this.emit("workflow:executionCancelled", { executionId });
  }

  /**
   * List workflow definitions
   */
  async listWorkflows(options?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<WorkflowDefinition[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/workflows", {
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
      throw new Error("Failed to list workflows");
    }

    const result: PaginatedResponse<WorkflowDefinition> = await response.json();
    return result.data || [];
  }

  /**
   * List workflow executions
   */
  async listExecutions(
    workflowId?: string,
    options?: {
      status?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<WorkflowExecution[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/executions", {
        workflow_id: workflowId,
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
      throw new Error("Failed to list executions");
    }

    const result: PaginatedResponse<WorkflowExecution> = await response.json();
    return result.data || [];
  }

  /**
   * Get execution logs
   */
  async getExecutionLogs(
    executionId: string,
    options?: { stepId?: string; limit?: number }
  ): Promise<WorkflowLogEntry[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/executions/${executionId}/logs`,
        {
          step_id: options?.stepId,
          limit: options?.limit,
        }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get execution logs");
    }

    const result: ApiResponse<WorkflowLogEntry[]> = await response.json();
    return result.data || [];
  }

  /**
   * Stream execution logs in real-time
   */
  async *streamExecutionLogs(
    executionId: string
  ): AsyncGenerator<WorkflowLogEntry> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/executions/${executionId}/logs/stream`),
      {
        method: "GET",
        headers: {
          ...createAuthHeaders(token),
          Accept: "text/event-stream",
        },
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to stream execution logs");
    }

    for await (const event of parseSSEStream(response)) {
      if (event.data && typeof event.data === "object") {
        yield event.data as WorkflowLogEntry;
      }
    }
  }

  /**
   * Retry failed workflow execution
   */
  async retryExecution(
    executionId: string,
    options?: { fromStep?: string }
  ): Promise<WorkflowExecution> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/executions/${executionId}/retry`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          from_step: options?.fromStep,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to retry execution");
    }

    const result: ApiResponse<WorkflowExecution> = await response.json();
    this.activeExecutions.set(result.data!.id, result.data!);
    this.emit("workflow:executionRetried", { execution: result.data });
    return result.data!;
  }

  /**
   * Get workflow queue status
   */
  async getQueueStatus(queueName?: string): Promise<{
    pending: number;
    running: number;
    completed: number;
    failed: number;
    messages?: Array<{ id: string; priority: number; timestamp: string }>;
  }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        "/workflows/queue/status",
        { queue: queueName }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get queue status");
    }

    const result: ApiResponse<{
      pending: number;
      running: number;
      completed: number;
      failed: number;
      messages?: Array<{ id: string; priority: number; timestamp: string }>;
    }> = await response.json();
    return result.data!;
  }

  /**
   * Assign agent to workflow step
   */
  async assignAgent(
    taskId: string,
    agentType: string,
    options?: { useVectorSimilarity?: boolean }
  ): Promise<{ agentId: string; assignmentScore?: number }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/workflows/assign-agent"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          task_id: taskId,
          agent_type: agentType,
          use_vector_similarity: options?.useVectorSimilarity,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to assign agent");
    }

    const result: ApiResponse<{ agentId: string; assignmentScore?: number }> =
      await response.json();
    return result.data!;
  }

  /**
   * Create workflow trigger
   */
  async createTrigger(
    workflowId: string,
    trigger: WorkflowTrigger,
    config?: Record<string, unknown>
  ): Promise<{ id: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/workflows/${workflowId}/triggers`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          trigger,
          config,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to create trigger");
    }

    const result: ApiResponse<{ id: string }> = await response.json();
    return result.data!;
  }

  /**
   * Create simple CI/CD workflow
   */
  async createCICDWorkflow(
    name: string,
    config: {
      testCommand?: string;
      buildCommand?: string;
      deployCommand?: string;
      environment?: string;
    }
  ): Promise<{ id: string }> {
    const definition: WorkflowDefinition = {
      name,
      description: `CI/CD pipeline for ${name}`,
      steps: [
        {
          id: "test",
          action: "run_tests",
          agent: "tester",
          parallel: true,
        },
        ...(config.buildCommand
          ? [
              {
                id: "build",
                action: "build_artifacts",
                agent: "coder",
                dependsOn: ["test"],
              } as WorkflowStep,
            ]
          : []),
        ...(config.deployCommand
          ? [
              {
                id: "deploy",
                action: "deploy",
                agent: "deployer",
                dependsOn: config.buildCommand ? ["build"] : ["test"],
              } as WorkflowStep,
            ]
          : []),
      ],
      triggers: ["github_push", "manual"],
      metadata: {
        priority: 10,
        autoRollback: true,
      },
    };

    return this.createWorkflow(definition);
  }

  /**
   * Get active execution (cached)
   */
  getActiveExecution(executionId: string): WorkflowExecution | undefined {
    return this.activeExecutions.get(executionId);
  }

  /**
   * Get all active executions (cached)
   */
  getAllActiveExecutions(): WorkflowExecution[] {
    return Array.from(this.activeExecutions.values());
  }

  /**
   * Start polling for execution updates
   */
  private startPolling(executionId: string, interval = 5000): void {
    // Stop existing polling
    this.stopPolling(executionId);

    const controller = new AbortController();
    this.runningPollers.set(executionId, controller);

    const poll = async () => {
      if (controller.signal.aborted) return;

      try {
        const execution = await this.getWorkflowExecution(executionId);
        this.emit("workflow:executionUpdated", { execution });

        // Stop polling if execution is complete
        if (
          execution.status === "completed" ||
          execution.status === "failed" ||
          execution.status === "cancelled"
        ) {
          this.stopPolling(executionId);
          this.emit("workflow:executionFinished", { execution });
        }
      } catch (error) {
        this.emit("workflow:executionError", { executionId, error });
      }

      // Schedule next poll
      if (!controller.signal.aborted) {
        setTimeout(poll, interval);
      }
    };

    poll();
  }

  /**
   * Stop polling for execution
   */
  private stopPolling(executionId: string): void {
    const controller = this.runningPollers.get(executionId);
    if (controller) {
      controller.abort();
      this.runningPollers.delete(executionId);
    }
  }

  /**
   * Dispose of all resources
   */
  dispose(): void {
    for (const [executionId] of this.runningPollers) {
      this.stopPolling(executionId);
    }
    this.activeExecutions.clear();
  }
}
