/**
 * mRoute CLI - Tasks Command (alias: bashes)
 * Task management, monitoring, and control
 */

import { spawn } from "node:child_process";
import type { Command, CommandContext, CommandResult } from "../types.js";
import { output } from "../output.js";
import { confirm, input } from "../prompt.js";
import type { Task, TaskCreateOptions, TaskType } from "@mroute/core";

// Valid task types from TaskManager
const VALID_TASK_TYPES: TaskType[] = [
  "local_bash",
  "local_agent",
  "remote_agent",
  "in_process_teammate",
  "local_workflow",
  "monitor_mcp",
  "dream",
];

// Task type display names
const TASK_TYPE_NAMES: Record<TaskType, string> = {
  local_bash: "Bash",
  local_agent: "Agent",
  remote_agent: "Remote",
  in_process_teammate: "Swarm",
  local_workflow: "Workflow",
  monitor_mcp: "MCP Monitor",
  dream: "Dream",
};

// Task status colors
const STATUS_COLORS: Record<string, (text: string) => string> = {
  pending: output.dim,
  running: output.highlight,
  completed: output.success,
  failed: output.error,
  killed: output.warning,
  cancelled: output.dim,
};

// Get TaskManager (lazy load to avoid initialization issues)
async function getTaskManager() {
  const { getGlobalTaskManager } = await import("@mroute/core");
  return getGlobalTaskManager();
}

// List all tasks
async function listTasksAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();
  const filter = ctx.flags.background
    ? { isBackground: true }
    : ctx.flags.running
      ? { status: "running" as const }
      : undefined;

  const tasks = taskManager.getTasks(filter);

  if (tasks.length === 0) {
    output.printInfo("No tasks found");
    if (!filter) {
      output.printInfo('Run "mroute tasks create" to create a task');
    }
    return { success: true };
  }

  if (ctx.flags.json) {
    return { success: true, data: tasks };
  }

  // Show summary
  const stats = taskManager.getStats();
  output.writeln(output.bold(`Tasks: ${stats.running} running, ${stats.total} total`));
  if (stats.stalled > 0) {
    output.writeln(output.warning(`  Warning: ${stats.stalled} stalled tasks detected`));
  }
  output.writeln();

  // Show table
  output.printTable({
    columns: [
      { key: "id", header: "ID", width: 16 },
      { key: "type", header: "Type", width: 12 },
      { key: "name", header: "Name", width: 25 },
      { key: "status", header: "Status", width: 12 },
      { key: "progress", header: "Progress", width: 10, align: "right" },
    ],
    data: tasks.slice(0, 20).map((t) => {
      const statusColor = STATUS_COLORS[t.status] || output.dim;
      return {
        id: t.id.slice(0, 15),
        type: TASK_TYPE_NAMES[t.type],
        name: t.name.slice(0, 24),
        status: statusColor(t.status),
        progress: `${t.progress.current}%`,
      };
    }),
  });

  if (tasks.length > 20) {
    output.writeln(output.dim(`  ... and ${tasks.length - 20} more tasks`));
  }

  return { success: true };
}

