/**
 * History Management - Index
 * Re-exports all history-related functionality
 */

export {
  HistoryManager,
  ContentStore,
  NucleoMatcher,
  getHistoryManager,
  createHistoryManager,
} from './manager.js';

export type {
  HistoryEntry,
  ContentReference,
  HistorySearchOptions,
  HistorySearchResult,
  Suggestion,
} from './manager.js';
