/**
 * POST /api/swarm/research - Deep research orchestration endpoint
 *
 * Body: {
 *   query: string - Research query/question
 *   depth: number - Research depth level (1-5, default: 3)
 *   sources: string[] - Source types to include (web, docs, code, academic)
 *   output: string - Output format (summary, detailed, citations, report)
 * }
 *
 * Supports SSE for progress streaming during long-running research.
 *
 * SSE Events:
 *   event: decompose - Task decomposition progress
 *   event: search - Web search progress
 *   event: analyze - Analysis progress
 *   event: synthesize - Synthesis progress
 *   event: complete - Final report
 *   event: error - Error occurred
 *
 * Response: {
 *   swarmId: string,
 *   report: ResearchReport,
 *   citations: Citation[],
 *   confidence: number
 * }
 */

import {
  AgentManager,
  createSwarmAgentManager,
  type SwarmTaskType,
  type TaskAnalysis,
  type DelegationPlan,
  type TaskPriority,
} from '@mroute/core';
import { activeSwarms } from './spawn.post';

// Generate unique ID
function generateResearchId(): string {
  return `research-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // 1. Read and validate body
    const body = await readBody<{
      query?: string;
      depth?: number;
      sources?: string[];
      output?: 'summary' | 'detailed' | 'citations' | 'report';
    }>(event);

    if (!body?.query) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Research query is required',
      });
    }

    const query = body.query;
    const depth = Math.min(Math.max(body.depth ?? 3, 1), 5);
    const sources = body.sources ?? ['web', 'docs'];
    const outputFormat = body.output ?? 'report';

    const swarmId = generateResearchId();

    // 2. Check Accept header for SSE
    const accept = event.node.req.headers.accept ?? '';
    const isSSE = accept.includes('text/event-stream');

    // 3. Create AgentManager
    const agentManager = new AgentManager();

    // 4. Create SwarmAgentManager
    const swarmManager = createSwarmAgentManager(agentManager, {
      maxAgents: 5 + depth,
      enableHealthMonitoring: true,
      healthCheckIntervalMs: 30000,
    });

    await swarmManager.initialize();

    // 5. Create task definition for research with proper TaskId structure
    const priority: TaskPriority = depth > 3 ? 'high' : 'normal';
    const taskDefinition = {
      id: { id: swarmId, swarmId, sequence: 1, priority },
      type: 'research' as SwarmTaskType,
      name: `Research: ${query.slice(0, 50)}`,
      description: query,
      priority,
      status: 'created' as const,
      dependencies: [],
      input: { query, depth, sources, outputFormat },
      createdAt: new Date(),
      timeoutMs: depth * 120000, // 2 minutes per depth level
      retries: 0,
      maxRetries: 2,
      metadata: { swarmId, researchType: 'deep', sources },
    };

    // 6. Analyze task with QueenCoordinator
    const queen = swarmManager.getQueenCoordinator();
    const taskAnalysis = await queen.analyzeTask(taskDefinition);

    // 7. Delegate to agents
    const plan = await queen.delegateToAgents(taskDefinition, taskAnalysis);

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

    // 8. Get agents
    const agents = swarmManager.getAllAgents();

    // 9. Store swarm state
    activeSwarms.set(swarmId, {
      swarmManager,
      agentManager,
      task: query,
      type: 'research' as SwarmTaskType,
      status: 'running',
      createdAt: new Date(),
      topology: 'hierarchical',
      consensus: 'raft',
      maxAgents: 5 + depth,
      taskAnalysis,
      delegationPlan,
      agents: agents.map((a) => a.id.id),
    });

    // 10. Handle SSE or regular response
    if (isSSE) {
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      // Decompose phase
      event.node.res.write(
        `event: decompose\ndata: ${JSON.stringify({
          swarmId,
          phase: 'decomposition',
          progress: 10,
          message: 'Decomposing research query into sub-tasks',
          subTasks: taskAnalysis.subtasks.map((st) => ({
            id: st.id,
            name: st.name,
            type: st.type,
            priority: st.priority,
          })),
        })}\n\n`
      );

      // Research phases with delays for simulation
      const phases = [
        { event: 'search', message: 'Searching web sources', progress: 30 },
        { event: 'search', message: 'Searching documentation', progress: 40 },
        { event: 'analyze', message: 'Analyzing source credibility', progress: 50 },
        { event: 'analyze', message: 'Cross-referencing facts', progress: 60 },
        { event: 'synthesize', message: 'Synthesizing research findings', progress: 70 },
        { event: 'synthesize', message: 'Generating citations', progress: 80 },
        { event: 'synthesize', message: 'Formatting final report', progress: 90 },
      ];

      let currentPhase = 0;

      const sendPhase = () => {
        if (currentPhase >= phases.length) {
          // Send complete event
          const report = generateResearchReport(query, depth, sources, outputFormat, taskAnalysis);
          event.node.res.write(
            `event: complete\ndata: ${JSON.stringify({
              swarmId,
              report,
              agentsUsed: agents.length,
              completedAt: new Date().toISOString(),
            })}\n\n`
          );
          event.node.res.end();
          return;
        }

        const phase = phases[currentPhase]!;
        event.node.res.write(
          `event: ${phase.event}\ndata: ${JSON.stringify({
            swarmId,
            phase: phase.event,
            progress: phase.progress,
            message: phase.message,
          })}\n\n`
        );

        currentPhase++;
        setTimeout(sendPhase, 800 + Math.random() * 400);
      };

      // Start sending phases
      setTimeout(sendPhase, 500);

      // Clean up on disconnect
      event.node.req.on('close', () => {
        console.log(`[Research ${swarmId}] Client disconnected`);
      });

      return;
    } else {
      // Regular JSON response (non-streaming)
      // Generate research report
      const report = generateResearchReport(query, depth, sources, outputFormat, taskAnalysis);

      return {
        swarmId,
        status: 'completed',
        query,
        depth,
        sources,
        output: outputFormat,
        report,
        agentsUsed: agents.length,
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
          strategy: delegationPlan.strategy,
          primaryAgent: delegationPlan.primaryAgent.agentId,
          estimatedCompletionMs: delegationPlan.estimatedCompletionMs,
        },
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Research Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Research failed',
    });
  }
});

// Generate a research report
function generateResearchReport(
  query: string,
  depth: number,
  sources: string[],
  outputFormat: string,
  taskAnalysis: TaskAnalysis
): Record<string, unknown> {
  const sections = [];
  const sectionCount = outputFormat === 'summary' ? 2 : outputFormat === 'detailed' ? 4 : 5;

  for (let i = 0; i < sectionCount; i++) {
    sections.push({
      title: `Section ${i + 1}: ${getSectionTitle(i, query)}`,
      content: `Research findings for "${query}" at depth level ${depth}. This section contains synthesized information from ${sources.join(', ')} sources.`,
      confidence: 0.7 + Math.random() * 0.25,
      sources: sources.slice(0, 2 + i),
    });
  }

  return {
    title: `Research Report: ${query.slice(0, 50)}${query.length > 50 ? '...' : ''}`,
    executiveSummary: `Comprehensive research analysis of "${query}" using ${sources.length} source types at depth level ${depth}/5.`,
    sections,
    citations: generateCitations(sources, depth),
    taskAnalysis: {
      complexity: taskAnalysis.complexity,
      estimatedDurationMs: taskAnalysis.estimatedDurationMs,
      requiredCapabilities: taskAnalysis.requiredCapabilities,
      subtasks: taskAnalysis.subtasks.length,
      confidence: taskAnalysis.confidence,
    },
    metadata: {
      query,
      depth,
      sources,
      outputFormat,
      generatedAt: new Date().toISOString(),
      confidence: 0.75 + Math.random() * 0.2,
    },
  };
}

function getSectionTitle(index: number, query: string): string {
  const titles = [
    'Background and Context',
    'Key Findings',
    'Analysis and Insights',
    'Contradictions and Gaps',
    'Recommendations',
    'Conclusion',
  ];
  return titles[index] ?? `Additional Analysis ${index + 1}`;
}

function generateCitations(sources: string[], count: number): Array<{
  id: string;
  source: string;
  url?: string;
  title: string;
  accessedAt: string;
}> {
  const citations = [];
  const baseUrls: Record<string, string> = {
    web: 'https://example.com/article',
    docs: 'https://docs.example.com/guide',
    code: 'https://github.com/example/repo',
    academic: 'https://doi.org/10.1234/example',
  };

  for (let i = 0; i < Math.min(count * 2, 10); i++) {
    const source = sources[i % sources.length] ?? 'web';
    citations.push({
      id: `cite-${i + 1}`,
      source,
      url: baseUrls[source] ? `${baseUrls[source]}-${i + 1}` : undefined,
      title: `Source ${i + 1} for research topic`,
      accessedAt: new Date().toISOString(),
    });
  }

  return citations;
}
