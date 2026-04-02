/**
 * Deep Research System - Types
 * Multi-step research using swarm coordination
 */

// ============================================
// Research Query Types
// ============================================

export type ResearchDepth = 1 | 2 | 3 | 4 | 5;
export type ResearchSourceType = 'web' | 'local' | 'codebase';
export type ResearchOutputFormat = 'summary' | 'detailed' | 'report';
export type ResearchPhaseStatus = 'pending' | 'running' | 'complete' | 'error';
export type ResearchPhaseType =
  | 'decomposition'
  | 'gathering'
  | 'analysis'
  | 'synthesis'
  | 'validation';

export interface ResearchQuery {
  /** The main research question or topic */
  query: string;
  /** Research depth 1-5 (1=quick scan, 5=deep dive) */
  depth: ResearchDepth;
  /** Sources to research */
  sources: ResearchSourceType[];
  /** Output format */
  outputFormat: ResearchOutputFormat;
  /** Optional context or constraints */
  context?: string;
  /** Maximum time in milliseconds (default: 10 minutes) */
  maxTimeMs?: number;
  /** Preferred provider for analysis */
  provider?: string;
  /** Preferred model for analysis */
  model?: string;
}

// ============================================
// Research Phase Types
// ============================================

export interface ResearchPhase {
  /** Phase identifier */
  id: string;
  /** Phase type */
  type: ResearchPhaseType;
  /** Human-readable name */
  name: string;
  /** Current status */
  status: ResearchPhaseStatus;
  /** Sub-queries for this phase */
  subQueries: string[];
  /** Findings discovered in this phase */
  findings: ResearchFinding[];
  /** Sources used in this phase */
  sources: ResearchSource[];
  /** Agent assignments for this phase */
  agents: ResearchAgentAssignment[];
  /** Phase start time */
  startedAt?: Date;
  /** Phase completion time */
  completedAt?: Date;
  /** Error information if phase failed */
  error?: string;
  /** Phase metrics */
  metrics: PhaseMetrics;
}

export interface PhaseMetrics {
  /** Number of agents used */
  agentCount: number;
  /** Total queries executed */
  queriesExecuted: number;
  /** Sources found */
  sourcesFound: number;
  /** Findings extracted */
  findingsCount: number;
  /** Time spent in phase */
  durationMs: number;
}

export interface ResearchAgentAssignment {
  /** Agent ID */
  agentId: string;
  /** Agent type */
  agentType: string;
  /** Assigned sub-query */
  subQuery: string;
  /** Assignment status */
  status: 'pending' | 'running' | 'complete' | 'error';
  /** Findings from this agent */
  findings: ResearchFinding[];
}

// ============================================
// Research Finding Types
// ============================================

export interface ResearchFinding {
  /** Unique finding ID */
  id: string;
  /** Finding content */
  content: string;
  /** Confidence score 0-1 */
  confidence: number;
  /** Source of the finding */
  source: ResearchSource;
  /** Agent that extracted this finding */
  extractedBy: string;
  /** When extracted */
  extractedAt: Date;
  /** Category/topic of finding */
  category: string;
  /** Related finding IDs */
  relatedFindings: string[];
  /** Raw data from source */
  rawData?: string;
}

export interface ResearchSource {
  /** Source identifier */
  id: string;
  /** URL if web source */
  url?: string;
  /** Document path if local */
  path?: string;
  /** Source title */
  title?: string;
  /** Source type */
  type: 'web' | 'document' | 'code';
  /** Relevance score 0-1 */
  relevance: number;
  /** When accessed */
  accessedAt: Date;
  /** Content snippet */
  snippet?: string;
  /** Domain/authority score */
  authority?: number;
}

// ============================================
// Research Report Types
// ============================================

export interface ResearchReport {
  /** Original query */
  query: string;
  /** Executive summary */
  executiveSummary: string;
  /** Research phases completed */
  phases: ResearchPhase[];
  /** All findings aggregated */
  findings: ResearchFinding[];
  /** Key recommendations */
  recommendations: string[];
  /** All sources cited */
  citations: ResearchSource[];
  /** When report was generated */
  generatedAt: Date;
  /** Total research time */
  totalDurationMs: number;
  /** Report metadata */
  metadata: ReportMetadata;
  /** Detailed sections (for detailed/report format) */
  sections?: ResearchSection[];
}

export interface ReportMetadata {
  /** Research depth level */
  depth: ResearchDepth;
  /** Sources used */
  sources: ResearchSourceType[];
  /** Output format */
  outputFormat: ResearchOutputFormat;
  /** Total queries executed */
  totalQueries: number;
  /** Total sources found */
  totalSources: number;
  /** Total findings extracted */
  totalFindings: number;
  /** Average confidence score */
  avgConfidence: number;
}

export interface ResearchSection {
  /** Section title */
  title: string;
  /** Section content */
  content: string;
  /** Related findings */
  findings: string[];
  /** Sources for this section */
  sources: string[];
}

// ============================================
// Orchestrator Configuration
// ============================================

export interface DeepResearchConfig {
  /** Maximum concurrent agents */
  maxConcurrentAgents: number;
  /** Maximum time per phase in ms */
  maxPhaseTimeMs: number;
  /** Confidence threshold for findings */
  confidenceThreshold: number;
  /** Relevance threshold for sources */
  relevanceThreshold: number;
  /** Maximum sources per query */
  maxSourcesPerQuery: number;
  /** Enable duplicate detection */
  enableDeduplication: boolean;
  /** Enable fact checking */
  enableFactChecking: boolean;
  /** Default provider for synthesis */
  defaultProvider: string;
  /** Default model for synthesis */
  defaultModel: string;
  /** Enable progress events */
  emitProgressEvents: boolean;
  /** Maximum findings to include in report */
  maxFindingsInReport: number;
}

