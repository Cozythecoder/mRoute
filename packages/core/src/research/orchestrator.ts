/**
 * Deep Research Orchestrator
 * Multi-step research using swarm coordination and agent spawning
 */

import { EventEmitter } from 'events';
import type { SpawnerAgentManager } from '../agent-manager.js';
import type { QueenCoordinator, TaskAnalysis } from '../swarm/queen-coordinator.js';
import type { WebSearchTool, WebFetchTool } from '../tools/web-tools.js';
import type {
  ResearchQuery,
  ResearchPhase,
  ResearchPhaseType,
  ResearchPhaseStatus,
  ResearchFinding,
  ResearchSource,
  ResearchReport,
  ReportMetadata,
  ResearchSection,
  ResearchAgentAssignment,
  DeepResearchConfig,
  ResearchProgressEvent,
  DecomposedQuery,
  SubQuery,
  SearchAgentTask,
  AgentSearchResult,
  SynthesisAgentTask,
  DuplicateGroup,
  FindingSimilarity,
  FactCheckResult,
  ResearchDepth,
  ResearchOutputFormat,
  PhaseMetrics,
} from './types.js';
import { DEFAULT_RESEARCH_CONFIG } from './types.js';

// =============================================================================
// Orchestrator Events
// =============================================================================

export interface DeepResearchOrchestratorEvents {
  'research:started': { sessionId: string; query: ResearchQuery };
  'research:phase:started': { sessionId: string; phase: ResearchPhaseType; phaseId: string };
  'research:phase:progress': { sessionId: string; phase: ResearchPhaseType; progress: number; message: string };
  'research:phase:complete': { sessionId: string; phase: ResearchPhaseType; phaseId: string; findings: number };
  'research:phase:error': { sessionId: string; phase: ResearchPhaseType; error: string };
  'research:agent:spawned': { sessionId: string; agentId: string; subQuery: string };
  'research:agent:complete': { sessionId: string; agentId: string; findings: number };
  'research:source:found': { sessionId: string; source: ResearchSource };
  'research:finding:extracted': { sessionId: string; finding: ResearchFinding };
  'research:analysis:complete': { sessionId: string; duplicatesFound: number; factsChecked: number };
  'research:report:generating': { sessionId: string; format: ResearchOutputFormat };
  'research:complete': { sessionId: string; report: ResearchReport };
  'research:error': { sessionId: string; error: Error };
}

// =============================================================================
// Deep Research Orchestrator
// =============================================================================

export class DeepResearchOrchestrator extends EventEmitter {
  private config: DeepResearchConfig;
  private agentManager: SpawnerAgentManager;
  private queenCoordinator?: QueenCoordinator;
  private webSearch: WebSearchTool;
  private webFetch: WebFetchTool;

  private activeSessions = new Map<string, ResearchSession>();
  private sessionCounter = 0;

  constructor(
    agentManager: SpawnerAgentManager,
    webSearch: WebSearchTool,
    webFetch: WebFetchTool,
    config: Partial<DeepResearchConfig> = {},
    queenCoordinator?: QueenCoordinator
  ) {
    super();
    this.agentManager = agentManager;
    this.webSearch = webSearch;
    this.webFetch = webFetch;
    this.queenCoordinator = queenCoordinator;
    this.config = { ...DEFAULT_RESEARCH_CONFIG, ...config };
  }

  // ===========================================================================
  // Main Research Execution
  // ===========================================================================