// Create a new task
async function createTaskAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();

  // Get task type
  const typeArg = ctx.args[0] as TaskType;

  if (!typeArg || !VALID_TASK_TYPES.includes(typeArg)) {
    output.printError(`Invalid or missing task type`);
    output.writeln();
    output.writeln(output.bold("Valid types:"));
    for (const type of VALID_TASK_TYPES) {
      output.writeln(`  ${output.highlight(type.padEnd(20))} ${TASK_TYPE_NAMES[type]}`);
    }
    return { success: false, exitCode: 1 };
  }

  // Get command for bash tasks
  let command: string | undefined;
  let args: string[] | undefined;
  let name: string;

  if (typeArg === "local_bash") {
    command = ctx.args[1];
    if (!command) {
      command = await input({ message: "Command to execute:" });
    }
    if (!command) {
      output.printError("Command is required for bash tasks");
      return { success: false, exitCode: 1 };
    }
    args = ctx.args.slice(2);
    name = command.split(" ")[0] ?? "bash-task";
  } else {
    name = ctx.args[1] || (await input({ message: "Task name:" }));
    if (!name) {
      output.printError("Task name is required");
      return { success: false, exitCode: 1 };
    }
  }

  const isBackground = (ctx.flags.background as boolean | undefined) || false;

  const options: TaskCreateOptions = {
    type: typeArg,
    name,
    command,
    args,
    cwd: ctx.flags.cwd as string | undefined,
    isBackground,
    tags: ctx.flags.tag ? [(ctx.flags.tag as string)] : [],
  };

  const task = taskManager.createTask(options);
  output.printSuccess(`Created task: ${task.id}`);
  output.printInfo(`Type: ${TASK_TYPE_NAMES[typeArg]}`);
  output.printInfo(`Name: ${task.name}`);

  // Auto-start unless --no-start flag
  if (!ctx.flags["no-start"]) {
    await taskManager.startTask(task.id);
    output.printSuccess(`Task started: ${task.id}`);

    if (isBackground) {
      output.printInfo("Running in background. Use 'mroute tasks list' to check status.");
    } else if (typeArg === "local_bash") {
      // Stream output for foreground bash tasks
      await streamTaskOutput(task.id);
    }
  }

  return { success: true, data: task };
}

// Stream task output to console
async function streamTaskOutput(taskId: string): Promise<void> {
  const taskManager = await getTaskManager();

  return new Promise((resolve) => {
    const unsubscribe = taskManager.onTaskEvent((event, task) => {
      if (task.id !== taskId) return;

      if (event.type === "output" && event.data) {
        const data = event.data as { stdout?: string; stderr?: string };
        if (data.stdout) process.stdout.write(data.stdout);
        if (data.stderr) process.stderr.write(data.stderr);
      }

      if (["completed", "failed", "killed", "cancelled"].includes(event.type)) {
        unsubscribe();
        resolve();
      }
    });

    // Timeout after 5 minutes of no activity
    setTimeout(() => {
      unsubscribe();
      resolve();
    }, 5 * 60 * 1000);
  });
}

// Show task details
async function showTaskAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();
  const taskId = ctx.args[0];

  if (!taskId) {
    output.printError("Task ID required");
    return { success: false, exitCode: 1 };
  }

  const task = taskManager.getTask(taskId);
  if (!task) {
    output.printError(`Task not found: ${taskId}`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.json) {
    return { success: true, data: task };
  }

  const statusColor = STATUS_COLORS[task.status] || output.dim;

  output.writeln(output.bold(`Task: ${task.name}`));
  output.writeln(output.dim(`ID: ${task.id}`));
  output.writeln();

  const lines = [
    `Type: ${TASK_TYPE_NAMES[task.type]}`,
    `Status: ${statusColor(task.status)}`,
    `Progress: ${task.progress.current}/${task.progress.total}%`,
    `Background: ${task.isBackground ? "Yes" : "No"}`,
    `Created: ${task.createdAt.toLocaleString()}`,
  ];

  if (task.startedAt) {
    lines.push(`Started: ${task.startedAt.toLocaleString()}`);
  }

  if (task.completedAt) {
    lines.push(`Completed: ${task.completedAt.toLocaleString()}`);
  }

  if (task.command) {
    lines.push(`Command: ${task.command} ${task.args?.join(" ") ?? ""}`);
  }

  if (task.progress.message) {
    lines.push(`Message: ${task.progress.message}`);
  }

  if (task.error) {
    lines.push(`Error: ${output.error(task.error)}`);
  }

  output.printBox(lines.join("\n"), "Details");

  // Show output if available
  if (task.output.stdout || task.output.stderr) {
    output.writeln();
    output.writeln(output.bold("Output:"));

    if (task.output.stdout) {
      output.writeln(output.dim("--- stdout ---"));
      output.writeln(task.output.stdout.slice(-2000)); // Last 2000 chars
    }

    if (task.output.stderr) {
      output.writeln(output.dim("--- stderr ---"));
      output.writeln(task.output.stderr.slice(-2000));
    }
  }

  return { success: true };
}

