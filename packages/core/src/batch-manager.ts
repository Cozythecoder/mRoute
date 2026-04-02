/**
 * Batch Manager - Orchestrates multi-phase batch operations with worktree isolation
 *
 * Features:
 * - Multi-phase execution: Research -> Plan -> Spawn Workers -> Execute -> Collect
 * - Worktree isolation: 5-30 isolated worktree agents
 * - Progress tracking: Per-unit progress with real-time updates
 * - E2E test discovery: Automatic test recipe detection
 */

import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { join } from "node:path";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { globby } from "globby";
import type {
  BatchJob,
  BatchJobConfig,
  BatchJobCreateOptions,
  BatchJobStatus,
  BatchJobFilter,
  BatchJobStats,
  BatchJobEvent,
  BatchJobEventListener,
  BatchJobResult,
  BatchPhase,
  BatchPhaseState,
  BatchUnit,
  BatchWorker,
  BatchWorkerConfig,
  BatchUnitStatus,
  BatchWorkerStatus,
  BatchTestResult,
} from "./batch-types.js";
import type { SpawnAgentRequest, SpawnerAgentManager } from "./agent-manager.js";

// ID prefix for batch jobs
const BATCH_ID_PREFIX = "bat";

// Default configuration
const DEFAULT_WORKER_COUNT = 5;
const MAX_WORKER_COUNT = 30;
const MIN_WORKER_COUNT = 1;
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_TOKEN_BUDGET = {
  promptTokens: 8000,
  completionTokens: 4000,
  totalTokens: 12000,
};

export interface BatchManagerOptions {
  /** Storage directory for batch job state */
  storageDir?: string;
  /** Default worker timeout in ms */
  defaultTimeoutMs?: number;
  /** Maximum concurrent batch jobs */
  maxConcurrentJobs?: number;
  /** Enable persistence */
  enablePersistence?: boolean;
  /** Agent manager for spawning workers */
  agentManager?: SpawnerAgentManager;
  /** Test command for E2E discovery */
  testCommand?: string;
  /** Enable debug logging */
  debug?: boolean;
}

export class BatchManager extends EventEmitter {
  private jobs = new Map<string, BatchJob>();
  private eventListeners: BatchJobEventListener[] = [];
  private options: Required<BatchManagerOptions>;
  private agentManager: SpawnerAgentManager | null = null;
  private activeJobCount = 0;

  constructor(options: BatchManagerOptions = {}) {
    super();
    this.options = {
      storageDir: options.storageDir ?? join(process.cwd(), ".mroute", "batch"),
      defaultTimeoutMs: options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxConcurrentJobs: options.maxConcurrentJobs ?? 3,
      enablePersistence: options.enablePersistence ?? true,
      agentManager: options.agentManager ?? null!,
      testCommand: options.testCommand ?? "pnpm test",
      debug: options.debug ?? false,
    };

    this.ensureStorageDir();
  }

  // ===== JOB LIFECYCLE =====

  /**
   * Create a new batch job
   */
  async createJob(options: BatchJobCreateOptions): Promise<BatchJob> {
    const id = this.generateJobId();
    const now = new Date();

    // Validate worker count
    const workerCount = Math.max(
      MIN_WORKER_COUNT,
      Math.min(MAX_WORKER_COUNT, options.workerCount ?? DEFAULT_WORKER_COUNT)
    );

    // Build config
    const config: BatchJobConfig = {
      name: options.name,
      description: options.description,
      type: options.type,
      targets: options.targets,
      promptTemplate: options.promptTemplate,
      workers: {
        count: workerCount,
        agentType: options.agentType ?? "coder",
        worktreeIsolation: options.worktreeIsolation ?? true,
        baseBranch: options.baseBranch ?? "main",
        preserveWorktrees: options.preserveWorktrees ?? false,
        timeoutMs: options.timeoutMs ?? this.options.defaultTimeoutMs,
        tokenBudget: options.tokenBudget ?? DEFAULT_TOKEN_BUDGET,
      },
      testDiscovery: options.testDiscovery ?? { enabled: true },
      prConfig: options.prConfig,
      metadata: options.metadata,
      tags: options.tags,
    };

    // Initialize phase states
    const phases: Record<BatchPhase, BatchPhaseState> = {
      research: { phase: "research", status: "pending", progress: 0 },
      plan: { phase: "plan", status: "pending", progress: 0 },
      spawn: { phase: "spawn", status: "pending", progress: 0 },
      execute: { phase: "execute", status: "pending", progress: 0 },
      collect: { phase: "collect", status: "pending", progress: 0 },
    };

    const job: BatchJob = {
      id,
      config,
      status: "pending",
      phases,
      units: [],
      workers: [],
      createdAt: now,
      progress: { current: 0, total: 0, percentage: 0 },
      cancelled: false,
    };

    this.jobs.set(id, job);
    this.emitEvent("created", job);
    this.logDebug(`Created batch job: ${id}`);

    await this.persistJob(job);

    return job;
  }