  async executeResearch(query: ResearchQuery): Promise<ResearchReport> {
    const sessionId = this.generateSessionId();
    const startTime = Date.now();

    this.emitEvent('research:started', { sessionId, query });

    try {
      // Initialize session
      const session: ResearchSession = {
        id: sessionId,
        query,
        phases: [],
        findings: [],
        sources: [],
        startTime,
      };
      this.activeSessions.set(sessionId, session);

      // Phase 1: Query Decomposition
      const phase1 = await this.executePhase(session, 'decomposition', async () => {
        const decomposed = await this.decomposeQuery(query);
        return {
          subQueries: decomposed.subQueries.map(sq => sq.query),
          findings: [],
          sources: [],
          metadata: { strategy: decomposed.strategy, complexity: decomposed.complexity },
        };
      });
      session.phases.push(phase1);

      // Phase 2: Information Gathering (parallel)
      const phase2 = await this.executePhase(session, 'gathering', async () => {
        const subQueries = this.extractSubQueriesFromPhase(phase1);
        const searchResults = await this.spawnParallelSearchAgents(session, subQueries, query);

        // Aggregate findings and sources
        const allFindings: ResearchFinding[] = [];
        const allSources: ResearchSource[] = [];

        for (const result of searchResults) {
          if (result.success) {
            allFindings.push(...result.findings);
            allSources.push(...result.sources);
          }
        }

        // Update session
        session.findings.push(...allFindings);
        session.sources.push(...allSources);

        return {
          subQueries,
          findings: allFindings,
          sources: allSources,
          metadata: { agentsUsed: searchResults.length, successfulAgents: searchResults.filter(r => r.success).length },
        };
      });
      session.phases.push(phase2);

      // Phase 3: Analysis (deduplication and fact-checking)
      const phase3 = await this.executePhase(session, 'analysis', async () => {
        let findings = session.findings;
        let duplicatesFound = 0;

        // Deduplicate if enabled
        if (this.config.enableDeduplication) {
          const deduped = this.deduplicateFindings(findings);
          findings = deduped.map(g => g.canonicalFinding);
          duplicatesFound = deduped.reduce((sum, g) => sum + g.duplicates.length, 0);
        }

        // Fact-check if enabled
        let factsChecked = 0;
        if (this.config.enableFactChecking) {
          const factCheckResults = await this.factCheckFindings(session, findings);
          // Filter out contradicted findings
          findings = findings.filter(f => {
            const check = factCheckResults.find(fc => fc.findingId === f.id);
            return !check || check.status !== 'contradicted';
          });
          factsChecked = factCheckResults.length;
        }

        // Update session findings with deduplicated/checked results
        session.findings = findings;

        return {
          subQueries: [],
          findings,
          sources: session.sources,
          metadata: { duplicatesFound, factsChecked },
        };
      });
      session.phases.push(phase3);

      // Phase 4: Synthesis
      const phase4 = await this.executePhase(session, 'synthesis', async () => {
        const report = await this.synthesizeReport(session);
        return {
          subQueries: [],
          findings: session.findings,
          sources: session.sources,
          metadata: { reportGenerated: true },
        };
      });
      session.phases.push(phase4);

      // Compile final report
      const report = this.compileReport(session);

      this.emitEvent('research:complete', { sessionId, report });

      // Cleanup
      this.activeSessions.delete(sessionId);

      return report;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.emitEvent('research:error', { sessionId, error: err });
      this.activeSessions.delete(sessionId);
      throw err;
    }
  }

  // ===========================================================================
  // Phase Execution
  // ===========================================================================

  private async executePhase<T>(
    session: ResearchSession,
    phaseType: ResearchPhaseType,
    executor: () => Promise<{
      subQueries: string[];
      findings: ResearchFinding[];
      sources: ResearchSource[];
      metadata?: Record<string, unknown>;
    }>
  ): Promise<ResearchPhase> {
    const phaseId = `${session.id}_${phaseType}`;

    const phase: ResearchPhase = {
      id: phaseId,
      type: phaseType,
      name: this.getPhaseName(phaseType),
      status: 'running',
      subQueries: [],
      findings: [],
      sources: [],
      agents: [],
      startedAt: new Date(),
      metrics: { agentCount: 0, queriesExecuted: 0, sourcesFound: 0, findingsCount: 0, durationMs: 0 },
    };

    this.emitEvent('research:phase:started', { sessionId: session.id, phase: phaseType, phaseId });
    this.emitProgress(session.id, phaseType, 0, `Starting ${phase.name}...`);

    const phaseStartTime = Date.now();

    try {
      const result = await this.runWithTimeout(
        executor(),
        this.config.maxPhaseTimeMs,
        `Phase ${phaseType} timed out`
      );

      phase.subQueries = result.subQueries;
      phase.findings = result.findings;
      phase.sources = result.sources;
      phase.status = 'complete';
      phase.completedAt = new Date();
      phase.metrics = {
        agentCount: phase.agents.length,
        queriesExecuted: result.subQueries.length,
        sourcesFound: result.sources.length,
        findingsCount: result.findings.length,
        durationMs: Date.now() - phaseStartTime,
      };

      this.emitProgress(session.id, phaseType, 100, `${phase.name} complete`);
      this.emitEvent('research:phase:complete', {
        sessionId: session.id,
        phase: phaseType,
        phaseId,
        findings: result.findings.length,
      });

      return phase;
    } catch (error) {
      phase.status = 'error';
      phase.error = error instanceof Error ? error.message : String(error);
      phase.completedAt = new Date();
      phase.metrics.durationMs = Date.now() - phaseStartTime;

      this.emitEvent('research:phase:error', {
        sessionId: session.id,
        phase: phaseType,
        error: phase.error,
      });

      // Return partial phase even on error
      return phase;
    }
  }