// Stop/kill a task
async function stopTaskAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();
  const taskId = ctx.args[0];
  const signal = (ctx.flags.signal as "SIGTERM" | "SIGKILL") ?? "SIGTERM";

  if (!taskId) {
    output.printError("Task ID required");
    return { success: false, exitCode: 1 };
  }

  const task = taskManager.getTask(taskId);
  if (!task) {
    output.printError(`Task not found: ${taskId}`);
    return { success: false, exitCode: 1 };
  }

  if (task.status !== "running" && task.status !== "pending") {
    output.printWarning(`Task is already ${task.status}`);
    return { success: true };
  }

  if (ctx.flags.force || signal === "SIGKILL") {
    if (ctx.interactive && !ctx.flags.yes) {
      const confirmed = await confirm({
        message: `Force kill task "${task.name}"?`,
        default: false,
      });
      if (!confirmed) {
        output.printInfo("Cancelled");
        return { success: true };
      }
    }
  }

  await taskManager.stopTask(taskId, signal);
  output.printSuccess(`Task stopped: ${task.name} (${taskId})`);

  return { success: true };
}

// Cancel a task
async function cancelTaskAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();
  const taskId = ctx.args[0];

  if (!taskId) {
    output.printError("Task ID required");
    return { success: false, exitCode: 1 };
  }

  const task = taskManager.getTask(taskId);
  if (!task) {
    output.printError(`Task not found: ${taskId}`);
    return { success: false, exitCode: 1 };
  }

  if (task.status !== "running" && task.status !== "pending") {
    output.printWarning(`Task is already ${task.status}`);
    return { success: true };
  }

  await taskManager.cancelTask(taskId);
  output.printSuccess(`Task cancelled: ${task.name} (${taskId})`);

  return { success: true };
}

// Monitor tasks in real-time
async function monitorTasksAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();

  output.writeln(output.bold("Monitoring tasks (Press 'q' to quit)..."));
  output.writeln();

  // Initial display
  const displayTasks = () => {
    // Clear screen (ANSI escape sequence)
    process.stdout.write("\x1Bc");

    const stats = taskManager.getStats();
    output.writeln(output.bold(`Tasks - Running: ${stats.running} | Total: ${stats.total} | Stalled: ${stats.stalled}`));
    output.writeln();

    const running = taskManager.getRunningTasks();
    if (running.length === 0) {
      output.printInfo("No running tasks");
    } else {
      output.printTable({
        columns: [
          { key: "id", header: "ID", width: 16 },
          { key: "type", header: "Type", width: 12 },
          { key: "name", header: "Name", width: 25 },
          { key: "progress", header: "Progress", width: 10, align: "right" },
          { key: "activity", header: "Last Activity", width: 15 },
        ],
        data: running.map((t) => ({
          id: t.id.slice(0, 15),
          type: TASK_TYPE_NAMES[t.type],
          name: t.name.slice(0, 24),
          progress: `${t.progress.current}%`,
          activity: formatElapsed(t.lastActivityAt),
        })),
      });
    }
  };

  displayTasks();

  // Update every 2 seconds
  const interval = setInterval(displayTasks, 2000);

  // Listen for 'q' key
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on("data", (data) => {
    if (data.toString() === "q") {
      clearInterval(interval);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      output.writeln();
      output.printInfo("Monitoring stopped");
      process.exit(0);
    }
  });

  // Keep running
  return new Promise(() => {
    // Never resolves - user must press 'q'
  });
}

// Run a bash command as a task (convenience)
async function bashAction(ctx: CommandContext): Promise<CommandResult> {
  const taskManager = await getTaskManager();

  // Join all args as the command
  const command = ctx.args.join(" ");
  if (!command) {
    output.printError("Command required");
    output.printInfo('Usage: mroute tasks bash "echo hello"');
    return { success: false, exitCode: 1 };
  }

  const task = taskManager.createTask({
    type: "local_bash",
    name: command.split(" ")[0] ?? "bash",
    command,
    isBackground: !!(ctx.flags.background || false),
  });

  output.printSuccess(`Created bash task: ${task.id}`);

  await taskManager.startTask(task.id);

  if (ctx.flags.background) {
    output.printInfo("Running in background");
  } else {
    await streamTaskOutput(task.id);

    // Show final status
    const finalTask = taskManager.getTask(task.id);
    if (finalTask?.status === "completed") {
      output.printSuccess(`Task completed (exit code: ${finalTask.output.exitCode ?? 0})`);
    } else if (finalTask?.status === "failed") {
      output.printError(`Task failed: ${finalTask.error}`);
      return { success: false, exitCode: 1 };
    }
  }

  return { success: true, data: task };
}

