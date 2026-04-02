/**
 * Composable for managing command history in the web interface
 */

import type { HistoryEntry, Suggestion } from '~/types/history';

export interface UseHistoryOptions {
  projectRoot?: string;
  limit?: number;
}

interface HistoryEntriesResponse {
  entries: HistoryEntry[];
  total?: number;
}

interface HistorySearchResponse {
  entries: HistoryEntry[];
  total?: number;
  hasMore?: boolean;
}

interface HistorySuggestionsResponse {
  partial?: string;
  suggestions: Suggestion[];
}

export function useHistory(options: UseHistoryOptions = {}) {
  const entries = ref<HistoryEntry[]>([]);
  const suggestions = ref<Suggestion[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  // Fetch history entries
  async function fetchHistory(opts?: { unique?: boolean; limit?: number }) {
    loading.value = true;
    error.value = null;

    try {
      const query = new URLSearchParams();
      if (options.projectRoot) {
        query.set('projectRoot', options.projectRoot);
      }
      query.set('limit', String(opts?.limit ?? options.limit ?? 50));
      query.set('unique', String(opts?.unique ?? false));
      const response = await fetch(`/api/history?${query.toString()}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch history: ${response.status}`);
      }
      const data = await response.json() as HistoryEntriesResponse;
      entries.value = data.entries;
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to fetch history';
    } finally {
      loading.value = false;
    }
  }

  // Search history
  async function searchHistory(
    query: string,
    opts?: {
      unique?: boolean;
      limit?: number;
      before?: number;
      after?: number;
      exitCode?: number;
    }
  ) {
    loading.value = true;
    error.value = null;

    try {
      const response = await fetch('/api/history/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          projectRoot: options.projectRoot,
          limit: opts?.limit ?? 50,
          unique: opts?.unique ?? true,
          before: opts?.before,
          after: opts?.after,
          exitCode: opts?.exitCode,
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to search history: ${response.status}`);
      }
      return await response.json() as HistorySearchResponse;
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to search history';
      return null;
    } finally {
      loading.value = false;
    }
  }

  // Get suggestions
  async function getSuggestions(partial: string, opts?: { limit?: number }) {
    if (!partial || partial.length < 2) {
      suggestions.value = [];
      return;
    }

    try {
      const query = new URLSearchParams({
        q: partial,
        limit: String(opts?.limit ?? 10),
      });
      if (options.projectRoot) {
        query.set('projectRoot', options.projectRoot);
      }
      const response = await fetch(`/api/history/suggestions?${query.toString()}`);
      if (!response.ok) {
        throw new Error(`Failed to get suggestions: ${response.status}`);
      }
      const data = await response.json() as HistorySuggestionsResponse;
      suggestions.value = data.suggestions;
    } catch (e) {
      suggestions.value = [];
    }
  }

  // Debounced suggestions
  let suggestionTimeout: ReturnType<typeof setTimeout> | null = null;

  function getSuggestionsDebounced(partial: string, delay = 150) {
    if (suggestionTimeout) {
      clearTimeout(suggestionTimeout);
    }

    suggestionTimeout = setTimeout(() => {
      getSuggestions(partial);
    }, delay);
  }

  // Format helpers
  function formatTimestamp(timestamp: number): string {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();

    if (diff < 60 * 60 * 1000) {
      const minutes = Math.floor(diff / (60 * 1000));
      return minutes < 1 ? 'Just now' : `${minutes}m ago`;
    }

    if (diff < 24 * 60 * 60 * 1000) {
      const hours = Math.floor(diff / (60 * 60 * 1000));
      return `${hours}h ago`;
    }

    if (diff < 7 * 24 * 60 * 60 * 1000) {
      const days = Math.floor(diff / (24 * 60 * 60 * 1000));
      return `${days}d ago`;
    }

    return date.toLocaleDateString();
  }

  function formatPath(path: string): string {
    // In browser, we don't have process.env.HOME
    // This is a simplified version
    return path.split('/').pop() || path;
  }

  // Deduplicate entries (for Ctrl+R picker)
  function deduplicate(entries: HistoryEntry[]): HistoryEntry[] {
    const seen = new Set<string>();
    return entries.filter(e => {
      const normalized = e.command.replace(/\s+/g, ' ').trim();
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
  }

  // Filter entries
  function filterEntries(
    entries: HistoryEntry[],
    filters: {
      type?: 'all' | 'project' | 'global';
      exitStatus?: 'all' | 'success' | 'failed';
    }
  ): HistoryEntry[] {
    return entries.filter(e => {
      if (filters.type === 'project' && !e.projectRoot) return false;
      if (filters.type === 'global' && e.projectRoot) return false;
      if (filters.exitStatus === 'success' && e.exitCode !== 0) return false;
      if (filters.exitStatus === 'failed' && e.exitCode === 0) return false;
      return true;
    });
  }

  return {
    // State
    entries,
    suggestions,
    loading,
    error,

    // Actions
    fetchHistory,
    searchHistory,
    getSuggestions,
    getSuggestionsDebounced,

    // Helpers
    formatTimestamp,
    formatPath,
    deduplicate,
    filterEntries,
  };
}