  private getPhaseName(phaseType: ResearchPhaseType): string {
    const names: Record<ResearchPhaseType, string> = {
      decomposition: 'Query Decomposition',
      gathering: 'Information Gathering',
      analysis: 'Analysis & Verification',
      synthesis: 'Report Synthesis',
      validation: 'Validation',
    };
    return names[phaseType];
  }

  // ===========================================================================
  // Phase 1: Query Decomposition
  // ===========================================================================

  private async decomposeQuery(query: ResearchQuery): Promise<DecomposedQuery> {
    // If QueenCoordinator is available, use it for task analysis
    if (this.queenCoordinator) {
      // Create a synthetic task for analysis
      const syntheticTask = {
        id: { id: `research_${Date.now()}`, swarmId: 'research', sequence: 0, priority: this.depthToPriority(query.depth) } as import('../swarm/types.js').TaskId,
        type: 'research' as const,
        name: `Research: ${query.query.substring(0, 50)}`,
        description: query.query,
        priority: this.depthToPriority(query.depth),
        status: 'created' as const,
        domain: 'core' as const,
        estimatedDuration: this.depthToDuration(query.depth),
        requiredCapabilities: ['research', 'analysis'],
        dependencies: [],
        input: { query: query.query },
        createdAt: new Date(),
        timeoutMs: query.maxTimeMs || 300000,
        retries: 0,
        maxRetries: 2,
        metadata: {},
      };

      const analysis = await this.queenCoordinator.analyzeTask(syntheticTask);

      return {
        originalQuery: query.query,
        subQueries: analysis.subtasks.map(st => ({
          id: st.id,
          query: st.description,
          focus: st.name,
          priority: this.mapPriority(st.priority),
          dependencies: st.dependencies,
          recommendedSources: query.sources,
          expectedOutput: 'mixed',
        })),
        strategy: this.mapExecutionStrategy(analysis.subtasks),
        complexity: analysis.complexity,
      };
    }

    // Fallback: Simple decomposition based on query structure
    const subQueries = this.simpleDecomposition(query);

    return {
      originalQuery: query.query,
      subQueries,
      strategy: query.depth >= 4 ? 'staged' : 'parallel',
      complexity: query.depth * 0.2,
    };
  }

  private simpleDecomposition(query: ResearchQuery): SubQuery[] {
    // Split complex queries into aspects
    const aspects = this.identifyQueryAspects(query.query);

    return aspects.map((aspect, index) => ({
      id: `sq_${index}`,
      query: `${aspect} related to: ${query.query}`,
      focus: aspect,
      priority: 3,
      dependencies: [],
      recommendedSources: query.sources,
      expectedOutput: 'mixed',
    }));
  }

  private identifyQueryAspects(query: string): string[] {
    // Simple keyword-based aspect extraction
    const aspects: string[] = [];
    const lowerQuery = query.toLowerCase();

    // Common research aspects
    if (lowerQuery.includes('what') || lowerQuery.includes('how')) aspects.push('explanation');
    if (lowerQuery.includes('compare') || lowerQuery.includes('vs') || lowerQuery.includes('versus')) aspects.push('comparison');
    if (lowerQuery.includes('best') || lowerQuery.includes('top')) aspects.push('ranking');
    if (lowerQuery.includes('history') || lowerQuery.includes('evolution')) aspects.push('history');
    if (lowerQuery.includes('future') || lowerQuery.includes('upcoming')) aspects.push('future');
    if (lowerQuery.includes('problem') || lowerQuery.includes('issue')) aspects.push('issues');
    if (lowerQuery.includes('solution') || lowerQuery.includes('fix')) aspects.push('solutions');

    // If no specific aspects found, create general sub-queries
    if (aspects.length === 0) {
      aspects.push('overview', 'details', 'examples');
    }

    return aspects;
  }

