/**
 * mRoute CLI - Swarm Command
 * Multi-agent swarm orchestration with topology management, consensus, and deep research
 */

import type {
  Command,
  CommandContext,
  CommandResult,
  SelectOption,
} from '../types.js';
import { output, Spinner } from '../output.js';
import { select, input, confirm, number } from '../prompt.js';
import {
  QueenCoordinator,
  createQueenCoordinator,
  type AgentState,
  type AgentType,
  type TaskDefinition,
  type TaskType,
  type TaskPriority,
  type TopologyType,
  type ConsensusAlgorithm,
  type ExecutionStrategy,
  type SwarmStatus,
  type HealthReport,
  type TaskAnalysis,
  type DelegationPlan,
} from '@mroute/core';

// ============================================
// Types
// ============================================

interface SwarmSpawnRequest {
  task: string;
  type: TaskType;
  maxAgents: number;
  strategy: ExecutionStrategy;
  topology: TopologyType;
  consensus: ConsensusAlgorithm;
}

interface SwarmInfo {
  id: string;
  status: SwarmStatus;
  task: string;
  type: TaskType;
  agents: AgentState[];
  createdAt: string;
  completedAt?: string;
  progress: number;
}

interface ResearchRequest {
  query: string;
  depth: number;
  sources: 'web' | 'local' | 'all';
  output: 'summary' | 'detailed' | 'report';
}

interface TaskAnalysisResult {
  complexity: number;
  estimatedDurationMs: number;
  recommendedAgents: number;
  recommendedDomain: string;
  subtasks: Array<{
    name: string;
    type: string;
    dependencies: string[];
    estimatedDurationMs: number;
  }>;
  confidence: number;
}

// ============================================
// API Client
// ============================================

const API_BASE_URL = process.env.MROUTE_API_URL || 'http://127.0.0.1:8787';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API error: ${response.status} - ${error}`);
  }

  return response.json() as Promise<T>;
}

// ============================================
// Helper Functions
// ============================================

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${(ms / 60000).toFixed(1)}m`;
  return `${(ms / 3600000).toFixed(1)}h`;
}

function formatStatus(status: string): string {
  const colors: Record<string, string> = {
    initializing: output.yellow('initializing'),
    running: output.green('running'),
    paused: output.yellow('paused'),
    recovering: output.yellow('recovering'),
    shutting_down: output.yellow('shutting down'),
    stopped: output.gray('stopped'),
    failed: output.red('failed'),
    idle: output.blue('idle'),
    busy: output.green('busy'),
    error: output.red('error'),
    offline: output.gray('offline'),
  };
  return colors[status] ?? status;
}

function formatProgress(progress: number): string {
  const width = 20;
  const filled = Math.round(progress * width);
  const empty = width - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const percentage = Math.round(progress * 100);
  return `[${bar}] ${percentage}%`;
}

function formatAgentType(type: string): string {
  const icons: Record<string, string> = {
    coordinator: '👑',
    researcher: '🔍',
    coder: '💻',
    analyst: '📊',
    architect: '🏗️',
    tester: '🧪',
    reviewer: '👁️',
    optimizer: '⚡',
    documenter: '📝',
    monitor: '👁️',
    specialist: '🔬',
    queen: '👑',
    worker: '🔧',
  };
  return `${icons[type] ?? '🤖'} ${type}`;
}

function getApiBaseUrl(): string {
  return process.env.MROUTE_API_URL || 'http://127.0.0.1:8787';
}

// ============================================
// Subcommand Actions
// ============================================

