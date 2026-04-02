/**
 * Task Manager - Centralized task execution and management
 * Supports: local_bash, local_agent, remote_agent, in_process_teammate,
 *             local_workflow, monitor_mcp, dream
 */

import { randomBytes } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import type {
  Task,
  TaskType,
  TaskStatus,
  TaskCreateOptions,
  TaskFilter,
  TaskStats,
  TaskEvent,
  TaskEventListener,
  TaskProgress,
  TaskOutput,
} from "./types.js";

// Task ID prefix map
const TASK_ID_PREFIXES: Record<TaskType, string> = {
  local_bash: "bsh",
  local_agent: "agt",
  remote_agent: "rem",
  in_process_teammate: "swm",
  local_workflow: "wfl",
  monitor_mcp: "mcp",
  dream: "drm",
};

// Default stall threshold (45 seconds)
const DEFAULT_STALL_THRESHOLD_MS = 45000;

// Eviction threshold (keep last N completed tasks)
const DEFAULT_MAX_COMPLETED_TASKS = 100;

export interface TaskManagerOptions {
  maxCompletedTasks?: number;
  defaultStallThresholdMs?: number;
  enableEviction?: boolean;
}

export class TaskManager extends EventEmitter {
  private tasks = new Map<string, Task>();
  private processes = new Map<string, ChildProcess>();
  private eventListeners: TaskEventListener[] = [];
  private stallCheckInterval?: NodeJS.Timeout;
  private options: Required<TaskManagerOptions>;

  constructor(options: TaskManagerOptions = {}) {
    super();
    this.options = {
      maxCompletedTasks: options.maxCompletedTasks ?? DEFAULT_MAX_COMPLETED_TASKS,
      defaultStallThresholdMs: options.defaultStallThresholdMs ?? DEFAULT_STALL_THRESHOLD_MS,
      enableEviction: options.enableEviction ?? true,
    };

    // Start stall detection
    this.startStallDetection();
  }

  // Generate prefixed random task ID
  private generateTaskId(type: TaskType): string {
    const prefix = TASK_ID_PREFIXES[type];
    const random = randomBytes(8).toString("hex").slice(0, 12);
    return `${prefix}_${random}`;
  }

  // Create a new task
  createTask(options: TaskCreateOptions): Task {
    const id = this.generateTaskId(options.type);
    const now = new Date();

    const task: Task = {
      id,
      type: options.type,
      status: "pending",
      name: options.name,
      description: options.description,
      command: options.command,
      args: options.args,
      cwd: options.cwd,
      env: options.env,
      createdAt: now,
      progress: {
        current: 0,
        total: 100,
        message: "Pending...",
        toolUses: 0,
      },
      output: {
        stdout: "",
        stderr: "",
      },
      isBackground: options.isBackground ?? false,
      stallThresholdMs: options.stallThresholdMs ?? this.options.defaultStallThresholdMs,
      lastActivityAt: now,
      parentTaskId: options.parentTaskId,
      childTaskIds: [],
      tags: options.tags ?? [],
      metadata: options.metadata,
    };

    // Track child relationship
    if (task.parentTaskId) {
      const parent = this.tasks.get(task.parentTaskId);
      if (parent) {
        parent.childTaskIds.push(id);
      }
    }

    this.tasks.set(id, task);
    this.emitEvent("created", task);

    return task;
  }

  // Start a task
  async startTask(id: string): Promise<Task> {
    const task = this.tasks.get(id);
    if (!task) {
      throw new Error(`Task not found: ${id}`);
    }

    if (task.status !== "pending") {
      throw new Error(`Cannot start task with status: ${task.status}`);
    }

    task.status = "running";
    task.startedAt = new Date();
    task.lastActivityAt = task.startedAt;
    task.progress.message = "Running...";

    this.emitEvent("started", task);

    // Execute based on task type
    if (task.type === "local_bash" && task.command) {
      await this.executeBashTask(task);
    } else if (task.type === "local_workflow") {
      await this.executeWorkflowTask(task);
    } else if (task.type === "dream") {
      await this.executeDreamTask(task);
    } else if (task.type === "monitor_mcp") {
      await this.executeMcpMonitorTask(task);
    }
    // Other task types are handled externally

    return task;
  }