  private depthToPriority(depth: ResearchDepth): 'critical' | 'high' | 'normal' | 'low' | 'background' {
    const priorities: Record<ResearchDepth, 'critical' | 'high' | 'normal' | 'low' | 'background'> = {
      1: 'background',
      2: 'low',
      3: 'normal',
      4: 'high',
      5: 'critical',
    };
    return priorities[depth];
  }

  private depthToDuration(depth: ResearchDepth): number {
    // Duration in ms based on depth
    return depth * 30000; // 30 seconds to 2.5 minutes
  }

  private mapPriority(priority: string): number {
    const priorityMap: Record<string, number> = {
      critical: 5,
      high: 4,
      normal: 3,
      low: 2,
      background: 1,
    };
    return priorityMap[priority] || 3;
  }

  private mapExecutionStrategy(subtasks: { dependencies: string[] }[]): 'parallel' | 'sequential' | 'staged' | 'focused' {
    const hasDependencies = subtasks.some(st => st.dependencies.length > 0);
    if (!hasDependencies) return 'parallel';
    if (subtasks.length > 5) return 'staged';
    return 'sequential';
  }

  // ===========================================================================
  // Phase 2: Information Gathering
  // ===========================================================================

  private extractSubQueriesFromPhase(phase: ResearchPhase): string[] {
    return phase.subQueries.length > 0
      ? phase.subQueries
      : [phase.findings[0]?.content || '']; // Fallback
  }

  private async spawnParallelSearchAgents(
    session: ResearchSession,
    subQueries: string[],
    originalQuery: ResearchQuery
  ): Promise<AgentSearchResult[]> {
    // Limit concurrent agents
    const concurrentLimit = Math.min(this.config.maxConcurrentAgents, subQueries.length);

    // Create agent tasks
    const tasks: SearchAgentTask[] = subQueries.slice(0, concurrentLimit).map((sq, index) => ({
      id: `${session.id}_search_${index}`,
      subQuery: sq,
      sources: originalQuery.sources,
      maxSources: this.config.maxSourcesPerQuery,
      depth: originalQuery.depth,
      timeoutMs: this.config.maxPhaseTimeMs / concurrentLimit,
    }));

    // Spawn agents in parallel
    const agentPromises = tasks.map(task => this.spawnSearchAgent(session, task));

    return Promise.all(agentPromises);
  }