  /**
   * Start a batch job
   */
  async startJob(jobId: string): Promise<BatchJob> {
    const job = this.getJob(jobId);
    if (!job) {
      throw new Error(`Batch job not found: ${jobId}`);
    }

    if (job.status !== "pending") {
      throw new Error(`Cannot start job with status: ${job.status}`);
    }

    // Check concurrent limit
    if (this.activeJobCount >= this.options.maxConcurrentJobs) {
      throw new Error(`Maximum concurrent jobs (${this.options.maxConcurrentJobs}) reached`);
    }

    job.status = "researching";
    job.startedAt = new Date();
    this.activeJobCount++;

    this.emitEvent("phase_start", job, { phase: "research" });
    this.logDebug(`Starting batch job: ${jobId}`);

    // Start multi-phase execution
    this.executePhases(job).catch((error) => {
      this.logDebug(`Job execution failed: ${error}`);
      job.status = "failed";
      job.error = error.message;
      this.activeJobCount--;
      this.emitEvent("failed", job, { error });
    });

    await this.persistJob(job);
    return job;
  }

  /**
   * Cancel a batch job
   */
  async cancelJob(jobId: string): Promise<BatchJob> {
    const job = this.getJob(jobId);
    if (!job) {
      throw new Error(`Batch job not found: ${jobId}`);
    }

    if (["completed", "failed", "cancelled"].includes(job.status)) {
      return job;
    }

    job.cancelled = true;
    job.status = "cancelled";
    job.completedAt = new Date();

    // Cancel all workers
    for (const worker of job.workers) {
      if (worker.agentId && this.agentManager) {
        await this.agentManager.kill(worker.agentId, true, "Batch job cancelled");
      }
      worker.status = "cancelled";
    }

    // Mark pending units as skipped
    for (const unit of job.units) {
      if (unit.status === "pending" || unit.status === "assigned") {
        unit.status = "skipped";
      }
    }

    this.activeJobCount = Math.max(0, this.activeJobCount - 1);
    this.emitEvent("cancelled", job);
    this.logDebug(`Cancelled batch job: ${jobId}`);

    await this.persistJob(job);
    return job;
  }

  /**
   * Get a batch job by ID
   */
  getJob(jobId: string): BatchJob | undefined {
    return this.jobs.get(jobId);
  }

