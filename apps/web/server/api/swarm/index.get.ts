/**
 * GET /api/swarm - List all swarm endpoints (documentation)
 *
 * Returns documentation for all available swarm management endpoints.
 */

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  return {
    name: 'mRoute Swarm Management API',
    version: '1.0.0',
    description: 'Multi-agent swarm orchestration and coordination endpoints',
    endpoints: [
      {
        path: '/api/swarm',
        method: 'GET',
        description: 'List all swarm endpoints (this documentation)',
        auth: false,
      },
      {
        path: '/api/swarm/spawn',
        method: 'POST',
        description: 'Spawn a new swarm with QueenCoordinator',
        body: {
          task: 'string (required) - Task description',
          type: "TaskType - Type of task (research, analysis, coding, testing, review, documentation, coordination, custom)",
          maxAgents: 'number - Maximum agents (default: 15, max: 100)',
          strategy: 'string - Execution strategy',
          topology: "TopologyType - Swarm topology (mesh, hierarchical, centralized, hybrid)",
          consensus: "ConsensusAlgorithm - Consensus algorithm (raft, byzantine, gossip, paxos)",
        },
        response: {
          swarmId: 'string - Unique swarm identifier',
          status: "SwarmStatus - Swarm status (running, paused, completed, failed)",
          taskAnalysis: 'TaskAnalysis - Analysis of the task',
          delegationPlan: 'DelegationPlan - Agent assignment plan',
          agentCount: 'number - Number of agents spawned',
        },
        sse: true,
        events: ['progress', 'complete', 'error'],
      },
      {
        path: '/api/swarm/status',
        method: 'GET',
        description: 'Get detailed status of a swarm',
        query: {
          swarmId: 'string (required) - Swarm identifier',
        },
        response: {
          swarmId: 'string',
          status: 'SwarmStatus',
          task: 'string - Task description',
          type: 'TaskType',
          topology: 'TopologyType',
          consensus: 'ConsensusAlgorithm',
          createdAt: 'ISO timestamp',
          agents: 'AgentState[] - Array of agent states',
          agentCount: '{ total, active, idle, busy, offline }',
          taskProgress: '{ completed, total, percentage }',
          healthMetrics: 'Health metrics for the swarm',
          votingDistribution: 'Voting power distribution among agents',
          coordinator: '{ totalDecisions, activeProposals }',
          delegationPlan: 'DelegationPlan',
        },
      },
      {
        path: '/api/swarm/list',
        method: 'GET',
        description: 'List all active swarms',
        response: {
          swarms: 'Array of swarm summaries',
          total: 'number - Total count',
          summary: '{ running, paused, completed, failed, killed, initializing }',
          generatedAt: 'ISO timestamp',
        },
      },
      {
        path: '/api/swarm/kill',
        method: 'POST',
        description: 'Terminate a swarm and all its agents',
        body: {
          swarmId: 'string (required) - Swarm to terminate',
          force: 'boolean - Force kill without graceful shutdown (default: false)',
        },
        response: {
          swarmId: 'string',
          status: "'killed'",
          agentsTerminated: 'number',
          force: 'boolean',
          killedAt: 'ISO timestamp',
        },
        sse: true,
        events: ['progress', 'complete', 'error'],
      },
      {
        path: '/api/swarm/research',
        method: 'POST',
        description: 'Deep research orchestration using specialized agents',
        body: {
          query: 'string (required) - Research question or query',
          depth: 'number - Research depth 1-5 (default: 3)',
          sources: "string[] - Source types (web, docs, code, academic)",
          output: "string - Output format (summary, detailed, citations, report)",
        },
        response: {
          swarmId: 'string',
          status: 'string',
          query: 'string',
          depth: 'number',
          sources: 'string[]',
          output: 'string',
          report: 'ResearchReport',
          agentsUsed: 'number',
          taskAnalysis: 'TaskAnalysis',
          delegationPlan: 'DelegationPlan',
        },
        sse: true,
        events: ['decompose', 'search', 'analyze', 'synthesize', 'complete', 'error'],
      },
      {
        path: '/api/swarm/analyze',
        method: 'POST',
        description: 'Analyze a task without executing to get recommendations',
        body: {
          task: 'string (required) - Task description',
          type: "TaskType - Type of task",
        },
        response: {
          task: 'string',
          type: 'TaskType',
          analysis: {
            complexity: "'low' | 'medium' | 'high'",
            estimatedSteps: 'number',
            requiredCapabilities: 'string[]',
            recommendedAgents: 'number',
            estimatedDuration: 'number (ms)',
            decomposition: 'SubTask[]',
          },
          recommendations: {
            swarmSize: 'number',
            topology: 'TopologyType',
            consensus: 'ConsensusAlgorithm',
            strategy: 'string',
            tips: 'string[]',
          },
          analyzedAt: 'ISO timestamp',
        },
      },
      {
        path: '/api/swarm/topology',
        method: 'GET',
        description: 'Get topology visualization data for D3',
        query: {
          swarmId: 'string (optional) - Swarm to visualize',
          type: "TopologyType (optional) - Sample topology type when no swarmId provided",
        },
        response: {
          nodes: 'Array of nodes with id, role, status, group, weight',
          edges: 'Array of edges with from, to, weight, type',
          partitions: 'Array of partitions with id, nodes, leader, color',
          metadata: '{ nodeCount, edgeCount, partitionCount, topology, generatedAt }',
          d3Config: 'D3.ts specific configuration (colors, forces, sizes)',
        },
      },
    ],
    types: {
      TaskType: ['research', 'analysis', 'coding', 'testing', 'review', 'documentation', 'coordination', 'custom'],
      TopologyType: ['mesh', 'hierarchical', 'centralized', 'hybrid'],
      ConsensusAlgorithm: ['raft', 'byzantine', 'gossip', 'paxos'],
      AgentRole: ['queen', 'coordinator', 'specialist', 'worker', 'observer'],
      AgentStatus: ['initializing', 'idle', 'busy', 'paused', 'error', 'offline', 'terminating', 'terminated'],
      SwarmStatus: ['initializing', 'running', 'paused', 'completed', 'failed', 'killed'],
    },
    sseSupport: {
      description: 'Server-Sent Events are supported for long-running operations',
      header: 'Accept: text/event-stream',
      events: {
        progress: 'Progress update with percentage and message',
        decompose: 'Task decomposition phase (research only)',
        search: 'Search phase (research only)',
        analyze: 'Analysis phase (research only)',
        synthesize: 'Synthesis phase (research only)',
        complete: 'Operation completed with final data',
        error: 'Error occurred with details',
      },
    },
    examples: {
      spawn: {
        request: {
          task: 'Analyze codebase for security vulnerabilities',
          type: 'analysis',
          maxAgents: 5,
          topology: 'hierarchical',
          consensus: 'raft',
        },
        response: {
          swarmId: 'swarm-abc123',
          status: 'running',
          agentCount: 5,
          taskAnalysis: {
            complexity: 'high',
            estimatedSteps: 8,
            requiredCapabilities: ['security-analysis', 'code-review'],
            recommendedAgents: 5,
            estimatedDuration: 600000,
          },
        },
      },
      research: {
        request: {
          query: 'Latest React server components best practices',
          depth: 4,
          sources: ['web', 'docs', 'code'],
          output: 'report',
        },
      },
    },
    generatedAt: new Date().toISOString(),
  };
});
