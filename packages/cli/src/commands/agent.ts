/**
 * mRoute CLI - Agent Command
 * Comprehensive agent lifecycle management with interactive features
 */

import { spawn } from 'node:child_process';
import { AgentManager, type SpawnAgentRequest, type SpawnerAgentMode, type SpawnerAgentType, type SpawnerAgentStatus, type SpawnerAgentOutput } from '@mroute/core';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, Spinner } from '../output.js';
import { select, input, confirm, number } from '../prompt.js';

// Global agent manager instance
let agentManager: AgentManager | null = null;

function getSpawnerAgentManager(): AgentManager {
  if (!agentManager) {
    agentManager = new AgentManager();

    // Set up event listeners
    agentManager.on('agent:spawned', ({ agentId, config }: { agentId: string; config: { name: string } }) => {
      if (output.isDebug()) {
        output.printDebug(`Agent spawned: ${config.name} (${agentId})`);
      }
    });

    agentManager.on('agent:started', ({ agentId, pid }: { agentId: string; pid?: number }) => {
      if (output.isDebug()) {
        output.printDebug(`Agent started: ${agentId} (PID: ${pid ?? 'N/A'})`);
      }
    });

    agentManager.on('agent:completed', ({ agentId }: { agentId: string }) => {
      if (output.isDebug()) {
        output.printDebug(`Agent completed: ${agentId}`);
      }
    });

    agentManager.on('agent:failed', ({ agentId, error }: { agentId: string; error: Error }) => {
      if (output.isDebug()) {
        output.printDebug(`Agent failed: ${agentId} - ${error.message}`);
      }
    });
  }
  return agentManager;
}

// ============================================
// Subcommand Actions
// ============================================

async function listAgentsAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();
  const agents = manager.listAgents();

  if (agents.length === 0) {
    output.printInfo('No agents running');
    output.printInfo('Run mroute agent spawn to create an agent');
    return { success: true };
  }

  if (ctx.flags.json) {
    return {
      success: true,
      data: agents.map(a => ({
        id: a.config.id,
        name: a.config.name,
        type: a.config.type,
        mode: a.config.mode,
        status: a.status,
        createdAt: a.config.createdAt,
        startedAt: a.startedAt,
        completedAt: a.completedAt,
        tokenUsage: a.tokenUsage,
        parentId: a.config.parentId,
        children: a.children,
      })),
    };
  }

  const running = agents.filter((a: { status: string }) => a.status === 'running').length;
  output.writeln();
  output.writeln(output.bold(`Agents: ${running} running, ${agents.length} total`));
  output.writeln();

  output.printTable({
    columns: [
      { key: 'name', header: 'Name', width: 20 },
      { key: 'type', header: 'Type', width: 12 },
      { key: 'mode', header: 'Mode', width: 10 },
      { key: 'status', header: 'Status', width: 12 },
      { key: 'tokens', header: 'Tokens', width: 12, align: 'right' },
      { key: 'id', header: 'ID', width: 16 },
    ],
    data: agents.map((a: { config: { name: string; type: string; mode: string; id: string }; status: string; tokenUsage: { totalTokens: number } }) => ({
      name: a.config.name.slice(0, 18),
      type: a.config.type,
      mode: a.config.mode,
      status: formatStatus(a.status as SpawnerAgentStatus),
      tokens: formatTokens(a.tokenUsage.totalTokens),
      id: a.config.id.slice(0, 14) + '...',
    })),
  });

  output.writeln();
  output.writeln(output.dim('Run mroute agent status <id> for detailed info'));

  return { success: true };
}

