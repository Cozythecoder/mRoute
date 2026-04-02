/**
 * NLP Types - Additional type definitions for the intent parsing system
 */

import type { Intent, IntentPattern } from "./intent-parser.js";

/**
 * Intent classification result with metadata
 */
export interface IntentClassification {
  /** The primary detected intent */
  primary: Intent;
  /** Alternative intent interpretations */
  alternatives: Intent[];
  /** Processing metadata */
  metadata: ClassificationMetadata;
}

/**
 * Metadata about the classification process
 */
export interface ClassificationMetadata {
  /** Timestamp when classification occurred */
  timestamp: Date;
  /** Duration of classification in milliseconds */
  duration: number;
  /** Number of patterns evaluated */
  patternsEvaluated: number;
  /** Whether LLM fallback was used */
  usedLlmFallback: boolean;
  /** Pattern that matched (if any) */
  matchedPattern?: string;
  /** Confidence threshold applied */
  confidenceThreshold: number;
}

/**
 * Configuration options for intent parsing
 */
export interface IntentParserConfig {
  /** Provider to use for LLM fallback ('claude' | 'openai' | null) */
  fallbackProvider?: "claude" | "openai" | null;
  /** Custom patterns to register */
  customPatterns?: IntentPattern[];
  /** Minimum confidence threshold for accepting an intent (0-1) */
  confidenceThreshold?: number;
  /** Whether to enable alternative suggestions */
  enableAlternatives?: boolean;
  /** Maximum number of alternatives to return */
  maxAlternatives?: number;
  /** Whether to use case-sensitive matching */
  caseSensitive?: boolean;
  /** Whether to include raw match data in entities */
  includeRawMatches?: boolean;
}

/**
 * Entity extraction result
 */
export interface ExtractedEntity {
  /** Entity name/key */
  name: string;
  /** Entity value */
  value: unknown;
  /** Confidence score for this extraction (0-1) */
  confidence: number;
  /** Raw matched text */
  raw: string;
  /** Position in input string */
  position: {
    start: number;
    end: number;
  };
}

/**
 * Pattern match result
 */
export interface PatternMatch {
  /** The pattern that matched */
  pattern: IntentPattern;
  /** RegExp match result */
  match: RegExpMatchArray;
  /** Calculated confidence score */
  confidence: number;
  /** Extracted entities */
  entities: Record<string, unknown>;
}

/**
 * Intent validator function type
 */
export type IntentValidator = (intent: Intent) => ValidationResult;

/**
 * Validation result for intent verification
 */
export interface ValidationResult {
  /** Whether the intent is valid */
  valid: boolean;
  /** Validation errors if invalid */
  errors: ValidationError[];
  /** Warnings for edge cases */
  warnings: ValidationWarning[];
}

/**
 * Validation error detail
 */
export interface ValidationError {
  /** Error code */
  code: string;
  /** Human-readable message */
  message: string;
  /** Field path that failed validation */
  path: string;
}

/**
 * Validation warning detail
 */
export interface ValidationWarning {
  /** Warning code */
  code: string;
  /** Human-readable message */
  message: string;
  /** Field path with warning */
  path: string;
}

/**
 * Batch intent parsing result
 */
export interface BatchParseResult {
  /** Results for each input */
  results: Intent[];
  /** Errors encountered during parsing */
  errors: ParseError[];
  /** Aggregate statistics */
  statistics: BatchStatistics;
}

/**
 * Parse error for batch operations
 */
export interface ParseError {
  /** Index of the input that failed */
  index: number;
  /** Input that caused the error */
  input: string;
  /** Error message */
  error: string;
}

/**
 * Statistics for batch parsing
 */
export interface BatchStatistics {
  /** Total inputs processed */
  total: number;
  /** Number of successful parses */
  successful: number;
  /** Number of failed parses */
  failed: number;
  /** Average confidence score */
  averageConfidence: number;
  /** Distribution of systems detected */
  systemDistribution: Record<string, number>;
  /** Processing time in milliseconds */
  processingTime: number;
}

/**
 * LLM fallback configuration
 */
export interface LLMFallbackConfig {
  /** Provider to use */
  provider: "claude" | "openai";
  /** Model to use */
  model?: string;
  /** API key (if not using env) */
  apiKey?: string;
  /** Maximum tokens for response */
  maxTokens?: number;
  /** Temperature for generation */
  temperature?: number;
  /** System prompt for intent classification */
  systemPrompt?: string;
}

/**
 * Intent training example for pattern improvement
 */
export interface IntentExample {
  /** Input text */
  input: string;
  /** Expected system */
  expectedSystem: Intent["system"];
  /** Expected action */
  expectedAction: string;
  /** Expected entities */
  expectedEntities?: Record<string, unknown>;
  /** Minimum expected confidence */
  minConfidence?: number;
}

/**
 * Pattern performance metrics
 */
export interface PatternMetrics {
  /** Pattern name */
  pattern: string;
  /** Total invocations */
  invocations: number;
  /** Successful matches */
  matches: number;
  /** Average confidence */
  averageConfidence: number;
  /** Average processing time (ms) */
  averageTime: number;
  /** Last used timestamp */
  lastUsed: Date;
}

/**
 * Fuzzy match options for intent parsing
 */
export interface FuzzyMatchOptions {
  /** Enable fuzzy matching */
  enabled: boolean;
  /** Similarity threshold (0-1) */
  threshold: number;
  /** Maximum edit distance */
  maxDistance: number;
}

/**
 * Context-aware parsing options
 */
export interface ParseContext {
  /** Previous intent in conversation */
  previousIntent?: Intent;
  /** Conversation history */
  conversationHistory?: string[];
  /** User preferences/history */
  userContext?: Record<string, unknown>;
  /** Current working directory or project context */
  projectContext?: {
    cwd: string;
    language?: string;
    framework?: string;
  };
}

/**
 * Intent parser events for monitoring
 */
export interface IntentParserEvents {
  /** Emitted when a pattern matches */
  onMatch?: (match: PatternMatch) => void;
  /** Emitted when no pattern matches (fallback used) */
  onFallback?: (input: string) => void;
  /** Emitted when LLM fallback is invoked */
  onLlmFallback?: (input: string, provider: string) => void;
  /** Emitted when parsing completes */
  onComplete?: (result: Intent) => void;
}