// Format elapsed time
function formatElapsed(date: Date): string {
  const elapsed = Date.now() - date.getTime();
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

// Main tasks action
async function tasksAction(ctx: CommandContext): Promise<CommandResult> {
  if (ctx.args.length === 0) {
    // Default: show list
    return listTasksAction(ctx);
  }

  return { success: false, exitCode: 1, message: `Unknown subcommand: ${ctx.args[0]}` };
}

// Command definition
export const tasksCommand: Command = {
  name: "tasks",
  description: "Task management and monitoring",
  category: "utility",
  aliases: ["bashes"],
  options: [
    { name: "background", short: "b", description: "Run in background", type: "boolean" },
    { name: "json", description: "Output in JSON", type: "boolean" },
    { name: "running", description: "Show only running tasks", type: "boolean" },
    { name: "force", short: "f", description: "Force kill", type: "boolean" },
    { name: "yes", short: "y", description: "Auto-confirm", type: "boolean" },
    { name: "cwd", description: "Working directory", type: "string" },
    { name: "tag", description: "Add tag to task", type: "string" },
    { name: "signal", description: "Signal to send (SIGTERM/SIGKILL)", type: "string" },
    { name: "no-start", description: "Create but don't start", type: "boolean" },
  ],
  subcommands: [
    {
      name: "list",
      description: "List all tasks",
      aliases: ["ls"],
      options: [
        { name: "json", description: "Output in JSON", type: "boolean" },
        { name: "background", description: "Show only background tasks", type: "boolean" },
        { name: "running", description: "Show only running tasks", type: "boolean" },
      ],
      action: listTasksAction,
    },
    {
      name: "create",
      description: "Create a new task",
      options: [
        { name: "background", short: "b", description: "Run in background", type: "boolean" },
        { name: "cwd", description: "Working directory", type: "string" },
        { name: "tag", description: "Add tag", type: "string" },
        { name: "no-start", description: "Don't auto-start", type: "boolean" },
      ],
      action: createTaskAction,
    },
    {
      name: "show",
      description: "Show task details",
      aliases: ["info", "get"],
      options: [{ name: "json", description: "Output in JSON", type: "boolean" }],
      action: showTaskAction,
    },
    {
      name: "stop",
      description: "Stop/kill a task",
      aliases: ["kill"],
      options: [
        { name: "force", short: "f", description: "Force kill (SIGKILL)", type: "boolean" },
        { name: "yes", short: "y", description: "Auto-confirm", type: "boolean" },
        { name: "signal", description: "Signal to send", type: "string" },
      ],
      action: stopTaskAction,
    },
    {
      name: "cancel",
      description: "Cancel a task gracefully",
      action: cancelTaskAction,
    },
    {
      name: "monitor",
      description: "Monitor tasks in real-time",
      aliases: ["watch", "top"],
      action: monitorTasksAction,
    },
    {
      name: "bash",
      description: "Run a bash command as a task",
      options: [{ name: "background", short: "b", description: "Run in background", type: "boolean" }],
      action: bashAction,
    },
  ],
  examples: [
    { command: "mroute tasks", description: "List all tasks" },
    { command: "mroute tasks list --running", description: "List running tasks" },
    { command: 'mroute tasks bash "echo hello"', description: "Run bash command" },
    { command: "mroute tasks create local_bash -- ls -la", description: "Create bash task" },
    { command: "mroute tasks stop bsh_abc123", description: "Stop a task" },
    { command: "mroute tasks show bsh_abc123", description: "Show task details" },
    { command: "mroute tasks monitor", description: "Monitor in real-time" },
    { command: "mroute bashes", description: "Alias for 'tasks'" },
  ],
  action: tasksAction,
};