async function spawnAgentAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();

  // Get configuration from flags or interactive prompts
  let type = (ctx.flags.type as SpawnerAgentType) || 'coder' as SpawnerAgentType;
  let mode = (ctx.flags.mode as SpawnerAgentMode) || 'async' as SpawnerAgentMode;
  let name = ctx.flags.name as string | undefined;
  const prompt = ctx.flags.prompt as string | undefined;
  const parentId = ctx.flags.parent as string | undefined;
  const bg = ctx.flags.bg === true;
  const remote = ctx.flags.remote as string | undefined;

  // Interactive mode if no prompt provided
  if (!prompt && ctx.interactive) {
    // Select agent type
    const typeChoices = [
      { value: 'coder' as SpawnerAgentType, label: 'Coder', hint: 'Writes and edits code' },
      { value: 'reviewer' as SpawnerAgentType, label: 'Reviewer', hint: 'Reviews code quality' },
      { value: 'architect' as SpawnerAgentType, label: 'Architect', hint: 'Designs systems' },
      { value: 'tester' as SpawnerAgentType, label: 'Tester', hint: 'Creates tests' },
      { value: 'debugger' as SpawnerAgentType, label: 'Debugger', hint: 'Fixes bugs' },
      { value: 'custom' as SpawnerAgentType, label: 'Custom', hint: 'Custom agent' },
    ];

    type = await select<SpawnerAgentType>({
      message: 'Select agent type:',
      options: typeChoices,
      default: 'coder',
    });

    // Select mode
    const modeChoices = [
      { value: 'sync' as SpawnerAgentMode, label: 'Sync', hint: 'Wait for completion' },
      { value: 'async' as SpawnerAgentMode, label: 'Async', hint: 'Run with monitoring' },
      { value: 'background' as SpawnerAgentMode, label: 'Background', hint: 'Run detached' },
    ];

    mode = await select<SpawnerAgentMode>({
      message: 'Select execution mode:',
      options: modeChoices,
      default: bg ? 'background' : 'async',
    });

    // Agent name
    const defaultName = `${type}-${Date.now().toString(36)}`;
    name = await input({
      message: 'Agent name (optional):',
      default: defaultName,
    });

    // Task/prompt
    const taskPrompt = await input({
      message: 'Task description:',
      placeholder: 'What should this agent do?',
      validate: (value) => value.trim().length > 0 || 'Task description is required',
    });

    if (!taskPrompt) {
      return { success: false, message: 'Task description is required' };
    }

    // Token budget
    const setBudget = await confirm({
      message: 'Set token budget?',
      default: false,
    });

    let tokenBudget;
    if (setBudget) {
      const totalTokens = await number({
        message: 'Total token limit:',
        default: 12000,
        min: 1000,
      });

      if (totalTokens) {
        tokenBudget = {
          promptTokens: Math.floor(totalTokens * 0.6),
          completionTokens: Math.floor(totalTokens * 0.4),
          totalTokens,
        };
      }
    }

    // Worktree isolation
    const useWorktree = await confirm({
      message: 'Enable worktree isolation?',
      default: false,
    });

    const worktree = useWorktree ? {
      enabled: true,
      baseBranch: 'main',
      preserve: false,
    } : undefined;

    const request: SpawnAgentRequest = {
      name: name || defaultName,
      type,
      mode,
      prompt: taskPrompt,
      parentId,
      worktree,
      tokenBudget,
      remote: remote ? { enabled: true, triggerId: remote } : undefined,
      env: {},
      cwd: process.cwd(),
      provider: 'anthropic',
      model: 'claude-3-5-sonnet-20241022',
      timeoutMs: 300000,
    };

    const spinner = new Spinner('Spawning agent...', output);
    spinner.start();

    try {
      const agent = await manager.spawn(request);
      spinner.stop();

      output.printSuccess(`Agent spawned: ${agent.config.name}`);
      output.printInfo(`ID: ${agent.config.id}`);
      output.printInfo(`Mode: ${agent.config.mode}`);

      if (agent.config.mode === 'sync') {
        output.printInfo('Waiting for completion...');
        await waitForAgent(agent.config.id, manager);
      } else if (agent.config.mode === 'async' && !bg) {
        output.printInfo('Run mroute agent logs ' + agent.config.id + ' to view output');
      } else if (bg) {
        output.printInfo('Agent running in background');
      }

      return {
        success: true,
        data: {
          id: agent.config.id,
          name: agent.config.name,
          type: agent.config.type,
          mode: agent.config.mode,
        },
      };
    } catch (error) {
      spinner.stop();
      throw error;
    }
  } else if (!prompt) {
    return {
      success: false,
      message: 'Task description required. Use --prompt or run interactively.',
    };
  }

  // Non-interactive mode
  const request: SpawnAgentRequest = {
    name: name || `${type}-${Date.now().toString(36)}`,
    type,
    mode: bg ? 'background' : mode,
    prompt: prompt || '',
    parentId,
    worktree: undefined,
    remote: undefined,
    tokenBudget: undefined,
    env: {},
    cwd: process.cwd(),
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022',
    timeoutMs: 300000,
  };

  const agent = await manager.spawn(request);

  output.printSuccess(`Agent spawned: ${agent.config.name}`);
  output.printInfo(`ID: ${agent.config.id}`);

  if (agent.config.mode === 'sync') {
    output.printInfo('Waiting for completion...');
    await waitForAgent(agent.config.id, manager);
  } else if (agent.config.mode === 'async' && !bg) {
    output.printInfo(`Run mroute agent logs ${agent.config.id} to view output`);
  }

  return {
    success: true,
    data: {
      id: agent.config.id,
      name: agent.config.name,
    },
  };
}

