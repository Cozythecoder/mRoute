/**
 * Deep Research System - Multi-step research using swarm coordination
 *
 * The research system provides multi-phase research orchestration:
 * 1. Query Decomposition - Break down complex queries into sub-queries
 * 2. Information Gathering - Spawn parallel agents to research each sub-query
 * 3. Analysis - Deduplicate findings and fact-check results
 * 4. Synthesis - Generate executive summary and recommendations
 *
 * @example
 * ```typescript
 * import { DeepResearchOrchestrator, createDeepResearchOrchestrator } from '@mroute/core/research';
 *
 * const orchestrator = createDeepResearchOrchestrator(agentManager, webSearch, webFetch);
 *
 * orchestrator.on('research:phase:progress', (event) => {
 *   console.log(`Phase ${event.phase}: ${event.progress}%`);
 * });
 *
 * const report = await orchestrator.executeResearch({
 *   query: "Latest advances in quantum computing",
 *   depth: 4,
 *   sources: ['web', 'local'],
 *   outputFormat: 'report'
 * });
 *
 * console.log(report.executiveSummary);
 * console.log(report.recommendations);
 * ```
 */

// =============================================================================
// Types
// =============================================================================

export type {
  ResearchQuery,
  ResearchDepth,
  ResearchSourceType,
  ResearchOutputFormat,
  ResearchPhaseStatus,
  ResearchPhaseType,
  ResearchPhase,
  PhaseMetrics,
  ResearchAgentAssignment,
  ResearchFinding,
  ResearchSource,
  ResearchReport,
  ReportMetadata,
  ResearchSection,
  DeepResearchConfig,
  ResearchProgressEvent,
  ResearchEventType,
  DecomposedQuery,
  SubQuery,
  ResearchStrategy,
  SearchAgentTask,
  AnalysisAgentTask,
  SynthesisAgentTask,
  ResearchPhaseResult,
  AgentSearchResult,
  FactCheckResult,
  DuplicateGroup,
  FindingSimilarity,
} from './types.js';

export { DEFAULT_RESEARCH_CONFIG } from './types.js';

// =============================================================================
// Orchestrator
// =============================================================================

export {
  DeepResearchOrchestrator,
  createDeepResearchOrchestrator,
  type DeepResearchOrchestratorEvents,
} from './orchestrator.js';

// =============================================================================
// Module Metadata
// =============================================================================

/** Research module version */
export const RESEARCH_VERSION = '1.0.0';

/** Default research timeouts (in ms) by depth level */
export const RESEARCH_TIMEOUTS: Record<ResearchDepth, number> = {
  1: 60000,   // 1 minute - quick scan
  2: 120000,  // 2 minutes
  3: 300000,  // 5 minutes
  4: 600000,  // 10 minutes
  5: 1200000, // 20 minutes - deep dive
};

/** Research phase descriptions */
export const RESEARCH_PHASES: Record<ResearchPhaseType, { name: string; description: string }> = {
  decomposition: {
    name: 'Query Decomposition',
    description: 'Break down complex queries into manageable sub-queries for parallel research',
  },
  gathering: {
    name: 'Information Gathering',
    description: 'Spawn parallel agents to search for information across configured sources',
  },
  analysis: {
    name: 'Analysis & Verification',
    description: 'Deduplicate findings, check consistency, and verify facts',
  },
  synthesis: {
    name: 'Report Synthesis',
    description: 'Generate executive summary, recommendations, and formatted report',
  },
  validation: {
    name: 'Validation',
    description: 'Final quality check and citation verification',
  },
};

/** Research source type descriptions */
export const RESEARCH_SOURCE_TYPES: Record<ResearchSourceType, { name: string; description: string }> = {
  web: {
    name: 'Web Search',
    description: 'Search the web using DuckDuckGo for public information',
  },
  local: {
    name: 'Local Documents',
    description: 'Search local files and documents',
  },
  codebase: {
    name: 'Codebase',
    description: 'Search the current codebase for relevant code and documentation',
  },
};

/** Research output format descriptions */
export const RESEARCH_FORMATS: Record<ResearchOutputFormat, { name: string; description: string }> = {
  summary: {
    name: 'Summary',
    description: 'Brief overview with key findings and top recommendations',
  },
  detailed: {
    name: 'Detailed',
    description: 'Comprehensive findings with categorized sections',
  },
  report: {
    name: 'Full Report',
    description: 'Complete research report with executive summary, detailed sections, and full citations',
  },
};

// Re-import types for use in constants
import type { ResearchDepth, ResearchPhaseType, ResearchSourceType, ResearchOutputFormat } from './types.js';
