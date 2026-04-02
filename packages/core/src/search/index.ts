/**
 * mRoute Search Module
 * Unified search capabilities for files, content, transcripts, and tools
 */

// Fuzzy search
export {
  fuzzyScore,
  findMatches,
  fuzzySearch,
  highlightMatches,
  highlightMatchesHtml,
  rankResults,
  type FuzzyMatch,
  type FuzzySearchResult,
  type FuzzySearchOptions,
} from './fuzzy.js';

// Content search
export {
  createSearchPattern,
  searchInFile,
  searchContent,
  scoreContentMatch,
  rankContentResults,
  type ContentMatch,
  type ContentSearchOptions,
  type ContentSearchResult,
} from './content.js';

// File indexer
export {
  FileIndexer,
  createFileIndexer,
  type FileEntry,
  type IndexStats,
  type FileIndexOptions,
} from './indexer.js';

// Transcript search
export {
  searchTranscripts,
  filterTranscripts,
  getRecentTranscripts,
  groupTranscriptsByDate,
  generateSessionTitle,
  type TranscriptMessage,
  type TranscriptSession,
  type TranscriptSearchOptions,
  type TranscriptMatch,
  type TranscriptSearchResult,
} from './transcript.js';

// Tool search
export {
  searchTools,
  groupToolsByCategory,
  getToolSuggestions,
  formatTool,
  findToolByName,
  type ToolDefinition,
  type ToolSearchOptions,
  type ToolMatch,
} from './tools.js';