async function waitForAgent(agentId: string, manager: AgentManager): Promise<void> {
  return new Promise((resolve) => {
    const checkInterval = setInterval(() => {
      const agent = manager.getAgent(agentId);
      if (!agent) {
        clearInterval(checkInterval);
        resolve();
        return;
      }

      if (['completed', 'failed', 'killed'].includes(agent.status)) {
        clearInterval(checkInterval);

        if (agent.status === 'completed') {
          output.printSuccess('Agent completed successfully');
        } else if (agent.status === 'failed') {
          output.printError(`Agent failed: ${agent.error?.message || 'Unknown error'}`);
        }

        // Print final output
        const outputs = manager.getAgentOutput(agentId);
        const lastOutput = outputs.slice(-5);
        if (lastOutput.length > 0) {
          output.writeln();
          output.writeln(output.bold('Last output:'));
          for (const out of lastOutput) {
            const prefix = out.type === 'stderr' ? '[ERR] ' : '';
            output.writeln(prefix + out.content);
          }
        }

        resolve();
      }
    }, 1000);

    // Timeout after 10 minutes
    setTimeout(() => {
      clearInterval(checkInterval);
      output.printWarning('Timeout waiting for agent');
      resolve();
    }, 600000);
  });
}

async function killAgentAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();
  const agentId = ctx.args[0];

  if (!agentId) {
    output.printError('Agent ID required');
    return { success: false, exitCode: 1, message: 'Agent ID required' };
  }

  const force = ctx.flags.force === true;
  const reason = ctx.flags.reason as string | undefined;

  const success = await manager.kill(agentId, force, reason);

  if (!success) {
    output.printError(`Agent not found: ${agentId}`);
    return { success: false, exitCode: 1 };
  }

  output.printSuccess(`Agent killed: ${agentId}`);
  return { success: true };
}

async function agentStatusAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();
  const agentId = ctx.args[0];

  if (!agentId) {
    return await listAgentsAction(ctx);
  }

  const agent = manager.getAgent(agentId);
  if (!agent) {
    output.printError(`Agent not found: ${agentId}`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.json) {
    return {
      success: true,
      data: {
        id: agent.config.id,
        config: agent.config,
        status: agent.status,
        pid: agent.pid,
        startedAt: agent.startedAt,
        completedAt: agent.completedAt,
        tokenUsage: agent.tokenUsage,
        error: agent.error,
        children: agent.children,
        messageCount: agent.messages.length,
        outputCount: agent.output.length,
      },
    };
  }

  output.writeln();
  output.writeln(output.bold(agent.config.name));
  output.writeln(output.dim(agent.config.id));
  output.writeln();

  output.writeln(output.bold('Status:') + ' ' + formatStatus(agent.status));
  if (agent.pid) {
    output.writeln(output.bold('PID:') + ' ' + agent.pid);
  }
  output.writeln(output.bold('Type:') + ' ' + agent.config.type);
  output.writeln(output.bold('Mode:') + ' ' + agent.config.mode);
  output.writeln();

  output.writeln(output.bold('Token Usage:'));
  output.writeln(`  Prompt: ${formatTokens(agent.tokenUsage.promptTokens)}`);
  output.writeln(`  Completion: ${formatTokens(agent.tokenUsage.completionTokens)}`);
  output.writeln(`  Total: ${formatTokens(agent.tokenUsage.totalTokens)}`);
  if (agent.tokenUsage.exceeded) {
    output.writeln(output.error('  Budget exceeded!'));
  }
  output.writeln();

  if (agent.config.parentId) {
    output.writeln(output.bold('Parent:') + ' ' + agent.config.parentId);
  }
  if (agent.children.length > 0) {
    output.writeln(output.bold('Children:') + ' ' + agent.children.join(', '));
  }

  if (agent.error) {
    output.writeln();
    output.writeln(output.error('Error:'));
    output.writeln(agent.error.message);
  }

  return { success: true };
}

