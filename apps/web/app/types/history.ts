/**
 * History Types for Web Interface
 */

export interface HistoryEntry {
  id: string;
  timestamp: number;
  command: string;
  workingDir: string;
  projectRoot?: string;
  exitCode: number;
  duration?: number;
  references?: ContentReference[];
  metadata?: Record<string, unknown>;
}

export interface ContentReference {
  hash: string;
  type: 'file' | 'snippet' | 'clipboard';
  originalLength: number;
  preview: string;
}

export interface Suggestion {
  text: string;
  score: number;
  type: 'recent' | 'frequent' | 'project' | 'match';
}

export interface HistorySearchResult {
  entries: HistoryEntry[];
  total: number;
  hasMore: boolean;
}

export interface HistoryFilters {
  type: 'all' | 'project' | 'global';
  dateRange: 'all' | 'today' | 'week' | 'month';
  exitCode: 'all' | 'success' | 'failed';
  unique: boolean;
}
