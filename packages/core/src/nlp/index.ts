/**
 * NLP Module - Natural Language Processing for mRoute
 * Enterprise-grade intent parsing with pattern matching and entity extraction
 */

// Main exports
export {
  IntentParser,
  createIntentParser,
  parseIntent,
  parseIntentWithAlternatives,
} from "./intent-parser.js";

// Type exports
export type {
  Intent,
  IntentSystem,
  IntentPattern,
  IntentParserOptions,
} from "./intent-parser.js";

// Additional types
export type {
  IntentClassification,
  ClassificationMetadata,
  IntentParserConfig,
  ExtractedEntity,
  PatternMatch,
  IntentValidator,
  ValidationResult,
  ValidationError,
  ValidationWarning,
  BatchParseResult,
  ParseError,
  BatchStatistics,
  LLMFallbackConfig,
  IntentExample,
  PatternMetrics,
  FuzzyMatchOptions,
  ParseContext,
  IntentParserEvents,
} from "./types.js";