async function swarmSpawnAction(ctx: CommandContext): Promise<CommandResult> {
  const task = ctx.args[0];

  if (!task) {
    return {
      success: false,
      exitCode: 1,
      message: 'Task description required. Usage: mroute swarm spawn "<task>"',
    };
  }

  // Parse flags
  const type = (ctx.flags.type as TaskType) || 'research';
  const maxAgents = parseInt(String(ctx.flags.agents ?? '5'), 10);
  const strategy = (ctx.flags.strategy as ExecutionStrategy) || 'parallel';
  const topology = (ctx.flags.topology as TopologyType) || 'hierarchical';
  const consensus = (ctx.flags.consensus as ConsensusAlgorithm) || 'raft';

  const spinner = new Spinner('Spawning swarm...', output);
  spinner.start();

  try {
    // Check API connectivity
    const apiUrl = getApiBaseUrl();
    const healthCheck = await fetch(`${apiUrl}/health`);
    if (!healthCheck.ok) {
      throw new Error(`API server not available at ${apiUrl}`);
    }

    // Create swarm request
    const request: SwarmSpawnRequest = {
      task,
      type,
      maxAgents,
      strategy,
      topology,
      consensus,
    };

    // Spawn swarm via API
    const result = await apiFetch<{ swarmId: string; status: string; agents: number }>(
      '/v1/swarm/spawn',
      {
        method: 'POST',
        body: JSON.stringify(request),
      }
    );

    spinner.succeed(`Swarm spawned: ${result.swarmId}`);

    output.writeln();
    output.writeln(output.bold('Configuration:'));
    output.writeln(`  Task: ${task}`);
    output.writeln(`  Type: ${type}`);
    output.writeln(`  Agents: ${result.agents}/${maxAgents}`);
    output.writeln(`  Strategy: ${strategy}`);
    output.writeln(`  Topology: ${topology}`);
    output.writeln(`  Consensus: ${consensus}`);
    output.writeln();
    output.writeln(output.dim(`Run 'mroute swarm status' to monitor progress`));

    return {
      success: true,
      data: {
        swarmId: result.swarmId,
        status: result.status,
        agents: result.agents,
        task,
        type,
        strategy,
        topology,
        consensus,
      },
    };
  } catch (error) {
    spinner.fail('Failed to spawn swarm');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmStatusAction(ctx: CommandContext): Promise<CommandResult> {
  const spinner = new Spinner('Checking swarm status...', output);
  spinner.start();

  try {
    const swarms = await apiFetch<SwarmInfo[]>('/v1/swarm/status');
    spinner.stop();

    if (swarms.length === 0) {
      output.printInfo('No active swarms');
      return { success: true, data: [] };
    }

    if (ctx.flags.json) {
      return {
        success: true,
        data: swarms,
      };
    }

    output.writeln();
    output.writeln(output.bold(`Active Swarms: ${swarms.length}`));
    output.writeln();

    for (const swarm of swarms) {
      output.writeln(output.highlight(swarm.id));
      output.writeln(`  Task: ${output.dim(swarm.task.slice(0, 60))}${swarm.task.length > 60 ? '...' : ''}`);
      output.writeln(`  Status: ${formatStatus(swarm.status)}`);
      output.writeln(`  Progress: ${formatProgress(swarm.progress)}`);
      output.writeln(`  Agents: ${swarm.agents.length} total`);

      // Show agent breakdown
      const healthy = swarm.agents.filter(a => a.health > 0.7).length;
      const busy = swarm.agents.filter(a => a.status === 'busy').length;
      const idle = swarm.agents.filter(a => a.status === 'idle').length;

      output.writeln(`    ${output.green(`${healthy} healthy`)}, ${output.yellow(`${busy} busy`)}, ${output.blue(`${idle} idle`)}`);

      if (swarm.completedAt) {
        output.writeln(`  Completed: ${new Date(swarm.completedAt).toLocaleString()}`);
      }
      output.writeln();
    }

    return { success: true, data: swarms };
  } catch (error) {
    spinner.fail('Failed to get swarm status');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmListAction(ctx: CommandContext): Promise<CommandResult> {
  const spinner = new Spinner('Listing swarms...', output);
  spinner.start();

  try {
    const swarms = await apiFetch<SwarmInfo[]>('/v1/swarm/list');
    spinner.stop();

    if (swarms.length === 0) {
      output.printInfo('No swarms found');
      return { success: true, data: [] };
    }

    if (ctx.flags.json) {
      return {
        success: true,
        data: swarms.map(s => ({
          id: s.id,
          status: s.status,
          task: s.task,
          type: s.type,
          agentCount: s.agents.length,
          progress: s.progress,
          createdAt: s.createdAt,
        })),
      };
    }

    output.writeln();
    output.writeln(output.bold(`Swarms: ${swarms.length}`));
    output.writeln();

    output.printTable({
      columns: [
        { key: 'id', header: 'ID', width: 24 },
        { key: 'type', header: 'Type', width: 12 },
        { key: 'status', header: 'Status', width: 14 },
        { key: 'agents', header: 'Agents', width: 8, align: 'center' },
        { key: 'progress', header: 'Progress', width: 12, align: 'right' },
        { key: 'task', header: 'Task', width: 40 },
      ],
      data: swarms.map(s => ({
        id: s.id.slice(0, 22) + '...',
        type: s.type,
        status: formatStatus(s.status),
        agents: s.agents.length,
        progress: `${Math.round(s.progress * 100)}%`,
        task: s.task.slice(0, 37) + (s.task.length > 37 ? '...' : ''),
      })),
    });

    output.writeln();
    output.writeln(output.dim('Run mroute swarm status for detailed agent information'));

    return { success: true, data: swarms };
  } catch (error) {
    spinner.fail('Failed to list swarms');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmKillAction(ctx: CommandContext): Promise<CommandResult> {
  const swarmId = ctx.args[0];

  if (!swarmId) {
    output.printError('Swarm ID required. Usage: mroute swarm kill <swarm-id>');
    return {
      success: false,
      exitCode: 1,
      message: 'Swarm ID required',
    };
  }

  const force = ctx.flags.force === true;
  const reason = ctx.flags.reason as string | undefined;

  const spinner = new Spinner(`Terminating swarm ${swarmId}...`, output);
  spinner.start();

  try {
    const result = await apiFetch<{ success: boolean; agentsTerminated: number }>(
      `/v1/swarm/${swarmId}/terminate`,
      {
        method: 'POST',
        body: JSON.stringify({ force, reason }),
      }
    );

    spinner.succeed(`Swarm terminated: ${swarmId}`);
    output.printInfo(`${result.agentsTerminated} agents stopped`);

    return {
      success: true,
      data: {
        swarmId,
        agentsTerminated: result.agentsTerminated,
        force,
      },
    };
  } catch (error) {
    spinner.fail('Failed to terminate swarm');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmResearchAction(ctx: CommandContext): Promise<CommandResult> {
  const query = ctx.args[0];

  if (!query) {
    output.printError('Research query required. Usage: mroute swarm research "<query>"');
    return {
      success: false,
      exitCode: 1,
      message: 'Research query required',
    };
  }

  // Parse flags
  const depth = parseInt(String(ctx.flags.depth ?? '3'), 10);
  const sources = (ctx.flags.sources as 'web' | 'local' | 'all') || 'all';
  const outputFormat = (ctx.flags.output as 'summary' | 'detailed' | 'report') || 'report';

  const spinner = new Spinner('Initiating deep research swarm...', output);
  spinner.start();

  try {
    const request: ResearchRequest = {
      query,
      depth,
      sources,
      output: outputFormat,
    };

    const result = await apiFetch<{
      swarmId: string;
      agents: number;
      estimatedDurationMs: number;
    }>('/v1/swarm/research', {
      method: 'POST',
      body: JSON.stringify(request),
    });

    spinner.succeed('Deep research swarm spawned');

    output.writeln();
    output.writeln(output.bold('Research Configuration:'));
    output.writeln(`  Query: ${query}`);
    output.writeln(`  Depth: ${depth}/5`);
    output.writeln(`  Sources: ${sources}`);
    output.writeln(`  Output: ${outputFormat}`);
    output.writeln(`  Agents: ${result.agents}`);
    output.writeln(`  Estimated Duration: ${formatDuration(result.estimatedDurationMs)}`);
    output.writeln();
    output.writeln(output.dim(`Swarm ID: ${result.swarmId}`));
    output.writeln(output.dim(`Run 'mroute swarm status' to monitor progress`));

    return {
      success: true,
      data: {
        swarmId: result.swarmId,
        query,
        depth,
        sources,
        output: outputFormat,
        agents: result.agents,
        estimatedDurationMs: result.estimatedDurationMs,
      },
    };
  } catch (error) {
    spinner.fail('Failed to spawn research swarm');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmAnalyzeAction(ctx: CommandContext): Promise<CommandResult> {
  const task = ctx.args[0];

  if (!task) {
    output.printError('Task description required. Usage: mroute swarm analyze "<task>"');
    return {
      success: false,
      exitCode: 1,
      message: 'Task description required',
    };
  }

  const spinner = new Spinner('Analyzing task...', output);
  spinner.start();

  try {
    // Use local QueenCoordinator for analysis (no execution)
    const mockSwarm = {
      getAgentsByDomain: () => [],
      getAllAgents: () => [],
      getAvailableAgents: () => [],
      getMetrics: () => ({
        uptime: 0,
        activeAgents: 0,
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        avgTaskDurationMs: 0,
        messagesPerSecond: 0,
        consensusSuccessRate: 0,
        coordinationLatencyMs: 0,
        memoryUsageBytes: 0,
      }),
      getDomainConfigs: () => new Map(),
      getStatus: () => ({ domains: [], metrics: {} as any }),
      assignTaskToDomain: async () => undefined,
      proposeConsensus: async () => ({
        proposalId: '',
        approved: true,
        approvalRate: 1,
        participationRate: 1,
        finalValue: {},
        rounds: 1,
        durationMs: 0,
      }),
      broadcastMessage: async () => {},
    };

    const coordinator = createQueenCoordinator(mockSwarm);
    await coordinator.initialize();

    // Create a task definition for analysis
    const taskDef: TaskDefinition = {
      id: { id: `analysis_${Date.now()}`, swarmId: 'analysis', sequence: 1, priority: 'normal' },
      type: 'research',
      name: 'Task Analysis',
      description: task,
      priority: 'normal',
      status: 'created',
      dependencies: [],
      input: {},
      createdAt: new Date(),
      timeoutMs: 300000,
      retries: 0,
      maxRetries: 3,
      metadata: {},
    };

    const analysis = await coordinator.analyzeTask(taskDef);
    await coordinator.shutdown();

    spinner.stop();

    if (ctx.flags.json) {
      return {
        success: true,
        data: {
          complexity: analysis.complexity,
          estimatedDurationMs: analysis.estimatedDurationMs,
          requiredCapabilities: analysis.requiredCapabilities,
          recommendedDomain: analysis.recommendedDomain,
          subtasks: analysis.subtasks,
          resourceRequirements: analysis.resourceRequirements,
          confidence: analysis.confidence,
        },
      };
    }

    // Display analysis
    output.writeln();
    output.writeln(output.bold('Task Analysis'));
    output.writeln(output.dim('─'.repeat(50)));
    output.writeln();

    output.writeln(output.bold('Task: ') + task);
    output.writeln();

    output.writeln(output.bold('Complexity: ') + `${(analysis.complexity * 100).toFixed(0)}%`);
    output.writeln(output.bold('Estimated Duration: ') + formatDuration(analysis.estimatedDurationMs));
    output.writeln(output.bold('Recommended Domain: ') + analysis.recommendedDomain);
    output.writeln(output.bold('Confidence: ') + `${(analysis.confidence * 100).toFixed(0)}%`);
    output.writeln();

    output.writeln(output.bold('Required Capabilities:'));
    for (const cap of analysis.requiredCapabilities) {
      output.writeln(`  ${output.dim('•')} ${cap}`);
    }
    output.writeln();

    output.writeln(output.bold('Resource Requirements:'));
    output.writeln(`  Min Agents: ${analysis.resourceRequirements.minAgents}`);
    output.writeln(`  Max Agents: ${analysis.resourceRequirements.maxAgents}`);
    output.writeln(`  Memory: ${analysis.resourceRequirements.memoryMb} MB`);
    output.writeln(`  CPU Intensive: ${analysis.resourceRequirements.cpuIntensive ? 'Yes' : 'No'}`);
    output.writeln(`  I/O Intensive: ${analysis.resourceRequirements.ioIntensive ? 'Yes' : 'No'}`);
    output.writeln();

    if (analysis.subtasks.length > 0) {
      output.writeln(output.bold('Subtasks:'));
      output.printTable({
        columns: [
          { key: 'name', header: 'Name', width: 25 },
          { key: 'type', header: 'Type', width: 12 },
          { key: 'duration', header: 'Duration', width: 12, align: 'right' },
          { key: 'deps', header: 'Dependencies', width: 20 },
        ],
        data: analysis.subtasks.map(st => ({
          name: st.name,
          type: st.type,
          duration: formatDuration(st.estimatedDurationMs),
          deps: st.dependencies.length > 0 ? st.dependencies.join(', ').slice(0, 17) + '...' : 'None',
        })),
      });
    }

    output.writeln();
    output.writeln(output.dim('This is a simulation. No agents were spawned.'));

    return {
      success: true,
      data: analysis,
    };
  } catch (error) {
    spinner.fail('Analysis failed');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmTopologyShowAction(ctx: CommandContext): Promise<CommandResult> {
  const spinner = new Spinner('Fetching topology...', output);
  spinner.start();

  try {
    const topology = await apiFetch<{
      type: TopologyType;
      nodes: Array<{
        id: string;
        agentId: string;
        role: string;
        status: string;
        connections: string[];
      }>;
      edges: Array<{
        from: string;
        to: string;
        weight: number;
      }>;
      leader?: string;
    }>('/v1/swarm/topology');

    spinner.stop();

    if (ctx.flags.json) {
      return {
        success: true,
        data: topology,
      };
    }

    output.writeln();
    output.writeln(output.bold('Swarm Topology'));
    output.writeln(output.dim('Type: ') + topology.type);
    if (topology.leader) {
      output.writeln(output.dim('Leader: ') + topology.leader);
    }
    output.writeln();

    // ASCII visualization of the topology
    output.writeln(output.bold('Nodes:'));
    for (const node of topology.nodes) {
      const roleIcon = node.role === 'queen' ? '👑' :
        node.role === 'coordinator' ? '📡' :
          node.role === 'worker' ? '🔧' : '🤖';

      output.writeln(`  ${roleIcon} ${output.highlight(node.agentId)}`);
      output.writeln(`     Role: ${node.role} | Status: ${formatStatus(node.status)}`);

      if (node.connections.length > 0) {
        output.writeln(`     Connected to: ${node.connections.join(', ')}`);
      }
      output.writeln();
    }

    if (topology.edges.length > 0) {
      output.writeln(output.bold('Connections:'));
      for (const edge of topology.edges) {
        const weightBar = '█'.repeat(Math.round(edge.weight * 10));
        output.writeln(`  ${edge.from} → ${edge.to} ${output.dim(weightBar)}`);
      }
    }

    return {
      success: true,
      data: topology,
    };
  } catch (error) {
    spinner.fail('Failed to fetch topology');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

async function swarmTopologyRebalanceAction(ctx: CommandContext): Promise<CommandResult> {
  const spinner = new Spinner('Rebalancing topology...', output);
  spinner.start();

  try {
    const result = await apiFetch<{
      success: boolean;
      moves: number;
      before: { nodes: number; partitions: number };
      after: { nodes: number; partitions: number };
    }>('/v1/swarm/topology/rebalance', {
      method: 'POST',
    });

    spinner.succeed('Topology rebalanced');

    output.writeln();
    output.writeln(output.bold('Rebalance Results:'));
    output.writeln(`  Moves: ${result.moves}`);
    output.writeln(`  Nodes: ${result.before.nodes} → ${result.after.nodes}`);
    output.writeln(`  Partitions: ${result.before.partitions} → ${result.after.partitions}`);

    return {
      success: true,
      data: result,
    };
  } catch (error) {
    spinner.fail('Failed to rebalance topology');
    const message = error instanceof Error ? error.message : String(error);
    output.printError(message);
    return {
      success: false,
      exitCode: 1,
      message,
    };
  }
}

// ============================================
// Interactive Mode Helpers
// ============================================

async function interactiveSpawn(ctx: CommandContext): Promise<CommandResult> {
  output.writeln(output.bold('Interactive Swarm Spawn'));
  output.writeln();

  // Task description
  const task = await input({
    message: 'Task description:',
    placeholder: 'What should the swarm accomplish?',
    validate: (value) => value.trim().length > 0 || 'Task description is required',
  });

  if (!task) {
    return { success: false, message: 'Task description is required' };
  }

  // Task type
  const typeChoices: SelectOption<TaskType>[] = [
    { value: 'research', label: 'Research', hint: 'Information gathering and analysis' },
    { value: 'analysis', label: 'Analysis', hint: 'Data analysis and insights' },
    { value: 'coding', label: 'Coding', hint: 'Code implementation' },
    { value: 'testing', label: 'Testing', hint: 'Test execution and validation' },
    { value: 'review', label: 'Review', hint: 'Code review and feedback' },
    { value: 'documentation', label: 'Documentation', hint: 'Documentation writing' },
    { value: 'coordination', label: 'Coordination', hint: 'Multi-agent coordination' },
  ];

  const type = await select<TaskType>({
    message: 'Task type:',
    options: typeChoices,
    default: 'research',
  });

  // Max agents
  const maxAgents = await number({
    message: 'Maximum agents:',
    default: 5,
    min: 1,
    max: 50,
  }) ?? 5;

  // Strategy
  const strategyChoices: SelectOption<ExecutionStrategy>[] = [
    { value: 'sequential', label: 'Sequential', hint: 'Execute tasks one by one' },
    { value: 'parallel', label: 'Parallel', hint: 'Execute tasks simultaneously' },
    { value: 'pipeline', label: 'Pipeline', hint: 'Stream processing pipeline' },
    { value: 'fan-out-fan-in', label: 'Fan-out/Fan-in', hint: 'Distribute and aggregate' },
    { value: 'hybrid', label: 'Hybrid', hint: 'Adaptive strategy' },
  ];

  const strategy = await select<ExecutionStrategy>({
    message: 'Execution strategy:',
    options: strategyChoices,
    default: 'parallel',
  });

  // Topology
  const topologyChoices: SelectOption<TopologyType>[] = [
    { value: 'mesh', label: 'Mesh', hint: 'Fully connected network' },
    { value: 'hierarchical', label: 'Hierarchical', hint: 'Tree-like structure' },
    { value: 'centralized', label: 'Centralized', hint: 'Single coordinator' },
    { value: 'hybrid', label: 'Hybrid', hint: 'Mixed topology' },
  ];

  const topology = await select<TopologyType>({
    message: 'Agent topology:',
    options: topologyChoices,
    default: 'hierarchical',
  });

  // Consensus
  const consensusChoices: SelectOption<ConsensusAlgorithm>[] = [
    { value: 'raft', label: 'Raft', hint: 'Leader-based consensus' },
    { value: 'byzantine', label: 'Byzantine', hint: 'Fault-tolerant consensus' },
    { value: 'gossip', label: 'Gossip', hint: 'Epidemic protocol' },
  ];

  const consensus = await select<ConsensusAlgorithm>({
    message: 'Consensus algorithm:',
    options: consensusChoices,
    default: 'raft',
  });

  // Confirm
  const confirmed = await confirm({
    message: 'Spawn swarm with these settings?',
    default: true,
  });

  if (!confirmed) {
    output.printInfo('Cancelled');
    return { success: true };
  }

  // Execute with gathered parameters
  ctx.args[0] = task;
  ctx.flags.type = type;
  ctx.flags.agents = maxAgents;
  ctx.flags.strategy = strategy;
  ctx.flags.topology = topology;
  ctx.flags.consensus = consensus;

  return await swarmSpawnAction(ctx);
}

// ============================================
// Command Definition
// ============================================

export const swarmCommand: Command = {
  name: 'swarm',
  description: 'Multi-agent swarm orchestration',
  category: 'advanced',
  options: [
    { name: 'type', short: 't', description: 'Task type (research, coding, analysis, etc)', type: 'string' },
    { name: 'agents', short: 'a', description: 'Max agents to spawn', type: 'number' },
    { name: 'strategy', short: 's', description: 'Execution strategy (sequential, parallel, pipeline)', type: 'string' },
    { name: 'topology', description: 'Agent topology (mesh, hierarchical, hybrid)', type: 'string' },
    { name: 'consensus', short: 'c', description: 'Consensus algorithm (raft, byzantine, gossip)', type: 'string' },
    { name: 'depth', short: 'd', description: 'Research depth (1-5)', type: 'number' },
    { name: 'sources', description: 'Sources to use (web, local, all)', type: 'string' },
    { name: 'output', short: 'o', description: 'Output format (summary, detailed, report)', type: 'string' },
    { name: 'force', short: 'f', description: 'Force kill agents', type: 'boolean' },
    { name: 'reason', short: 'r', description: 'Reason for killing swarm', type: 'string' },
    { name: 'json', description: 'Output as JSON', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'spawn',
      description: 'Spawn a swarm to execute a task',
      aliases: ['create', 'start'],
      args: [
        { name: 'task', description: 'Task description', required: true, type: 'string' },
      ],
      options: [
        { name: 'type', short: 't', description: 'Task type (research, coding, analysis)', type: 'string', default: 'research' },
        { name: 'agents', short: 'a', description: 'Max agents to spawn', type: 'number', default: 5 },
        { name: 'strategy', short: 's', description: 'Execution strategy (sequential, parallel, pipeline)', type: 'string', default: 'parallel' },
        { name: 'topology', description: 'Agent topology (mesh, hierarchical, hybrid)', type: 'string', default: 'hierarchical' },
        { name: 'consensus', short: 'c', description: 'Consensus algorithm (raft, byzantine, gossip)', type: 'string', default: 'raft' },
      ],
      action: swarmSpawnAction,
      examples: [
        { command: 'mroute swarm spawn "Implement authentication" --type=coding --agents=5', description: 'Spawn a coding swarm' },
        { command: 'mroute swarm spawn "Research quantum computing" --depth=5', description: 'Deep research swarm' },
      ],
    },
    {
      name: 'status',
      description: 'Show swarm status and health',
      aliases: ['health', 'info'],
      options: [
        { name: 'json', description: 'Output as JSON', type: 'boolean' },
      ],
      action: swarmStatusAction,
      examples: [
        { command: 'mroute swarm status', description: 'Show all swarm status' },
        { command: 'mroute swarm status --json', description: 'JSON output' },
      ],
    },
    {
      name: 'list',
      description: 'List active swarms and their agents',
      aliases: ['ls', 'ps'],
      options: [
        { name: 'json', description: 'Output as JSON', type: 'boolean' },
      ],
      action: swarmListAction,
      examples: [
        { command: 'mroute swarm list', description: 'List all swarms' },
        { command: 'mroute swarm list --json', description: 'JSON output for scripting' },
      ],
    },
    {
      name: 'kill',
      description: 'Terminate a swarm and all its agents',
      aliases: ['stop', 'terminate', 'rm'],
      args: [
        { name: 'swarmId', description: 'Swarm ID to terminate', required: true, type: 'string' },
      ],
      options: [
        { name: 'force', short: 'f', description: 'Force kill agents', type: 'boolean' },
        { name: 'reason', short: 'r', description: 'Reason for termination', type: 'string' },
      ],
      action: swarmKillAction,
      examples: [
        { command: 'mroute swarm kill abc123', description: 'Terminate a swarm' },
        { command: 'mroute swarm kill abc123 --force', description: 'Force kill' },
      ],
    },
    {
      name: 'research',
      description: 'Deep research using swarm coordination',
      args: [
        { name: 'query', description: 'Research query', required: true, type: 'string' },
      ],
      options: [
        { name: 'depth', short: 'd', description: 'Research depth (1-5)', type: 'number', default: 3 },
        { name: 'sources', description: 'Sources to use (web, local, all)', type: 'string', default: 'all' },
        { name: 'output', short: 'o', description: 'Output format (summary, detailed, report)', type: 'string', default: 'report' },
      ],
      action: swarmResearchAction,
      examples: [
        { command: 'mroute swarm research "Quantum computing advances" --depth=5', description: 'Deep research' },
        { command: 'mroute swarm research "TypeScript patterns" --sources=local --output=summary', description: 'Local sources only' },
      ],
    },
    {
      name: 'analyze',
      description: 'Analyze a task without executing',
      aliases: ['plan', 'preview'],
      args: [
        { name: 'task', description: 'Task to analyze', required: true, type: 'string' },
      ],
      options: [
        { name: 'json', description: 'Output as JSON', type: 'boolean' },
      ],
      action: swarmAnalyzeAction,
      examples: [
        { command: 'mroute swarm analyze "Refactor database layer"', description: 'Analyze task complexity' },
        { command: 'mroute swarm analyze "Build microservices" --json', description: 'JSON analysis output' },
      ],
    },
    {
      name: 'topology',
      description: 'Manage swarm topology',
      subcommands: [
        {
          name: 'show',
          description: 'Display current topology',
          aliases: ['view', 'display'],
          options: [
            { name: 'json', description: 'Output as JSON', type: 'boolean' },
          ],
          action: swarmTopologyShowAction,
          examples: [
            { command: 'mroute swarm topology show', description: 'Visualize agent network' },
          ],
        },
        {
          name: 'rebalance',
          description: 'Rebalance agent distribution',
          aliases: ['optimize', 'reorg'],
          action: swarmTopologyRebalanceAction,
          examples: [
            { command: 'mroute swarm topology rebalance', description: 'Optimize topology' },
          ],
        },
      ],
    },
  ],
  examples: [
    { command: 'mroute swarm spawn "Implement authentication" --type=coding --agents=5', description: 'Spawn a coding swarm' },
    { command: 'mroute swarm status', description: 'Show live swarm status' },
    { command: 'mroute swarm list', description: 'List all active swarms' },
    { command: 'mroute swarm kill <swarmId>', description: 'Terminate a swarm' },
    { command: 'mroute swarm research "Quantum computing" --depth=5 --output=report', description: 'Deep research' },
    { command: 'mroute swarm analyze "Refactor database"', description: 'Analyze without executing' },
    { command: 'mroute swarm topology show', description: 'Visualize agent network' },
  ],
  action: async (ctx) => {
    // Default action shows list
    return await swarmListAction(ctx);
  },
};

export default swarmCommand;