async function agentLogsAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();
  const agentId = ctx.args[0];

  if (!agentId) {
    output.printError('Agent ID required');
    return { success: false, exitCode: 1 };
  }

  const follow = ctx.flags.follow === true;
  const agent = manager.getAgent(agentId);

  if (!agent) {
    output.printError(`Agent not found: ${agentId}`);
    return { success: false, exitCode: 1 };
  }

  // Print existing output
  const outputs = manager.getSpawnerAgentOutput(agentId);
  for (const output_line of outputs) {
    printOutputLine(output_line);
  }

  if (follow && agent.status === 'running') {
    output.writeln(output.dim('\n--- Following output (Ctrl+C to exit) ---\n'));

    // Subscribe to new output
    const unsubscribe = manager.subscribeToOutput(agentId, (output_line: SpawnerAgentOutput) => {
      printOutputLine(output_line);
    });

    // Wait for agent to complete
    await new Promise<void>((resolve) => {
      const checkInterval = setInterval(() => {
        const currentAgent = manager.getAgent(agentId);
        if (!currentAgent || ['completed', 'failed', 'killed'].includes(currentAgent.status)) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 500);
    });

    unsubscribe();
  }

  return { success: true };
}

async function sendMessageAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();
  const agentId = ctx.args[0];
  const message = ctx.args[1];

  if (!agentId || !message) {
    output.printError('Usage: mroute agent send <agent-id> <message>');
    return { success: false, exitCode: 1 };
  }

  const success = await manager.sendMessage(agentId, {
    content: message,
    type: 'text',
  });

  if (!success) {
    output.printError(`Failed to send message to agent: ${agentId}`);
    return { success: false, exitCode: 1 };
  }

  output.printSuccess('Message sent');
  return { success: true };
}

async function spawnTeammateAction(ctx: CommandContext): Promise<CommandResult> {
  const parentId = ctx.args[0];

  if (!parentId) {
    output.printError('Parent agent ID required');
    return { success: false, exitCode: 1 };
  }

  // Set parent flag and run spawn action
  ctx.flags.parent = parentId;
  return await spawnAgentAction(ctx);
}

async function templatesAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = getSpawnerAgentManager();
  const templates = manager.getTemplates();

  if (ctx.flags.json) {
    return { success: true, data: templates };
  }

  output.writeln();
  output.writeln(output.bold('Agent Templates'));
  output.writeln();

  for (const template of templates) {
    output.writeln(output.highlight(template.name) + ` (${template.type})`);
    output.writeln('  ' + output.dim(template.description));
    output.writeln('  Default mode: ' + template.defaultMode);
    output.writeln('  Capabilities: ' + template.capabilities.join(', '));
    output.writeln();
  }

  return { success: true };
}

// ============================================
// Helper Functions
// ============================================

function formatStatus(status: SpawnerAgentStatus): string {
  const colors: Record<SpawnerAgentStatus, string> = {
    pending: output.yellow('pending'),
    running: output.green('running'),
    paused: output.yellow('paused'),
    completed: output.blue('completed'),
    failed: output.red('failed'),
    killed: output.gray('killed'),
  };
  return colors[status] ?? status;
}