  // Execute bash task with stall detection
  private async executeBashTask(task: Task): Promise<void> {
    return new Promise((resolve) => {
      if (!task.command) {
        task.status = "failed";
        task.error = "No command specified";
        this.emitEvent("failed", task);
        resolve();
        return;
      }

      const child = spawn(task.command, task.args ?? [], {
        cwd: task.cwd,
        env: { ...process.env, ...task.env },
        shell: true,
        stdio: ["pipe", "pipe", "pipe"],
      });

      this.processes.set(task.id, child);

      let stdout = "";
      let stderr = "";

      child.stdout?.on("data", (data: Buffer) => {
        const chunk = data.toString();
        stdout += chunk;
        task.output.stdout = stdout;
        task.lastActivityAt = new Date();
        this.emitEvent("output", task, { stdout: chunk });
      });

      child.stderr?.on("data", (data: Buffer) => {
        const chunk = data.toString();
        stderr += chunk;
        task.output.stderr = stderr;
        task.lastActivityAt = new Date();
        this.emitEvent("output", task, { stderr: chunk });
      });

      child.on("error", (error) => {
        task.status = "failed";
        task.error = error.message;
        task.completedAt = new Date();
        this.processes.delete(task.id);
        this.emitEvent("failed", task);
        resolve();
      });

      child.on("close", (code) => {
        task.output.exitCode = code ?? 0;
        task.completedAt = new Date();
        this.processes.delete(task.id);

        if (code === 0) {
          task.status = "completed";
          task.progress.current = 100;
          task.progress.message = "Completed";
          this.emitEvent("completed", task);
        } else {
          task.status = "failed";
          task.error = `Process exited with code ${code}`;
          this.emitEvent("failed", task);
        }
        resolve();
      });
    });
  }

  // Execute workflow task
  private async executeWorkflowTask(task: Task): Promise<void> {
    // Workflow execution is handled externally via hooks
    task.progress.message = "Workflow started...";
    this.emitEvent("progress", task);
  }

  // Execute dream task (memory consolidation)
  private async executeDreamTask(task: Task): Promise<void> {
    task.progress.message = "Consolidating memories...";
    task.progress.current = 50;
    this.emitEvent("progress", task);

    // Simulate dream work
    await new Promise((resolve) => setTimeout(resolve, 2000));

    task.status = "completed";
    task.progress.current = 100;
    task.progress.message = "Memory consolidation complete";
    task.completedAt = new Date();
    this.emitEvent("completed", task);
  }

  // Execute MCP monitor task
  private async executeMcpMonitorTask(task: Task): Promise<void> {
    task.progress.message = "Monitoring MCP...";
    this.emitEvent("progress", task);

    // Monitor runs until cancelled
    // Status remains running until manually stopped
  }

  // Stop/kill a task
  async stopTask(id: string, signal: "SIGTERM" | "SIGKILL" = "SIGTERM"): Promise<Task> {
    const task = this.tasks.get(id);
    if (!task) {
      throw new Error(`Task not found: ${id}`);
    }

    if (task.status !== "running" && task.status !== "pending") {
      throw new Error(`Cannot stop task with status: ${task.status}`);
    }

    // Kill child process if exists
    const child = this.processes.get(id);
    if (child) {
      child.kill(signal);
      this.processes.delete(id);
    }

    // Stop child tasks
    for (const childId of task.childTaskIds) {
      const child = this.tasks.get(childId);
      if (child && (child.status === "running" || child.status === "pending")) {
        await this.stopTask(childId, signal);
      }
    }

    task.status = "killed";
    task.completedAt = new Date();
    task.error = `Killed with signal ${signal}`;
    this.emitEvent("killed", task);

    return task;
  }

  // Cancel a task (graceful stop)
  async cancelTask(id: string): Promise<Task> {
    const task = this.tasks.get(id);
    if (!task) {
      throw new Error(`Task not found: ${id}`);
    }

    if (task.status !== "running" && task.status !== "pending") {
      throw new Error(`Cannot cancel task with status: ${task.status}`);
    }

    // Kill child process if exists
    const child = this.processes.get(id);
    if (child) {
      child.kill("SIGTERM");
      this.processes.delete(id);
    }

    task.status = "cancelled";
    task.completedAt = new Date();
    task.error = "Cancelled by user";
    this.emitEvent("cancelled", task);

    return task;
  }

  // Update task progress
  updateProgress(id: string, progress: Partial<TaskProgress>): Task {
    const task = this.tasks.get(id);
    if (!task) {
      throw new Error(`Task not found: ${id}`);
    }

    Object.assign(task.progress, progress);
    task.lastActivityAt = new Date();
    this.emitEvent("progress", task);

    return task;
  }

  // Append task output
  appendOutput(id: string, output: Partial<TaskOutput>): Task {
    const task = this.tasks.get(id);
    if (!task) {
      throw new Error(`Task not found: ${id}`);
    }

    if (output.stdout) {
      task.output.stdout += output.stdout;
    }
    if (output.stderr) {
      task.output.stderr += output.stderr;
    }
    if (output.exitCode !== undefined) {
      task.output.exitCode = output.exitCode;
    }
    task.lastActivityAt = new Date();
    this.emitEvent("output", task);

    return task;
  }

