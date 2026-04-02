/**
 * POST /api/swarm/spawn - Spawn a new swarm
 *
 * Body: {
 *   task: string - The task description
 *   type: TaskType - Type of task (research, analysis, coding, etc.)
 *   maxAgents: number - Maximum number of agents (default: 15)
 *   strategy: ExecutionStrategy - Execution strategy
 *   topology: TopologyType - Swarm topology (mesh, hierarchical, centralized, hybrid)
 *   consensus: ConsensusAlgorithm - Consensus algorithm (raft, byzantine, gossip, paxos)
 * }
 *
 * Supports SSE for progress updates.
 *
 * Response: {
 *   swarmId: string,
 *   taskAnalysis: TaskAnalysis,
 *   delegationPlan: DelegationPlan,
 *   status: string
 * }
 */

import {
  AgentManager,
  createSwarmAgentManager,
  type SwarmAgentManager,
  type SwarmTaskType,
  type TopologyType,
  type ConsensusAlgorithm,
  type TaskAnalysis,
  type DelegationPlan,
  type TaskPriority,
} from '@mroute/core';

// Global swarm registry
const activeSwarms = new Map<
  string,
  {
    swarmManager: SwarmAgentManager;
    agentManager: AgentManager;
    task: string;
    type: SwarmTaskType;
    status: 'initializing' | 'running' | 'paused' | 'completed' | 'failed' | 'killed';
    createdAt: Date;
    topology: TopologyType;
    consensus: ConsensusAlgorithm;
    maxAgents: number;
    taskAnalysis?: TaskAnalysis;
    delegationPlan?: DelegationPlan;
    agents: string[];
  }
>();