function formatTokens(tokens: number): string {
  if (tokens >= 1000000) {
    return `${(tokens / 1000000).toFixed(1)}M`;
  }
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`;
  }
  return tokens.toString();
}

function printOutputLine(output_line: SpawnerAgentOutput): void {
  const timestamp = output_line.timestamp.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const prefix = `[${timestamp}] `;

  switch (output_line.type) {
    case 'stderr':
      output.writeln(prefix + output.red(output_line.content));
      break;
    case 'system':
      output.writeln(prefix + output.yellow(output_line.content));
      break;
    case 'result':
      output.writeln(prefix + output.green(output_line.content));
      break;
    case 'error':
      output.writeln(prefix + output.error(output_line.content));
      break;
    default:
      output.writeln(prefix + output_line.content);
  }
}

// ============================================
// Command Definition
// ============================================

export const agentCommand: Command = {
  name: 'agent',
  description: 'Manage agent lifecycle',
  category: 'agent',
  options: [
    { name: 'type', short: 't', description: 'Agent type (coder, reviewer, architect, tester, debugger, custom)', type: 'string' },
    { name: 'name', short: 'n', description: 'Agent name', type: 'string' },
    { name: 'mode', short: 'm', description: 'Execution mode (sync, async, background)', type: 'string' },
    { name: 'prompt', short: 'p', description: 'Task description/prompt', type: 'string' },
    { name: 'parent', description: 'Parent agent ID (for teammate spawning)', type: 'string' },
    { name: 'bg', description: 'Run in background (equivalent to --mode background)', type: 'boolean' },
    { name: 'remote', description: 'Remote trigger ID for remote execution', type: 'string' },
    { name: 'force', short: 'f', description: 'Force kill agent', type: 'boolean' },
    { name: 'reason', short: 'r', description: 'Reason for killing agent', type: 'string' },
    { name: 'json', description: 'Output in JSON format', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'spawn',
      description: 'Spawn a new agent',
      aliases: ['create', 'new'],
      options: [
        { name: 'type', short: 't', description: 'Agent type', type: 'string' },
        { name: 'name', short: 'n', description: 'Agent name', type: 'string' },
        { name: 'mode', short: 'm', description: 'Execution mode', type: 'string' },
        { name: 'prompt', short: 'p', description: 'Task description', type: 'string' },
        { name: 'parent', description: 'Parent agent ID', type: 'string' },
        { name: 'bg', description: 'Run in background', type: 'boolean' },
      ],
      action: spawnAgentAction,
    },
    {
      name: 'list',
      description: 'List all agents',
      aliases: ['ls'],
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: listAgentsAction,
    },
    {
      name: 'status',
      description: 'Show agent status',
      aliases: ['info', 'show'],
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: agentStatusAction,
    },
    {
      name: 'kill',
      description: 'Kill an agent',
      aliases: ['stop', 'terminate'],
      options: [
        { name: 'force', short: 'f', description: 'Force kill', type: 'boolean' },
        { name: 'reason', short: 'r', description: 'Kill reason', type: 'string' },
      ],
      action: killAgentAction,
    },
    {
      name: 'logs',
      description: 'Show agent logs/output',
      aliases: ['output', 'tail'],
      options: [
        { name: 'follow', short: 'f', description: 'Follow output in real-time', type: 'boolean' },
      ],
      action: agentLogsAction,
    },
    {
      name: 'send',
      description: 'Send message to agent',
      aliases: ['message', 'msg'],
      action: sendMessageAction,
    },
    {
      name: 'teammate',
      description: 'Spawn a teammate agent (child of parent)',
      aliases: ['child'],
      options: [
        { name: 'type', short: 't', description: 'Agent type', type: 'string' },
        { name: 'prompt', short: 'p', description: 'Task description', type: 'string' },
      ],
      action: spawnTeammateAction,
    },
    {
      name: 'templates',
      description: 'List available agent templates',
      aliases: ['types'],
      options: [
        { name: 'json', description: 'Output in JSON', type: 'boolean' },
      ],
      action: templatesAction,
    },
  ],
  examples: [
    { command: 'mroute agent spawn', description: 'Interactive agent creation' },
    { command: 'mroute agent spawn -t coder -p "Fix the login bug"', description: 'Spawn coder agent with task' },
    { command: 'mroute agent spawn --bg -p "Run background analysis"', description: 'Spawn background agent' },
    { command: 'mroute agent list', description: 'List all agents' },
    { command: 'mroute agent logs <id> --follow', description: 'Follow agent output in real-time' },
    { command: 'mroute agent kill <id>', description: 'Kill an agent' },
    { command: 'mroute agent teammate <parent-id> -t reviewer', description: 'Spawn reviewer teammate' },
  ],
  action: listAgentsAction,
};