  /**
   * List batch jobs with optional filtering
   */
  listJobs(filter?: BatchJobFilter): BatchJob[] {
    let jobs = Array.from(this.jobs.values());

    if (filter) {
      if (filter.status) {
        const statuses = Array.isArray(filter.status) ? filter.status : [filter.status];
        jobs = jobs.filter((j) => statuses.includes(j.status));
      }
      if (filter.type) {
        const types = Array.isArray(filter.type) ? filter.type : [filter.type];
        jobs = jobs.filter((j) => types.includes(j.config.type));
      }
      if (filter.tags) {
        jobs = jobs.filter((j) => filter.tags!.some((tag) => j.config.tags?.includes(tag)));
      }
      if (filter.before) {
        jobs = jobs.filter((j) => j.createdAt < filter.before!);
      }
      if (filter.after) {
        jobs = jobs.filter((j) => j.createdAt > filter.after!);
      }
    }

    return jobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  /**
   * Get batch job results
   */
  getJobResults(jobId: string): BatchJobResult | undefined {
    const job = this.getJob(jobId);
    if (!job) return undefined;

    const completedUnits = job.units.filter((u) => u.status === "completed").length;
    const failedUnits = job.units.filter((u) => u.status === "failed").length;
    const skippedUnits = job.units.filter((u) => u.status === "skipped").length;
    const total = job.units.length;

    const durationMs = job.completedAt
      ? job.completedAt.getTime() - job.createdAt.getTime()
      : Date.now() - job.createdAt.getTime();

    return {
      jobId: job.id,
      status: job.status,
      units: job.units.map((u) => ({
        id: u.id,
        target: u.target,
        status: u.status,
        result: u.result,
      })),
      summary: {
        total,
        completed: completedUnits,
        failed: failedUnits,
        skipped: skippedUnits,
        successRate: total > 0 ? (completedUnits / total) * 100 : 0,
      },
      pr: job.results?.prUrl
        ? {
            url: job.results.prUrl,
            number: parseInt(job.results.prUrl.split("/").pop() ?? "0"),
            draft: job.config.prConfig?.draft ?? false,
          }
        : undefined,
      tests: job.results?.testResults,
      durationMs,
      createdAt: job.createdAt,
      completedAt: job.completedAt,
    };
  }

  /**
   * Get batch job stats
   */
  getStats(): BatchJobStats {
    const jobs = Array.from(this.jobs.values());
    const byStatus: Record<BatchJobStatus, number> = {
      pending: 0,
      researching: 0,
      planning: 0,
      spawning: 0,
      executing: 0,
      collecting: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
      partial: 0,
    };
    const byType: Record<string, number> = {};

    for (const job of jobs) {
      byStatus[job.status]++;
      byType[job.config.type] = (byType[job.config.type] ?? 0) + 1;
    }

    return {
      total: jobs.length,
      byStatus,
      byType,
      running: jobs.filter((j) =>
        ["researching", "planning", "spawning", "executing", "collecting"].includes(j.status)
      ).length,
      recentFailures: jobs.filter((j) => j.status === "failed" && this.isRecent(j.completedAt)).length,
    };
  }

  /**
   * Delete a batch job
   */
  async deleteJob(jobId: string): Promise<boolean> {
    const job = this.jobs.get(jobId);
    if (!job) return false;

    // Cancel if running
    if (
      ["researching", "planning", "spawning", "executing", "collecting"].includes(
        job.status
      )
    ) {
      await this.cancelJob(jobId);
    }

    this.jobs.delete(jobId);
    this.logDebug(`Deleted batch job: ${jobId}`);

    // Delete persistence
    if (this.options.enablePersistence) {
      try {
        const { unlink } = await import("node:fs/promises");
        await unlink(join(this.options.storageDir, `${jobId}.json`));
      } catch {
        // Ignore errors
      }
    }

    return true;
  }

  // ===== MULTI-PHASE EXECUTION =====

  private async executePhases(job: BatchJob): Promise<void> {
    try {
      // Phase 1: Research
      await this.executeResearchPhase(job);
      if (job.cancelled) return;

      // Phase 2: Plan
      await this.executePlanPhase(job);
      if (job.cancelled) return;

      // Phase 3: Spawn Workers
      await this.executeSpawnPhase(job);
      if (job.cancelled) return;

      // Phase 4: Execute
      await this.executeExecutePhase(job);
      if (job.cancelled) return;

      // Phase 5: Collect Results
      await this.executeCollectPhase(job);
      if (job.cancelled) return;

      // Mark as completed
      job.status = job.units.every((u) => u.status === "completed") ? "completed" : "partial";
      job.completedAt = new Date();
      this.activeJobCount--;

      this.emitEvent("completed", job);
      this.logDebug(`Batch job completed: ${job.id}`);

      await this.persistJob(job);
    } catch (error) {
      job.status = "failed";
      job.error = error instanceof Error ? error.message : String(error);
      job.completedAt = new Date();
      this.activeJobCount--;

      this.emitEvent("failed", job, { error });
      this.logDebug(`Batch job failed: ${job.id} - ${job.error}`);

      await this.persistJob(job);
      throw error;
    }
  }

  /**
   * Phase 1: Research - Discover files and analyze complexity
   */
  private async executeResearchPhase(job: BatchJob): Promise<void> {
    const phase = job.phases.research;
    phase.status = "running";
    phase.startedAt = new Date();
    job.currentPhase = "research";

    this.logDebug(`Starting research phase for job: ${job.id}`);

    // Discover target files
    const targets: string[] = [];
    for (const pattern of job.config.targets) {
      try {
        const files = await globby(pattern, {
          gitignore: true,
          ignore: ["node_modules", ".git", "dist", "build"],
        });
        targets.push(...files);
      } catch (error) {
        this.logDebug(`Glob pattern failed: ${pattern} - ${error}`);
      }
    }

    // Remove duplicates
    const uniqueTargets = [...new Set(targets)];

    // Create units for each target
    job.units = uniqueTargets.map((target, index) => ({
      id: `unit_${index}_${randomBytes(4).toString("hex")}`,
      target,
      status: "pending" as BatchUnitStatus,
      retryCount: 0,
    }));

    job.progress.total = job.units.length;

    // Analyze complexity (simplified - could use LLM for deeper analysis)
    const complexity =
      job.units.length <= 10 ? "low" : job.units.length <= 50 ? "medium" : "high";

    job.researchFindings = {
      filesAnalyzed: job.units.length,
      patternsFound: [], // Could be populated by pattern analysis
      recommendations: [
        `Found ${job.units.length} files to process`,
        `Estimated complexity: ${complexity}`,
        `Recommended workers: ${job.config.workers.count}`,
      ],
      estimatedComplexity: complexity,
    };

    // Discover E2E tests if enabled
    if (job.config.testDiscovery?.enabled) {
      const testPatterns = job.config.testDiscovery.testPatterns ?? [
        "**/*.test.ts",
        "**/*.test.js",
        "**/*.spec.ts",
        "**/*.spec.js",
        "**/e2e/**/*.ts",
        "tests/**/*.ts",
      ];

      const testFiles: string[] = [];
      for (const pattern of testPatterns) {
        try {
          const files = await globby(pattern, {
            gitignore: true,
            ignore: ["node_modules", ".git"],
          });
          testFiles.push(...files);
        } catch {
          // Ignore errors
        }
      }

      job.researchFindings.recommendations.push(
        `Found ${testFiles.length} test files for validation`
      );
    }

    phase.status = "completed";
    phase.completedAt = new Date();
    phase.progress = 100;

    this.emitEvent("phase_complete", job, { phase: "research" });
    this.logDebug(`Research phase completed: ${job.units.length} units found`);

    await this.persistJob(job);
  }

  /**
   * Phase 2: Plan - Create execution plan with unit distribution
   */
  private async executePlanPhase(job: BatchJob): Promise<void> {
    const phase = job.phases.plan;
    phase.status = "running";
    phase.startedAt = new Date();
    job.currentPhase = "plan";
    job.status = "planning";

    this.logDebug(`Starting plan phase for job: ${job.id}`);

    const unitCount = job.units.length;
    const workerCount = Math.min(job.config.workers.count, unitCount);

    // Calculate units per worker
    const baseUnitsPerWorker = Math.floor(unitCount / workerCount);
    const remainder = unitCount % workerCount;

    // Create execution order and dependencies
    const executionOrder = job.units.map((u) => u.id);

    // Simple distribution: round-robin with remainder handling
    let unitIndex = 0;
    for (let i = 0; i < workerCount; i++) {
      const unitsForThisWorker = baseUnitsPerWorker + (i < remainder ? 1 : 0);
      const workerUnits = executionOrder.slice(unitIndex, unitIndex + unitsForThisWorker);
      unitIndex += unitsForThisWorker;

      const worker: BatchWorker = {
        id: `worker_${i}_${randomBytes(4).toString("hex")}`,
        status: "pending" as BatchWorkerStatus,
        assignedUnits: workerUnits,
        completedUnits: [],
        failedUnits: [],
      };

      job.workers.push(worker);
    }

    job.executionPlan = {
      unitsPerWorker: baseUnitsPerWorker,
      executionOrder,
      dependencies: {}, // Could analyze imports for dependencies
    };

    phase.status = "completed";
    phase.completedAt = new Date();
    phase.progress = 100;

    this.emitEvent("phase_complete", job, { phase: "plan" });
    this.logDebug(`Plan phase completed: ${workerCount} workers planned`);

    await this.persistJob(job);
  }

  /**
   * Phase 3: Spawn Workers - Create worktrees and spawn agents
   */
  private async executeSpawnPhase(job: BatchJob): Promise<void> {
    const phase = job.phases.spawn;
    phase.status = "running";
    phase.startedAt = new Date();
    job.currentPhase = "spawn";
    job.status = "spawning";

    this.logDebug(`Starting spawn phase for job: ${job.id}`);

    // Initialize agent manager if needed
    if (!this.agentManager) {
      const { SpawnerAgentManager } = await import("./agent-manager.js");
      this.agentManager = new SpawnerAgentManager();
    }

    const workers = job.workers;
    const totalWorkers = workers.length;

    for (let i = 0; i < totalWorkers; i++) {
      if (job.cancelled) break;

      const worker = workers[i]!;
      worker.status = "spawning";

      try {
        // Build worker prompt
        const workerPrompt = this.buildWorkerPrompt(job, worker);

        // Spawn agent for this worker
        const spawnRequest: SpawnAgentRequest = {
          name: `${job.config.name}-worker-${i + 1}`,
          type: job.config.workers.agentType,
          mode: "async",
          prompt: workerPrompt,
          parentId: undefined,
          worktree: job.config.workers.worktreeIsolation
            ? {
                enabled: true,
                baseBranch: job.config.workers.baseBranch,
                preserve: job.config.workers.preserveWorktrees,
              }
            : undefined,
          remote: undefined,
          tokenBudget: job.config.workers.tokenBudget,
          env: undefined,
          cwd: undefined,
          provider: undefined,
          model: undefined,
          timeoutMs: undefined,
        };

        const agent = await this.agentManager.spawn(spawnRequest);

        worker.agentId = agent.config.id;
        worker.status = "running";
        worker.startedAt = new Date();
        worker.worktreePath = agent.worktreePath;
        worker.pid = agent.pid;

        // Mark assigned units
        for (const unitId of worker.assignedUnits) {
          const unit = job.units.find((u) => u.id === unitId);
          if (unit) {
            unit.status = "assigned";
            unit.workerId = worker.id;
            unit.worktreeName = agent.worktreePath?.split("/").pop();
          }
        }

        this.emitEvent("worker_spawned", job, { workerId: worker.id, agentId: agent.config.id });

        phase.progress = Math.round(((i + 1) / totalWorkers) * 100);
        await this.persistJob(job);
      } catch (error) {
        worker.status = "failed";
        worker.error = error instanceof Error ? error.message : String(error);
        this.logDebug(`Failed to spawn worker ${worker.id}: ${worker.error}`);
      }
    }

    phase.status = "completed";
    phase.completedAt = new Date();
    phase.progress = 100;

    this.emitEvent("phase_complete", job, { phase: "spawn" });
    this.logDebug(`Spawn phase completed: ${workers.filter((w) => w.status === "running").length}/${totalWorkers} workers spawned`);

    await this.persistJob(job);
  }

  /**
   * Phase 4: Execute - Monitor workers and track progress
   */
  private async executeExecutePhase(job: BatchJob): Promise<void> {
    const phase = job.phases.execute;
    phase.status = "running";
    phase.startedAt = new Date();
    job.currentPhase = "execute";
    job.status = "executing";

    this.logDebug(`Starting execute phase for job: ${job.id}`);

    if (!this.agentManager) {
      throw new Error("Agent manager not initialized");
    }

    // Set up progress monitoring
    const checkInterval = setInterval(async () => {
      if (job.cancelled || phase.status !== "running") {
        clearInterval(checkInterval);
        return;
      }

      // Check worker statuses
      for (const worker of job.workers) {
        if (!worker.agentId) continue;

        const agent = this.agentManager!.getAgent(worker.agentId);
        if (!agent) {
          // Agent no longer exists - mark as failed
          if (worker.status === "running") {
            worker.status = "failed";
            worker.error = "Agent process terminated unexpectedly";
          }
          continue;
        }

        // Update worker status based on agent status
        if (["completed", "failed", "killed"].includes(agent.status)) {
          if (worker.status === "running") {
            worker.status = agent.status === "completed" ? "completed" : "failed";
            worker.completedAt = new Date();
            worker.tokenUsage = agent.tokenUsage;

            if (agent.status === "failed" && agent.error) {
              worker.error = agent.error.message;
            }

            // Update assigned units
            for (const unitId of worker.assignedUnits) {
              const unit = job.units.find((u) => u.id === unitId);
              if (unit && unit.status === "assigned") {
                unit.status = worker.status === "completed" ? "completed" : "failed";
                unit.completedAt = new Date();
                unit.result = {
                  success: worker.status === "completed",
                  output: agent.output.map((o) => o.content).join("\n"),
                  error: worker.error,
                };
              }
            }

            this.emitEvent("worker_complete", job, { workerId: worker.id, status: worker.status });
          }
        }
      }

      // Update progress
      const completedUnits = job.units.filter((u) => u.status === "completed").length;
      const failedUnits = job.units.filter((u) => u.status === "failed").length;
      job.progress.current = completedUnits + failedUnits;
      job.progress.percentage = Math.round((job.progress.current / job.progress.total) * 100);
      phase.progress = job.progress.percentage;

      // Emit progress event
      this.emitEvent("progress", job, {
        percentage: job.progress.percentage,
        completed: completedUnits,
        failed: failedUnits,
        total: job.progress.total,
      });

      // Check if all workers are done
      const allWorkersDone = job.workers.every((w) =>
        ["completed", "failed", "cancelled"].includes(w.status)
      );

      if (allWorkersDone) {
        clearInterval(checkInterval);
        phase.status = "completed";
        phase.completedAt = new Date();
        this.emitEvent("phase_complete", job, { phase: "execute" });
        this.logDebug(`Execute phase completed: ${completedUnits}/${job.progress.total} units processed`);
      }

      await this.persistJob(job);
    }, 1000);

    // Wait for phase to complete (with timeout)
    const timeoutMs = job.config.workers.timeoutMs * job.workers.length;
    await new Promise<void>((resolve) => {
      const checkDone = setInterval(() => {
        if (phase.status !== "running" || job.cancelled) {
          clearInterval(checkDone);
          resolve();
        }
      }, 500);

      setTimeout(() => {
        clearInterval(checkDone);
        clearInterval(checkInterval);
        if (phase.status === "running") {
          phase.status = "completed";
          resolve();
        }
      }, timeoutMs);
    });

    await this.persistJob(job);
  }

  /**
   * Phase 5: Collect - Gather results and run E2E tests
   */
  private async executeCollectPhase(job: BatchJob): Promise<void> {
    const phase = job.phases.collect;
    phase.status = "running";
    phase.startedAt = new Date();
    job.currentPhase = "collect";
    job.status = "collecting";

    this.logDebug(`Starting collect phase for job: ${job.id}`);

    // Aggregate results
    const completedUnits = job.units.filter((u) => u.status === "completed");
    const failedUnits = job.units.filter((u) => u.status === "failed");

    // Run E2E tests if enabled
    let testResults: { total: number; passed: number; failed: number; } | undefined;
    if (job.config.testDiscovery?.enabled && job.config.testDiscovery.requireTests) {
      testResults = await this.runE2ETests(job);
    }

    // Build results summary
    job.results = {
      totalUnits: job.units.length,
      completedUnits: completedUnits.length,
      failedUnits: failedUnits.length,
      skippedUnits: job.units.filter((u) => u.status === "skipped").length,
      testResults,
    };

    // Create PR if enabled
    if (job.config.prConfig?.enabled && completedUnits.length > 0) {
      const prUrl = await this.createPR(job);
      if (prUrl) {
        job.results.prUrl = prUrl;
      }
    }

    phase.status = "completed";
    phase.completedAt = new Date();
    phase.progress = 100;

    this.emitEvent("phase_complete", job, { phase: "collect" });
    this.logDebug(`Collect phase completed: ${completedUnits.length} units succeeded, ${failedUnits.length} failed`);

    await this.persistJob(job);
  }

  // ===== HELPER METHODS =====

  private buildWorkerPrompt(job: BatchJob, worker: BatchWorker): string {
    const unitTargets = worker.assignedUnits
      .map((unitId) => {
        const unit = job.units.find((u) => u.id === unitId);
        return unit?.target;
      })
      .filter(Boolean);

    return `${job.config.promptTemplate}

Targets to process:
${unitTargets.map((t) => `- ${t}`).join("\n")}

Job: ${job.config.name}
Worker: ${worker.id}
Units: ${worker.assignedUnits.length}`;
  }

  private async runE2ETests(job: BatchJob): Promise<{ total: number; passed: number; failed: number; } | undefined> {
    this.logDebug(`Running E2E tests for job: ${job.id}`);

    // This is a placeholder - actual implementation would run the test command
    // and parse results
    return {
      total: 0,
      passed: 0,
      failed: 0,
    };
  }

  private async createPR(job: BatchJob): Promise<string | undefined> {
    this.logDebug(`Creating PR for job: ${job.id}`);

    // This is a placeholder - actual implementation would use GitHub API
    // to create a PR with all the changes from worktrees
    return undefined;
  }

  private generateJobId(): string {
    const random = randomBytes(8).toString("hex").slice(0, 12);
    return `${BATCH_ID_PREFIX}_${random}`;
  }

  private async ensureStorageDir(): Promise<void> {
    if (this.options.enablePersistence) {
      await mkdir(this.options.storageDir, { recursive: true });
    }
  }

  private async persistJob(job: BatchJob): Promise<void> {
    if (!this.options.enablePersistence) return;

    try {
      const filePath = join(this.options.storageDir, `${job.id}.json`);
      await writeFile(filePath, JSON.stringify(job, null, 2), "utf8");
    } catch (error) {
      this.logDebug(`Failed to persist job: ${error}`);
    }
  }

  private async loadPersistedJobs(): Promise<void> {
    if (!this.options.enablePersistence) return;

    try {
      const { readdir } = await import("node:fs/promises");
      const files = await readdir(this.options.storageDir);
      const jobFiles = files.filter((f) => f.endsWith(".json"));

      for (const file of jobFiles) {
        try {
          const content = await readFile(join(this.options.storageDir, file), "utf8");
          const job = JSON.parse(content) as BatchJob;

          // Convert date strings back to Date objects
          job.createdAt = new Date(job.createdAt);
          if (job.startedAt) job.startedAt = new Date(job.startedAt);
          if (job.completedAt) job.completedAt = new Date(job.completedAt);
          for (const unit of job.units) {
            if (unit.startedAt) unit.startedAt = new Date(unit.startedAt);
            if (unit.completedAt) unit.completedAt = new Date(unit.completedAt);
          }
          for (const worker of job.workers) {
            if (worker.startedAt) worker.startedAt = new Date(worker.startedAt);
            if (worker.completedAt) worker.completedAt = new Date(worker.completedAt);
          }

          this.jobs.set(job.id, job);
        } catch (error) {
          this.logDebug(`Failed to load job file: ${file} - ${error}`);
        }
      }

      this.logDebug(`Loaded ${this.jobs.size} persisted jobs`);
    } catch (error) {
      this.logDebug(`Failed to load persisted jobs: ${error}`);
    }
  }

  private emitEvent(
    type: BatchJobEvent["type"],
    job: BatchJob,
    data?: Record<string, unknown>
  ): void {
    const event: BatchJobEvent = {
      jobId: job.id,
      type,
      timestamp: new Date(),
      data,
    };

    this.emit("batch:event", event, job);
    this.emit(`batch:${type}`, event, job);

    for (const listener of this.eventListeners) {
      try {
        listener(event, job);
      } catch (error) {
        this.logDebug(`Event listener error: ${error}`);
      }
    }
  }

  private logDebug(message: string): void {
    if (this.options.debug) {
      console.log(`[BatchManager] ${message}`);
    }
  }

  private isRecent(date?: Date): boolean {
    if (!date) return false;
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    return date > oneHourAgo;
  }

  // ===== EVENT HANDLING =====

  onBatchEvent(listener: BatchJobEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      const index = this.eventListeners.indexOf(listener);
      if (index > -1) {
        this.eventListeners.splice(index, 1);
      }
    };
  }

  // ===== INITIALIZATION =====

  async initialize(): Promise<void> {
    await this.ensureStorageDir();
    await this.loadPersistedJobs();
    this.logDebug("BatchManager initialized");
  }
}

// Global instance for singleton pattern
let globalBatchManager: BatchManager | undefined;

export function getGlobalBatchManager(options?: BatchManagerOptions): BatchManager {
  if (!globalBatchManager) {
    globalBatchManager = new BatchManager(options);
  }
  return globalBatchManager;
}

export function setGlobalBatchManager(manager: BatchManager): void {
  globalBatchManager = manager;
}