export const DEFAULT_RESEARCH_CONFIG: DeepResearchConfig = {
  maxConcurrentAgents: 5,
  maxPhaseTimeMs: 300000, // 5 minutes per phase
  confidenceThreshold: 0.6,
  relevanceThreshold: 0.5,
  maxSourcesPerQuery: 10,
  enableDeduplication: true,
  enableFactChecking: true,
  defaultProvider: 'anthropic',
  defaultModel: 'claude-3-5-sonnet-20241022',
  emitProgressEvents: true,
  maxFindingsInReport: 50,
};

// ============================================
// Progress Event Types
// ============================================

export interface ResearchProgressEvent {
  /** Event type */
  type: ResearchEventType;
  /** Research session ID */
  sessionId: string;
  /** Current phase */
  phase?: ResearchPhaseType;
  /** Progress percentage 0-100 */
  progress: number;
  /** Event message */
  message: string;
  /** Event timestamp */
  timestamp: Date;
  /** Additional data */
  data?: Record<string, unknown>;
}

export type ResearchEventType =
  | 'research:started'
  | 'research:phase:started'
  | 'research:phase:progress'
  | 'research:phase:complete'
  | 'research:phase:error'
  | 'research:agent:spawned'
  | 'research:agent:complete'
  | 'research:source:found'
  | 'research:finding:extracted'
  | 'research:analysis:complete'
  | 'research:report:generating'
  | 'research:complete'
  | 'research:error';

// ============================================
// Query Decomposition Types
// ============================================

export interface DecomposedQuery {
  /** Original query */
  originalQuery: string;
  /** Sub-queries for parallel research */
  subQueries: SubQuery[];
  /** Research strategy */
  strategy: ResearchStrategy;
  /** Estimated complexity 0-1 */
  complexity: number;
}

export interface SubQuery {
  /** Sub-query ID */
  id: string;
  /** Sub-query text */
  query: string;
  /** Query focus/scope */
  focus: string;
  /** Priority 1-5 */
  priority: number;
  /** Dependencies on other sub-queries */
  dependencies: string[];
  /** Recommended sources */
  recommendedSources: ResearchSourceType[];
  /** Expected output type */
  expectedOutput: 'facts' | 'opinions' | 'data' | 'code' | 'mixed';
}

export type ResearchStrategy =
  | 'parallel' // All sub-queries in parallel
  | 'sequential' // Sub-queries in sequence
  | 'staged' // Group by dependencies
  | 'focused'; // Deep dive on one aspect

// ============================================
// Agent Task Types
// ============================================

export interface SearchAgentTask {
  /** Task ID */
  id: string;
  /** Sub-query to research */
  subQuery: string;
  /** Source types to use */
  sources: ResearchSourceType[];
  /** Maximum sources to find */
  maxSources: number;
  /** Depth of research */
  depth: ResearchDepth;
  /** Timeout in ms */
  timeoutMs: number;
}

export interface AnalysisAgentTask {
  /** Task ID */
  id: string;
  /** Findings to analyze */
  findings: ResearchFinding[];
  /** Analysis type */
  analysisType: 'consistency' | 'confidence' | 'clustering' | 'summary';
  /** Provider for analysis */
  provider?: string;
  /** Model for analysis */
  model?: string;
}

export interface SynthesisAgentTask {
  /** Task ID */
  id: string;
  /** Original query */
  query: string;
  /** All research phases */
  phases: ResearchPhase[];
  /** Output format */
  outputFormat: ResearchOutputFormat;
  /** Provider for synthesis */
  provider?: string;
  /** Model for synthesis */
  model?: string;
}

// ============================================
// Result Types
// ============================================

export interface ResearchPhaseResult {
  /** Phase information */
  phase: ResearchPhase;
  /** Success status */
  success: boolean;
  /** Error if failed */
  error?: string;
}

export interface AgentSearchResult {
  /** Agent ID */
  agentId: string;
  /** Sub-query researched */
  subQuery: string;
  /** Findings from agent */
  findings: ResearchFinding[];
  /** Sources discovered */
  sources: ResearchSource[];
  /** Time taken */
  durationMs: number;
  /** Success status */
  success: boolean;
  /** Error if failed */
  error?: string;
}

// ============================================
// Fact Checking Types
// ============================================

export interface FactCheckResult {
  /** Finding checked */
  findingId: string;
  /** Verification status */
  status: 'verified' | 'unverified' | 'contradicted' | 'uncertain';
  /** Confidence in verification */
  confidence: number;
  /** Supporting evidence */
  supportingEvidence: string[];
  /** Contradicting evidence */
  contradictingEvidence: string[];
  /** Notes on verification */
  notes?: string;
}

// ============================================
// Deduplication Types
// ============================================

export interface DuplicateGroup {
  /** Group ID */
  id: string;
  /** Canonical finding (highest confidence) */
  canonicalFinding: ResearchFinding;
  /** Duplicate finding IDs */
  duplicates: string[];
  /** Similarity scores */
  similarityScores: Map<string, number>;
}

export interface FindingSimilarity {
  /** First finding */
  finding1: string;
  /** Second finding */
  finding2: string;
  /** Similarity score 0-1 */
  score: number;
  /** Match type */
  matchType: 'exact' | 'semantic' | 'partial' | 'none';
}
