/**
 * GET /api/swarm/topology - Get topology visualization data
 *
 * Query: { swarmId?: string }
 *
 * If no swarmId provided, returns sample topology structure.
 *
 * Response: {
 *   nodes: TopologyNode[],
 *   edges: TopologyEdge[],
 *   partitions: TopologyPartition[]
 * }
 *
 * For D3.ts force-directed graph visualization.
 */

import { activeSwarms } from './spawn.post';
import type { TopologyNode, AgentState } from '@mroute/core';

// Local type definitions for topology visualization
interface TopologyEdge {
  from: string;
  to: string;
  weight: number;
  type: 'command' | 'data' | 'consensus' | 'heartbeat';
}

interface VisualizationPartition {
  id: string;
  nodes: string[];
  leader: string;
  color: string;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // 1. Get query parameters
    const query = getQuery<{ swarmId?: string; type?: string }>(event);

    let nodes: Array<{
      id: string;
      agentId: string;
      role: string;
      status: string;
      group: number;
      weight: number;
      x?: number;
      y?: number;
    }> = [];
    let edges: TopologyEdge[] = [];
    let partitions: VisualizationPartition[] = [];

    // 2. If swarmId provided, get real topology
    if (query?.swarmId) {
      const swarm = activeSwarms.get(query.swarmId);

      if (!swarm) {
        throw createError({
          statusCode: 404,
          statusMessage: `Swarm not found: ${query.swarmId}`,
        });
      }

      const agents = swarm.swarmManager.getAllAgents();
      const topology = swarm.topology;

      // Generate nodes from agents
      nodes = agents.map((agent, index) => ({
        id: `node-${agent.id.id}`,
        agentId: agent.id.id,
        role: agent.type === 'coordinator' ? 'queen' : agent.type,
        status: agent.status,
        group: getRoleGroup(agent.type),
        weight: 1, // Simplified - all agents have equal weight in visualization
        // Pre-calculate positions for hierarchical layouts
        x: topology === 'hierarchical' ? calculateX(index, agents.length) : undefined,
        y: topology === 'hierarchical' ? calculateY(agent.type) : undefined,
      }));

      // Generate edges based on topology
      edges = generateEdges(agents, topology);

      // Generate partitions
      partitions = generatePartitions(agents, topology);
    } else {
      // 3. Return sample/demo topology
      const sampleType = (query?.type as 'mesh' | 'hierarchical' | 'centralized' | 'hybrid') ?? 'hierarchical';
      const sample = generateSampleTopology(sampleType);
      nodes = sample.nodes;
      edges = sample.edges;
      partitions = sample.partitions;
    }

    // 4. Return visualization data
    return {
      nodes,
      edges,
      partitions,
      metadata: {
        nodeCount: nodes.length,
        edgeCount: edges.length,
        partitionCount: partitions.length,
        topology: query?.swarmId
          ? activeSwarms.get(query.swarmId)?.topology ?? 'unknown'
          : (query?.type as string) ?? 'hierarchical',
        generatedAt: new Date().toISOString(),
      },
      // D3.ts specific configuration
      d3Config: {
        forceStrength: -300,
        linkDistance: 100,
        nodeRadius: {
          queen: 25,
          coordinator: 20,
          specialist: 18,
          worker: 15,
          observer: 12,
        },
        colors: {
          queen: '#FFD700',      // Gold
          coordinator: '#4CAF50', // Green
          specialist: '#2196F3',  // Blue
          worker: '#9E9E9E',     // Gray
          observer: '#FF9800',   // Orange
        },
        edgeColors: {
          command: '#F44336',    // Red
          data: '#2196F3',       // Blue
          consensus: '#4CAF50',  // Green
          heartbeat: '#9E9E9E', // Gray
        },
      },
    };
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Topology Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get topology',
    });
  }
});

// Get role group for coloring
function getRoleGroup(role: string): number {
  const groups: Record<string, number> = {
    queen: 1,
    coordinator: 2,
    specialist: 3,
    worker: 4,
    observer: 5,
  };
  return groups[role] ?? 4;
}

// Calculate X position for hierarchical layout
function calculateX(index: number, total: number): number {
  const spacing = 150;
  const startX = -(total * spacing) / 2;
  return startX + index * spacing;
}

// Calculate Y position for hierarchical layout based on role
function calculateY(role: string): number {
  const levels: Record<string, number> = {
    queen: 0,
    coordinator: 100,
    specialist: 200,
    worker: 200,
    observer: 300,
  };
  return levels[role] ?? 200;
}