  // Get task by ID
  getTask(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  // Get all tasks
  getAllTasks(): Task[] {
    return Array.from(this.tasks.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }

  // Get tasks with filter
  getTasks(filter?: TaskFilter): Task[] {
    let tasks = this.getAllTasks();

    if (filter) {
      if (filter.status) {
        const statuses = Array.isArray(filter.status) ? filter.status : [filter.status];
        tasks = tasks.filter((t) => statuses.includes(t.status));
      }

      if (filter.type) {
        const types = Array.isArray(filter.type) ? filter.type : [filter.type];
        tasks = tasks.filter((t) => types.includes(t.type));
      }

      if (filter.isBackground !== undefined) {
        tasks = tasks.filter((t) => t.isBackground === filter.isBackground);
      }

      if (filter.tags && filter.tags.length > 0) {
        tasks = tasks.filter((t) => filter.tags?.some((tag) => t.tags.includes(tag)));
      }

      if (filter.before) {
        tasks = tasks.filter((t) => t.createdAt < filter.before!);
      }

      if (filter.after) {
        tasks = tasks.filter((t) => t.createdAt > filter.after!);
      }
    }

    return tasks;
  }

  // Get running tasks
  getRunningTasks(): Task[] {
    return this.getTasks({ status: "running" });
  }

  // Get background tasks
  getBackgroundTasks(): Task[] {
    return this.getTasks({ isBackground: true });
  }

  // Get task statistics
  getStats(): TaskStats {
    const all = this.getAllTasks();
    const byStatus: Record<TaskStatus, number> = {
      pending: 0,
      running: 0,
      completed: 0,
      failed: 0,
      killed: 0,
      cancelled: 0,
    };
    const byType: Partial<Record<TaskType, number>> = {};

    for (const task of all) {
      byStatus[task.status]++;
      byType[task.type] = (byType[task.type] || 0) + 1;
    }

    const stalled = all.filter((t) => t.status === "running" && this.isTaskStalled(t)).length;

    return {
      total: all.length,
      byStatus,
      byType: byType as Record<TaskType, number>,
      running: byStatus.running,
      background: all.filter((t) => t.isBackground).length,
      stalled,
    };
  }

  // Check if task is stalled
  private isTaskStalled(task: Task): boolean {
    if (task.status !== "running") return false;
    const elapsed = Date.now() - task.lastActivityAt.getTime();
    return elapsed > task.stallThresholdMs;
  }

  // Start stall detection
  private startStallDetection(): void {
    this.stallCheckInterval = setInterval(() => {
      for (const task of this.tasks.values()) {
        if (task.status === "running" && this.isTaskStalled(task)) {
          this.emitEvent("stalled", task);

          // Auto-kill stalled local_bash tasks
          if (task.type === "local_bash") {
            this.stopTask(task.id, "SIGKILL").catch(() => {
              // Ignore errors
            });
          }
        }
      }
    }, 5000); // Check every 5 seconds
  }

  // Stop stall detection
  private stopStallDetection(): void {
    if (this.stallCheckInterval) {
      clearInterval(this.stallCheckInterval);
      this.stallCheckInterval = undefined;
    }
  }

  // Add event listener
  onTaskEvent(listener: TaskEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      const index = this.eventListeners.indexOf(listener);
      if (index > -1) {
        this.eventListeners.splice(index, 1);
      }
    };
  }

  // Emit event
  private emitEvent(type: TaskEvent["type"], task: Task, data?: unknown): void {
    const event: TaskEvent = {
      taskId: task.id,
      type,
      timestamp: new Date(),
      data,
    };

    for (const listener of this.eventListeners) {
      try {
        listener(event, task);
      } catch {
        // Ignore listener errors
      }
    }

    this.emit("task:event", event, task);
  }

  // Evict old completed tasks
  evictOldTasks(): number {
    const completed = this.getTasks({
      status: ["completed", "failed", "killed", "cancelled"],
    });

    if (completed.length <= this.options.maxCompletedTasks) {
      return 0;
    }

    // Sort by completion date, oldest first
    const sorted = completed.sort(
      (a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0)
    );

    const toEvict = sorted.slice(0, completed.length - this.options.maxCompletedTasks);
    let evicted = 0;

    for (const task of toEvict) {
      // Don't evict if it has running children
      const hasRunningChildren = task.childTaskIds.some((id) => {
        const child = this.tasks.get(id);
        return child && child.status === "running";
      });

      if (!hasRunningChildren) {
        this.tasks.delete(task.id);
        evicted++;
      }
    }

    return evicted;
  }

  // Clean up all tasks
  async cleanup(): Promise<void> {
    // Stop all running tasks
    const running = this.getRunningTasks();
    await Promise.all(running.map((t) => this.stopTask(t.id).catch(() => null)));

    this.stopStallDetection();
    this.tasks.clear();
    this.processes.clear();
    this.eventListeners = [];
    this.removeAllListeners();
  }

  // Dispose
  async dispose(): Promise<void> {
    await this.cleanup();
  }
}

// Singleton instance
let globalTaskManager: TaskManager | undefined;

export function getGlobalTaskManager(): TaskManager {
  if (!globalTaskManager) {
    globalTaskManager = new TaskManager();
  }
  return globalTaskManager;
}

export function resetGlobalTaskManager(): void {
  if (globalTaskManager) {
    globalTaskManager.dispose();
    globalTaskManager = undefined;
  }
}

// Re-export types for subpath consumers
export type {
  Task,
  TaskType,
  TaskStatus,
  TaskCreateOptions,
  TaskFilter,
  TaskStats,
  TaskEvent,
  TaskEventListener,
  TaskProgress,
  TaskOutput,
} from "./types.js";