// Generate unique swarm ID
function generateSwarmId(): string {
  return `swarm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // 1. Read and validate body
    const body = await readBody<{
      task?: string;
      type?: SwarmTaskType;
      maxAgents?: number;
      strategy?: string;
      topology?: TopologyType;
      consensus?: ConsensusAlgorithm;
    }>(event);

    if (!body?.task) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Task description is required',
      });
    }

    const taskType = (body.type ?? 'custom') as SwarmTaskType;
    const maxAgents = Math.min(Math.max(body.maxAgents ?? 15, 1), 100);
    const topology = body.topology ?? 'hierarchical';
    const consensus = body.consensus ?? 'raft';
    const swarmId = generateSwarmId();

    // 2. Check Accept header for SSE
    const accept = event.node.req.headers.accept ?? '';
    const isSSE = accept.includes('text/event-stream');

    // 3. Create AgentManager for spawning
    const agentManager = new AgentManager();

    // 4. Create SwarmAgentManager with integration
    const swarmManager = createSwarmAgentManager(agentManager, {
      maxAgents,
      enableHealthMonitoring: true,
      healthCheckIntervalMs: 30000,
    });

    await swarmManager.initialize();

    // 5. Create task definition with proper TaskId structure
    const priority: TaskPriority = 'normal';
    const taskDefinition = {
      id: { id: swarmId, swarmId, sequence: 1, priority },
      type: taskType,
      name: `Swarm Task: ${body.task.slice(0, 50)}`,
      description: body.task,
      priority,
      status: 'created' as const,
      dependencies: [],
      input: { task: body.task, topology, consensus },
      createdAt: new Date(),
      timeoutMs: 300000,
      retries: 0,
      maxRetries: 3,
      metadata: { swarmId, topology, consensus },
    };

    // 6. Analyze task with QueenCoordinator via SwarmAgentManager
    const queen = swarmManager.getQueenCoordinator();
    const taskAnalysis = await queen.analyzeTask(taskDefinition);

    // 7. Delegate to agents
    const plan = await queen.delegateToAgents(taskDefinition, taskAnalysis);

    // Convert plan to our format
    const delegationPlan: DelegationPlan = {
      planId: plan.planId,
      taskId: plan.taskId,
      analysisId: plan.analysisId,
      primaryAgent: plan.primaryAgent,
      backupAgents: plan.backupAgents,
      parallelAssignments: plan.parallelAssignments,
      strategy: plan.strategy,
      estimatedCompletionMs: plan.estimatedCompletionMs,
      timestamp: plan.timestamp,
    };

    // 8. Get initial agents (they will be spawned during execution)
    const agents = swarmManager.getAllAgents();

    // 9. Store swarm state
    activeSwarms.set(swarmId, {
      swarmManager,
      agentManager,
      task: body.task,
      type: taskType,
      status: 'running',
      createdAt: new Date(),
      topology,
      consensus,
      maxAgents,
      taskAnalysis,
      delegationPlan,
      agents: agents.map((a) => a.id.id),
    });

    // 10. Set up event listeners
    swarmManager.on('agent.joined', (data) => {
      console.log(`[Swarm ${swarmId}] Agent joined:`, data.agentId);
    });

    swarmManager.on('task.completed', (data) => {
      console.log(`[Swarm ${swarmId}] Task completed:`, data.taskId);
    });

    // 11. Handle SSE or regular response
    if (isSSE) {
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      // Send initial progress
      event.node.res.write(
        `event: progress\ndata: ${JSON.stringify({
          swarmId,
          status: 'initializing',
          progress: 10,
          message: 'Swarm initialized',
        })}\n\n`
      );

      // Simulate spawning progress
      setTimeout(() => {
        event.node.res.write(
          `event: progress\ndata: ${JSON.stringify({
            swarmId,
            status: 'spawning',
            progress: 50,
            message: `Spawning up to ${maxAgents} agents`,
          })}\n\n`
        );
      }, 500);

      setTimeout(() => {
        event.node.res.write(
          `event: progress\ndata: ${JSON.stringify({
            swarmId,
            status: 'analyzing',
            progress: 75,
            message: 'Analyzing task requirements',
          })}\n\n`
        );
      }, 1000);

      setTimeout(() => {
        event.node.res.write(
          `event: complete\ndata: ${JSON.stringify({
            swarmId,
            status: 'running',
            progress: 100,
            message: 'Swarm ready for execution',
            taskAnalysis: {
              complexity: taskAnalysis.complexity,
              estimatedDurationMs: taskAnalysis.estimatedDurationMs,
              requiredCapabilities: taskAnalysis.requiredCapabilities,
              recommendedDomain: taskAnalysis.recommendedDomain,
              subtasks: taskAnalysis.subtasks.length,
            },
            delegationPlan: {
              planId: delegationPlan.planId,
              strategy: delegationPlan.strategy,
              primaryAgent: delegationPlan.primaryAgent.agentId,
              backupAgents: delegationPlan.backupAgents.length,
            },
            agentCount: agents.length,
          })}\n\n`
        );
        event.node.res.end();
      }, 1500);

      // Clean up on disconnect
      event.node.req.on('close', () => {
        console.log(`[Swarm ${swarmId}] Client disconnected during spawn`);
      });

      return;
    } else {
      // Regular JSON response
      return {
        swarmId,
        status: 'running',
        taskAnalysis: {
          analysisId: taskAnalysis.analysisId,
          taskId: taskAnalysis.taskId,
          complexity: taskAnalysis.complexity,
          estimatedDurationMs: taskAnalysis.estimatedDurationMs,
          requiredCapabilities: taskAnalysis.requiredCapabilities,
          recommendedDomain: taskAnalysis.recommendedDomain,
          subtasks: taskAnalysis.subtasks.length,
          confidence: taskAnalysis.confidence,
        },
        delegationPlan: {
          planId: delegationPlan.planId,
          taskId: delegationPlan.taskId,
          strategy: delegationPlan.strategy,
          primaryAgent: delegationPlan.primaryAgent,
          backupCount: delegationPlan.backupAgents.length,
          parallelAssignments: delegationPlan.parallelAssignments.length,
          estimatedCompletionMs: delegationPlan.estimatedCompletionMs,
        },
        agentCount: agents.length,
        topology,
        consensus,
        createdAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Spawn Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to spawn swarm',
    });
  }
});

// Export for use by other endpoints
export { activeSwarms };