// Generate edges based on topology
function generateEdges(
  agents: AgentState[],
  topology: string
): TopologyEdge[] {
  const edges: TopologyEdge[] = [];

  const queen = agents.find((a) => a.type === 'coordinator');
  const coordinators = agents.filter((a) => a.type === 'coordinator' || a.type === 'architect');
  const workers = agents.filter((a) => a.type !== 'coordinator' && a.type !== 'architect');

  switch (topology) {
    case 'hierarchical':
      // Queen to coordinators
      if (queen) {
        for (const coord of coordinators.filter((c) => c.id.id !== queen.id.id)) {
          edges.push({
            from: `node-${queen.id.id}`,
            to: `node-${coord.id.id}`,
            weight: 3,
            type: 'command',
          });
        }
        // Queen directly to some workers for high-priority
        for (let i = 0; i < Math.min(2, workers.length); i++) {
          edges.push({
            from: `node-${queen.id.id}`,
            to: `node-${workers[i]!.id.id}`,
            weight: 2,
            type: 'consensus',
          });
        }
      }
      // Coordinators to workers
      for (let i = 0; i < workers.length; i++) {
        const coord = coordinators[i % coordinators.length] ?? queen;
        if (coord && coord.id.id !== workers[i]!.id.id) {
          edges.push({
            from: `node-${coord.id.id}`,
            to: `node-${workers[i]!.id.id}`,
            weight: 1,
            type: 'data',
          });
        }
      }
      break;

    case 'mesh':
      // All nodes connected to all others (sparsely)
      for (let i = 0; i < agents.length; i++) {
        for (let j = i + 1; j < agents.length; j++) {
          if (Math.random() > 0.5) { // Not fully connected
            edges.push({
              from: `node-${agents[i]!.id.id}`,
              to: `node-${agents[j]!.id.id}`,
              weight: 1,
              type: Math.random() > 0.7 ? 'consensus' : 'data',
            });
          }
        }
      }
      break;

    case 'centralized':
      // All connect to queen
      if (queen) {
        for (const agent of agents) {
          if (agent.id.id !== queen.id.id) {
            edges.push({
              from: `node-${queen.id.id}`,
              to: `node-${agent.id.id}`,
              weight: agent.type === 'coordinator' ? 2 : 1,
              type: 'command',
            });
            edges.push({
              from: `node-${agent.id.id}`,
              to: `node-${queen.id.id}`,
              weight: 1,
              type: 'heartbeat',
            });
          }
        }
      }
      break;

    case 'hybrid':
      // Mix of hierarchical and mesh
      if (queen) {
        for (const coord of coordinators.filter((c) => c.id.id !== queen.id.id)) {
          edges.push({
            from: `node-${queen.id.id}`,
            to: `node-${coord.id.id}`,
            weight: 3,
            type: 'command',
          });
        }
      }
      // Workers form a mesh among themselves
      for (let i = 0; i < workers.length; i++) {
        for (let j = i + 1; j < Math.min(i + 3, workers.length); j++) {
          edges.push({
            from: `node-${workers[i]!.id.id}`,
            to: `node-${workers[j]!.id.id}`,
            weight: 1,
            type: 'data',
          });
        }
      }
      break;
  }

  return edges;
}

// Generate partitions for visualization
function generatePartitions(
  agents: AgentState[],
  topology: string
): VisualizationPartition[] {
  const partitions: VisualizationPartition[] = [];
  const colors = ['#FFEBEE', '#E3F2FD', '#E8F5E9', '#FFF3E0', '#F3E5F5'];

  const queen = agents.find((a) => a.type === 'coordinator');
  const workers = agents.filter((a) => a.type !== 'coordinator');

  if (topology === 'hierarchical' && queen) {
    // Create partitions based on work groups
    const groupSize = Math.ceil(workers.length / 3) || 1;
    for (let i = 0; i < 3 && i * groupSize < workers.length; i++) {
      const groupWorkers = workers.slice(i * groupSize, (i + 1) * groupSize);
      partitions.push({
        id: `partition-${i + 1}`,
        nodes: groupWorkers.map((w) => `node-${w.id.id}`),
        leader: `node-${queen.id.id}`,
        color: colors[i % colors.length]!,
      });
    }
  } else if (topology === 'mesh') {
    // Single partition for mesh
    partitions.push({
      id: 'partition-1',
      nodes: agents.map((a) => `node-${a.id.id}`),
      leader: queen ? `node-${queen.id.id}` : `node-${agents[0]!.id.id}`,
      color: colors[0]!,
    });
  }

  return partitions;
}

// Generate sample topology for demo
function generateSampleTopology(
  type: 'mesh' | 'hierarchical' | 'centralized' | 'hybrid'
): {
  nodes: Array<{
    id: string;
    agentId: string;
    role: string;
    status: string;
    group: number;
    weight: number;
  }>;
  edges: TopologyEdge[];
  partitions: VisualizationPartition[];
} {
  const nodes: Array<{
    id: string;
    agentId: string;
    role: string;
    status: string;
    group: number;
    weight: number;
  }> = [];

  // Create sample agents
  nodes.push({
    id: 'node-queen-1',
    agentId: 'sample-queen',
    role: 'queen',
    status: 'active',
    group: 1,
    weight: 3,
  });

  const coordinatorCount = type === 'centralized' ? 0 : 2;
  for (let i = 0; i < coordinatorCount; i++) {
    nodes.push({
      id: `node-coord-${i + 1}`,
      agentId: `sample-coord-${i + 1}`,
      role: 'coordinator',
      status: 'active',
      group: 2,
      weight: 2,
    });
  }

  const workerCount = type === 'mesh' ? 5 : 4;
  for (let i = 0; i < workerCount; i++) {
    nodes.push({
      id: `node-worker-${i + 1}`,
      agentId: `sample-worker-${i + 1}`,
      role: 'worker',
      status: 'active',
      group: 4,
      weight: 1,
    });
  }

  // Generate edges based on type using sample agents
  const sampleAgents = nodes.map((n) => ({
    id: { id: n.agentId, swarmId: 'sample', type: n.role as any, instance: 1 },
    type: n.role as any,
    name: n.agentId,
    status: n.status as any,
    capabilities: {} as any,
    metrics: {} as any,
    workload: 0,
    health: 1,
    lastHeartbeat: new Date(),
    connections: [],
  })) as AgentState[];

  const generatedEdges = generateEdges(sampleAgents, type);

  return {
    nodes,
    edges: generatedEdges,
    partitions: generatePartitions(sampleAgents, type),
  };
}