  private async spawnSearchAgent(session: ResearchSession, task: SearchAgentTask): Promise<AgentSearchResult> {
    const agentId = `${session.id}_agent_${task.id}`;

    this.emitEvent('research:agent:spawned', { sessionId: session.id, agentId, subQuery: task.subQuery });

    const startTime = Date.now();
    const findings: ResearchFinding[] = [];
    const sources: ResearchSource[] = [];

    try {
      // Execute web search if web sources enabled
      if (task.sources.includes('web')) {
        const webResults = await this.executeWebSearch(session, task);
        sources.push(...webResults.sources);
        findings.push(...webResults.findings);
      }

      // Execute local search if local sources enabled
      if (task.sources.includes('local')) {
        const localResults = await this.executeLocalSearch(session, task);
        sources.push(...localResults.sources);
        findings.push(...localResults.findings);
      }

      // Execute codebase search if codebase sources enabled
      if (task.sources.includes('codebase')) {
        const codeResults = await this.executeCodebaseSearch(session, task);
        sources.push(...codeResults.sources);
        findings.push(...codeResults.findings);
      }

      this.emitEvent('research:agent:complete', { sessionId: session.id, agentId, findings: findings.length });

      return {
        agentId,
        subQuery: task.subQuery,
        findings,
        sources,
        durationMs: Date.now() - startTime,
        success: true,
      };
    } catch (error) {
      return {
        agentId,
        subQuery: task.subQuery,
        findings,
        sources,
        durationMs: Date.now() - startTime,
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async executeWebSearch(
    session: ResearchSession,
    task: SearchAgentTask
  ): Promise<{ sources: ResearchSource[]; findings: ResearchFinding[] }> {
    const sources: ResearchSource[] = [];
    const findings: ResearchFinding[] = [];

    try {
      // Use WebSearchTool
      const searchResult = await this.webSearch.execute(
        {
          query: task.subQuery,
          numResults: task.maxSources,
        },
        { permissions: { webSearch: true, webAccess: true, fileRead: true, fileWrite: false, fileEdit: false, commandExecute: false, dangerousCommands: false, spawnAgent: false, useSkill: false, manageTasks: false }, requestId: `${session.id}_websearch`, workspaceRoot: process.cwd() }
      );

      if (searchResult && typeof searchResult === 'object' && 'results' in searchResult) {
        const results = (searchResult as { results?: Array<{ title: string; url: string; snippet: string }> }).results || [];

        for (const result of results.slice(0, task.maxSources)) {
          const source: ResearchSource = {
            id: `web_${Date.now()}_${sources.length}`,
            url: result.url,
            title: result.title,
            type: 'web',
            relevance: 0.7, // Base relevance
            accessedAt: new Date(),
            snippet: result.snippet,
          };

          sources.push(source);

          // Create finding from snippet
          const finding: ResearchFinding = {
            id: `finding_${Date.now()}_${findings.length}`,
            content: result.snippet,
            confidence: 0.6,
            source,
            extractedBy: `${session.id}_web_search`,
            extractedAt: new Date(),
            category: 'web_search',
            relatedFindings: [],
          };

          findings.push(finding);

          this.emitEvent('research:source:found', { sessionId: session.id, source });
          this.emitEvent('research:finding:extracted', { sessionId: session.id, finding });
        }
      }
    } catch (error) {
      // Log but don't fail - web search is best effort
      console.warn(`Web search failed for "${task.subQuery}":`, error);
    }

    return { sources, findings };
  }

  private async executeLocalSearch(
    _session: ResearchSession,
    _task: SearchAgentTask
  ): Promise<{ sources: ResearchSource[]; findings: ResearchFinding[] }> {
    // Local document search - placeholder implementation
    // Would integrate with file system search, document indexing, etc.
    return { sources: [], findings: [] };
  }

  private async executeCodebaseSearch(
    _session: ResearchSession,
    _task: SearchAgentTask
  ): Promise<{ sources: ResearchSource[]; findings: ResearchFinding[] }> {
    // Codebase search - placeholder implementation
    // Would integrate with code search tools, AST analysis, etc.
    return { sources: [], findings: [] };
  }

  // ===========================================================================
  // Phase 3: Analysis
  // ===========================================================================

  private deduplicateFindings(findings: ResearchFinding[]): DuplicateGroup[] {
    const groups: DuplicateGroup[] = [];
    const processed = new Set<string>();

    for (const finding of findings) {
      if (processed.has(finding.id)) continue;

      const duplicates: string[] = [];
      const similarityScores = new Map<string, number>();

      for (const other of findings) {
        if (finding.id === other.id) continue;
        if (processed.has(other.id)) continue;

        const similarity = this.calculateSimilarity(finding.content, other.content);

        if (similarity > 0.8) {
          duplicates.push(other.id);
          similarityScores.set(other.id, similarity);
          processed.add(other.id);
        }
      }

      groups.push({
        id: `group_${finding.id}`,
        canonicalFinding: finding,
        duplicates,
        similarityScores,
      });

      processed.add(finding.id);
    }

    this.emitEvent('research:analysis:complete', {
      sessionId: 'analysis',
      duplicatesFound: groups.reduce((sum, g) => sum + g.duplicates.length, 0),
      factsChecked: 0,
    });

    return groups;
  }

  private calculateSimilarity(text1: string, text2: string): number {
    // Simple Jaccard similarity on word sets
    const words1 = new Set(text1.toLowerCase().split(/\s+/));
    const words2 = new Set(text2.toLowerCase().split(/\s+/));

    const intersection = new Set([...words1].filter(w => words2.has(w)));
    const union = new Set([...words1, ...words2]);

    return intersection.size / union.size;
  }

  private async factCheckFindings(session: ResearchSession, findings: ResearchFinding[]): Promise<FactCheckResult[]> {
    // Fact checking - cross-reference findings against sources
    const results: FactCheckResult[] = [];

    for (const finding of findings) {
      // Simple verification: check if finding content appears in source
      let status: FactCheckResult['status'] = 'unverified';
      let confidence = 0.5;

      if (finding.source) {
        // If we have the source content, verify
        const sourceContent = finding.source.snippet || '';
        const similarity = this.calculateSimilarity(finding.content, sourceContent);

        if (similarity > 0.7) {
          status = 'verified';
          confidence = similarity;
        } else if (similarity > 0.4) {
          status = 'uncertain';
          confidence = similarity;
        }
      }

      results.push({
        findingId: finding.id,
        status,
        confidence,
        supportingEvidence: status === 'verified' ? [finding.source?.url || ''] : [],
        contradictingEvidence: [],
      });
    }

    return results;
  }

  // ===========================================================================
  // Phase 4: Synthesis
  // ===========================================================================

  private async synthesizeReport(session: ResearchSession): Promise<ResearchReport> {
    this.emitEvent('research:report:generating', {
      sessionId: session.id,
      format: session.query.outputFormat,
    });

    // Group findings by category
    const categorizedFindings = this.categorizeFindings(session.findings);

    // Generate executive summary
    const executiveSummary = this.generateExecutiveSummary(session, categorizedFindings);

    // Generate recommendations
    const recommendations = this.generateRecommendations(session.findings);

    // Build sections for detailed/report format
    const sections = this.buildReportSections(session, categorizedFindings);

    // Compile final report
    const report: ResearchReport = {
      query: session.query.query,
      executiveSummary,
      phases: session.phases,
      findings: session.findings.slice(0, this.config.maxFindingsInReport),
      recommendations,
      citations: this.deduplicateSources(session.sources),
      generatedAt: new Date(),
      totalDurationMs: Date.now() - session.startTime,
      metadata: this.buildReportMetadata(session),
      sections: session.query.outputFormat !== 'summary' ? sections : undefined,
    };

    return report;
  }

  private categorizeFindings(findings: ResearchFinding[]): Map<string, ResearchFinding[]> {
    const categories = new Map<string, ResearchFinding[]>();

    for (const finding of findings) {
      const category = finding.category || 'general';
      if (!categories.has(category)) {
        categories.set(category, []);
      }
      categories.get(category)!.push(finding);
    }

    return categories;
  }

  private generateExecutiveSummary(
    session: ResearchSession,
    categorizedFindings: Map<string, ResearchFinding[]>
  ): string {
    const totalFindings = session.findings.length;
    const highConfidenceFindings = session.findings.filter(f => f.confidence > 0.8).length;
    const totalSources = session.sources.length;

    const totalDurationMs = session.totalDurationMs ?? (Date.now() - session.startTime);
    const categorySummaries: string[] = [];
    for (const [category, findings] of categorizedFindings) {
      categorySummaries.push(`${findings.length} findings in ${category}`);
    }

    return `Research on "${session.query.query}" yielded ${totalFindings} findings from ${totalSources} sources. ` +
      `${highConfidenceFindings} findings had high confidence (>0.8). ` +
      `Categories covered: ${categorySummaries.join(', ') || 'general'}. ` +
      `Research depth: ${session.query.depth}/5. ` +
      `Completed in ${(totalDurationMs / 1000).toFixed(1)}s.`;
  }

  private generateRecommendations(findings: ResearchFinding[]): string[] {
    const recommendations: string[] = [];

    // Extract potential recommendations from high-confidence findings
    const highConfidence = findings.filter(f => f.confidence > 0.7);

    for (const finding of highConfidence.slice(0, 5)) {
      // Simple heuristic: findings with action words might be recommendations
      const content = finding.content.toLowerCase();
      if (content.includes('should') || content.includes('recommend') || content.includes('consider')) {
        recommendations.push(finding.content);
      }
    }

    // Add generic recommendations if none found
    if (recommendations.length === 0 && findings.length > 0) {
      recommendations.push('Review the key findings for detailed insights.');
      recommendations.push('Consider verifying high-confidence findings with additional sources.');
    }

    return [...new Set(recommendations)]; // Deduplicate
  }

  private buildReportSections(
    session: ResearchSession,
    categorizedFindings: Map<string, ResearchFinding[]>
  ): ResearchSection[] {
    const sections: ResearchSection[] = [];

    // Create a section for each category
    for (const [category, findings] of categorizedFindings) {
      const sortedFindings = findings
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 10); // Top 10 per category

      const content = sortedFindings
        .map(f => `- ${f.content} (confidence: ${(f.confidence * 100).toFixed(0)}%)`)
        .join('\n');

      sections.push({
        title: category.charAt(0).toUpperCase() + category.slice(1),
        content,
        findings: sortedFindings.map(f => f.id),
        sources: [...new Set(sortedFindings.map(f => f.source.id))],
      });
    }

    return sections;
  }

  private compileReport(session: ResearchSession): ResearchReport {
    return {
      query: session.query.query,
      executiveSummary: this.generateExecutiveSummary(session, this.categorizeFindings(session.findings)),
      phases: session.phases,
      findings: session.findings,
      recommendations: this.generateRecommendations(session.findings),
      citations: this.deduplicateSources(session.sources),
      generatedAt: new Date(),
      totalDurationMs: Date.now() - session.startTime,
      metadata: this.buildReportMetadata(session),
    };
  }

  private buildReportMetadata(session: ResearchSession): ReportMetadata {
    const totalQueries = session.phases.reduce((sum, p) => sum + p.subQueries.length, 0);
    const avgConfidence = session.findings.length > 0
      ? session.findings.reduce((sum, f) => sum + f.confidence, 0) / session.findings.length
      : 0;

    return {
      depth: session.query.depth,
      sources: session.query.sources,
      outputFormat: session.query.outputFormat,
      totalQueries,
      totalSources: session.sources.length,
      totalFindings: session.findings.length,
      avgConfidence,
    };
  }

  private deduplicateSources(sources: ResearchSource[]): ResearchSource[] {
    const seen = new Set<string>();
    return sources.filter(source => {
      const key = source.url || source.path || source.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  // ===========================================================================
  // Utility Methods
  // ===========================================================================

  private generateSessionId(): string {
    this.sessionCounter++;
    return `research_${Date.now()}_${this.sessionCounter}`;
  }

  private async runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(errorMessage)), timeoutMs);
      }),
    ]);
  }

  private emitEvent<K extends keyof DeepResearchOrchestratorEvents>(
    event: K,
    data: DeepResearchOrchestratorEvents[K]
  ): void {
    if (this.config.emitProgressEvents) {
      this.emit(event, data);
    }
  }

  private emitProgress(sessionId: string, phase: ResearchPhaseType, progress: number, message: string): void {
    if (this.config.emitProgressEvents) {
      this.emit('research:phase:progress', { sessionId, phase, progress, message, timestamp: new Date() });
    }
  }

  // ===========================================================================
  // Public API
  // ===========================================================================

  getActiveSessions(): string[] {
    return Array.from(this.activeSessions.keys());
  }

  getSession(sessionId: string): ResearchSession | undefined {
    return this.activeSessions.get(sessionId);
  }

  async cancelSession(sessionId: string): Promise<boolean> {
    const session = this.activeSessions.get(sessionId);
    if (!session) return false;

    // Cancel all running agents
    for (const phase of session.phases) {
      for (const agent of phase.agents) {
        await this.agentManager.kill(agent.agentId, true, 'Research session cancelled');
      }
    }

    this.activeSessions.delete(sessionId);
    return true;
  }

  updateConfig(config: Partial<DeepResearchConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): DeepResearchConfig {
    return { ...this.config };
  }
}

// =============================================================================
// Research Session Interface
// =============================================================================

interface ResearchSession {
  id: string;
  query: ResearchQuery;
  phases: ResearchPhase[];
  findings: ResearchFinding[];
  sources: ResearchSource[];
  startTime: number;
  totalDurationMs?: number;
}

// =============================================================================
// Factory Function
// =============================================================================

export function createDeepResearchOrchestrator(
  agentManager: SpawnerAgentManager,
  webSearch: WebSearchTool,
  webFetch: WebFetchTool,
  config?: Partial<DeepResearchConfig>,
  queenCoordinator?: QueenCoordinator
): DeepResearchOrchestrator {
  return new DeepResearchOrchestrator(agentManager, webSearch, webFetch, config, queenCoordinator);
}
