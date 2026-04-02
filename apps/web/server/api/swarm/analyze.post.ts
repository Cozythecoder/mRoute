/**
 * POST /api/swarm/analyze - Analyze task without executing
 *
 * Body: {
 *   task: string - Task description to analyze
 *   type: TaskType - Type of task
 * }
 *
 * Response: TaskAnalysis from QueenCoordinator
 * {
 *   complexity: number (0-1),
 *   estimatedDurationMs: number,
 *   requiredCapabilities: string[],
 *   subtasks: SubTask[],
 *   confidence: number
 * }
 */

import {
  AgentManager,
  createSwarmAgentManager,
  type SwarmTaskType,
  type TaskAnalysis,
  type TaskPriority,
  type TopologyType,
} from '@mroute/core';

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
    }>(event);

    if (!body?.task) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Task description is required',
      });
    }

    const taskType = (body.type ?? 'custom') as SwarmTaskType;
    const task = body.task;

    // 2. Create temporary SwarmAgentManager for analysis
    const agentManager = new AgentManager();
    const swarmManager = createSwarmAgentManager(agentManager, {
      maxAgents: 1,
      enableHealthMonitoring: false,
    });

    await swarmManager.initialize();

    // 3. Create task definition with proper TaskId structure
    const priority: TaskPriority = 'normal';
    const taskDefinition = {
      id: { id: `analyze-${Date.now()}`, swarmId: 'temp', sequence: 1, priority },
      type: taskType,
      name: `Analysis: ${task.slice(0, 50)}`,
      description: task,
      priority,
      status: 'created' as const,
      dependencies: [],
      input: {},
      createdAt: new Date(),
      timeoutMs: 30000,
      retries: 0,
      maxRetries: 1,
      metadata: {},
    };

    // 4. Analyze task with QueenCoordinator
    const queen = swarmManager.getQueenCoordinator();
    const analysis = await queen.analyzeTask(taskDefinition);

    // 5. Clean up
    await swarmManager.shutdown();

    // 6. Return analysis
    return {
      task,
      type: taskType as SwarmTaskType,
      analysis: {
        analysisId: analysis.analysisId,
        taskId: analysis.taskId,
        complexity: analysis.complexity,
        complexityLevel: getComplexityLevel(analysis.complexity),
        estimatedDurationMs: analysis.estimatedDurationMs,
        estimatedDurationMinutes: Math.ceil(analysis.estimatedDurationMs / 60000),
        requiredCapabilities: analysis.requiredCapabilities,
        recommendedDomain: analysis.recommendedDomain,
        subtasks: analysis.subtasks.map((st) => ({
          id: st.id,
          name: st.name,
          description: st.description,
          type: st.type,
          priority: st.priority,
          estimatedDurationMs: st.estimatedDurationMs,
          requiredCapabilities: st.requiredCapabilities,
          dependencies: st.dependencies,
        })),
        subtaskCount: analysis.subtasks.length,
        resourceRequirements: {
          minAgents: analysis.resourceRequirements.minAgents,
          maxAgents: analysis.resourceRequirements.maxAgents,
          memoryMb: analysis.resourceRequirements.memoryMb,
          cpuIntensive: analysis.resourceRequirements.cpuIntensive,
          ioIntensive: analysis.resourceRequirements.ioIntensive,
          networkRequired: analysis.resourceRequirements.networkRequired,
        },
        confidence: analysis.confidence,
      },
      recommendations: generateRecommendations(analysis),
      analyzedAt: new Date().toISOString(),
    };
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Analyze Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Task analysis failed',
    });
  }
});

// Get human-readable complexity level
function getComplexityLevel(complexity: number): string {
  if (complexity < 0.3) return 'low';
  if (complexity < 0.6) return 'medium';
  if (complexity < 0.85) return 'high';
  return 'very-high';
}

// Generate recommendations based on analysis
function generateRecommendations(analysis: TaskAnalysis): {
  swarmSize: { min: number; recommended: number; max: number };
  topology: TopologyType;
  strategy: string;
  estimatedSteps: number;
  tips: string[];
} {
  // Determine topology based on complexity
  let topology: TopologyType = 'centralized';
  if (analysis.complexity > 0.7) {
    topology = 'hierarchical';
  } else if (analysis.complexity > 0.4) {
    topology = 'hybrid';
  }

  const recommendations = {
    swarmSize: {
      min: analysis.resourceRequirements.minAgents,
      recommended: Math.min(
        analysis.resourceRequirements.maxAgents,
        Math.max(analysis.resourceRequirements.minAgents, Math.ceil(analysis.complexity * 5))
      ),
      max: analysis.resourceRequirements.maxAgents,
    },
    topology,
    strategy: 'parallel-pipeline',
    estimatedSteps: analysis.subtasks.length,
    tips: [] as string[],
  };

  // Adjust based on complexity
  if (analysis.complexity > 0.7) {
    recommendations.strategy = 'fan-out-fan-in';
    recommendations.tips.push(
      'Use a hierarchical topology for better coordination of complex tasks',
      'Consider breaking down into smaller sub-swarms for parallel execution',
      'Enable verbose logging for debugging complex interactions'
    );
  } else if (analysis.complexity > 0.4) {
    recommendations.strategy = 'pipeline';
    recommendations.tips.push(
      'Hybrid topology balances coordination overhead with flexibility',
      'Use pipeline execution for dependent subtasks'
    );
  } else {
    recommendations.strategy = 'direct';
    recommendations.tips.push(
      'Simple tasks benefit from centralized coordination',
      'Fewer agents means lower overhead and faster completion'
    );
  }

  // Add resource-specific tips
  if (analysis.resourceRequirements.cpuIntensive) {
    recommendations.tips.push('Task is CPU-intensive: ensure adequate compute resources');
  }
  if (analysis.resourceRequirements.ioIntensive) {
    recommendations.tips.push('Task is I/O-intensive: consider network bandwidth');
  }
  if (analysis.resourceRequirements.networkRequired) {
    recommendations.tips.push('Network access required for web research or API calls');
  }

  // Add general tips
  recommendations.tips.push(
    `Recommended ${recommendations.swarmSize.recommended} agents (range: ${recommendations.swarmSize.min}-${recommendations.swarmSize.max})`,
    `Estimated completion time: ${Math.round(analysis.estimatedDurationMs / 60000)} minutes`,
    `Task confidence score: ${(analysis.confidence * 100).toFixed(1)}%`
  );

  return recommendations;
}
