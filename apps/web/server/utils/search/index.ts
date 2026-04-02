/**
 * Real-time Search Indexing System
 * Indexes files, activity logs, workflows, and chat messages
 * Provides full-text search with faceted results
 */

import type { FSWatcher } from 'node:fs';
import { readFileSync, existsSync, watch } from 'node:fs';
import { join, extname, basename, relative, dirname } from 'node:path';
import { glob } from 'glob';
import type { ActivityStore, Activity } from '../activity';
import type { DashboardStorage, WorkflowDefinition, WorkflowRun, ActivityEntry } from '../storage';

// =============================================================================
// Types
// =============================================================================

export type SearchableType = 'file' | 'activity' | 'workflow' | 'workflow_run' | 'chat' | 'provider';

export interface SearchableDocument {
  id: string;
  type: SearchableType;
  title: string;
  content: string;
  path?: string;
  timestamp: number;
  metadata: DocumentMetadata;
  score?: number;
  highlights?: string[];
}

export interface DocumentMetadata {
  // File metadata
  extension?: string;
  size?: number;
  language?: string;
  gitTracked?: boolean;
  mtime?: number;

  // Activity metadata
  activityType?: string;
  status?: 'success' | 'error' | 'pending' | 'running' | 'cancelled' | 'completed' | 'failed';
  user?: string;
  hostname?: string;
  projectRoot?: string;
  sessionId?: string;
  agentId?: string;
  providerName?: string;

  // Workflow metadata
  workflowId?: string;
  workflowName?: string;
  stepCount?: number;
  enabled?: boolean;
  triggeredBy?: string;

  // Chat metadata
  role?: 'user' | 'assistant' | 'system' | 'tool';
  model?: string;
  tokenCount?: number;
  messageId?: string;

  // Provider metadata
  providerId?: string;
  providerType?: string;
  healthy?: boolean;
  latency?: number;
}

export interface SearchQuery {
  q: string;
  types?: SearchableType[];
  status?: string;
  provider?: string;
  dateFrom?: number;
  dateTo?: number;
  projectRoot?: string;
  limit?: number;
  offset?: number;
  sortBy?: 'relevance' | 'date' | 'title';
  facets?: boolean;
}

export interface SearchFacets {
  types: Record<string, number>;
  statuses: Record<string, number>;
  extensions: Record<string, number>;
  languages: Record<string, number>;
  providers: Record<string, number>;
  dates: Record<string, number>; // YYYY-MM-DD
}

export interface SearchResults {
  documents: SearchableDocument[];
  total: number;
  facets?: SearchFacets;
  timing: {
    indexSize: number;
    searchTime: number;
  };
}

export interface IndexStats {
  totalDocuments: number;
  byType: Record<SearchableType, number>;
  indexSize: number;
  lastUpdated: number;
  isIndexing: boolean;
}

export interface SearchIndexOptions {
  projectRoot: string;
  includeContent?: boolean;
  maxFileSize?: number; // bytes
  excludePatterns?: string[];
  binaryExtensions?: string[];
  indexInterval?: number; // ms
  enableWatchers?: boolean;
}

// =============================================================================
// Inverted Index Implementation
// =============================================================================

class InvertedIndex {
  private index = new Map<string, Set<string>>(); // term -> document IDs
  private documents = new Map<string, SearchableDocument>(); // ID -> document
  private termFrequencies = new Map<string, Map<string, number>>(); // docId -> term frequencies

  addDocument(doc: SearchableDocument): void {
    // Remove existing document if present
    this.removeDocument(doc.id);

    // Store document
    this.documents.set(doc.id, doc);

    // Tokenize and index
    const text = `${doc.title} ${doc.content}`.toLowerCase();
    const tokens = this.tokenize(text);
    const termFreq = new Map<string, number>();

    for (const token of tokens) {
      if (!this.index.has(token)) {
        this.index.set(token, new Set());
      }
      this.index.get(token)!.add(doc.id);

      termFreq.set(token, (termFreq.get(token) || 0) + 1);
    }

    this.termFrequencies.set(doc.id, termFreq);
  }

  removeDocument(docId: string): void {
    const doc = this.documents.get(docId);
    if (!doc) return;

    // Remove from all term postings
    const text = `${doc.title} ${doc.content}`.toLowerCase();
    const tokens = this.tokenize(text);

    for (const token of Array.from(new Set(tokens))) {
      const postings = this.index.get(token);
      if (postings) {
        postings.delete(docId);
        if (postings.size === 0) {
          this.index.delete(token);
        }
      }
    }

    this.documents.delete(docId);
    this.termFrequencies.delete(docId);
  }

  search(query: string, options: {
    limit?: number;
    offset?: number;
    filter?: (doc: SearchableDocument) => boolean;
  } = {}): SearchableDocument[] {
    const { limit = 20, offset = 0, filter } = options;
    const queryTerms = this.tokenize(query.toLowerCase());

    if (queryTerms.length === 0) {
      return [];
    }

    // Find matching documents
    const candidateIds = new Set<string>();
    for (const term of queryTerms) {
      const postings = this.index.get(term);
      if (postings) {
        for (const docId of Array.from(postings)) {
          candidateIds.add(docId);
        }
      }
    }

    // Score and filter documents
    const scored: SearchableDocument[] = [];
    for (const docId of Array.from(candidateIds)) {
      const doc = this.documents.get(docId);
      if (!doc) continue;
      if (filter && !filter(doc)) continue;

      const score = this.calculateScore(doc, queryTerms, query);
      if (score > 0) {
        scored.push({ ...doc, score });
      }
    }

    // Sort by score descending
    scored.sort((a, b) => (b.score || 0) - (a.score || 0));

    return scored.slice(offset, offset + limit);
  }

  getDocument(id: string): SearchableDocument | undefined {
    return this.documents.get(id);
  }

  getAllDocuments(): SearchableDocument[] {
    return Array.from(this.documents.values());
  }

  getSize(): number {
    let size = 0;
    for (const doc of Array.from(this.documents.values())) {
      size += doc.content.length + doc.title.length;
    }
    return size;
  }

  private tokenize(text: string): string[] {
    // Extract words, identifiers, and paths
    return text
      .replace(/[^\w\/\.\-_]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length >= 2)
      .map(t => t.toLowerCase());
  }

  private calculateScore(doc: SearchableDocument, queryTerms: string[], rawQuery: string): number {
    let score = 0;
    const text = `${doc.title} ${doc.content}`.toLowerCase();
    const termFreq = this.termFrequencies.get(doc.id);

    // TF-IDF scoring
    const totalDocs = this.documents.size;
    for (const term of queryTerms) {
      const docFreq = this.index.get(term)?.size || 0;
      if (docFreq > 0) {
        const tf = termFreq?.get(term) || 0;
        const idf = Math.log(totalDocs / docFreq);
        score += tf * idf;
      }
    }

    // Exact match bonuses
    const titleLower = doc.title.toLowerCase();
    const queryLower = rawQuery.toLowerCase();

    // Title exact match
    if (titleLower === queryLower) {
      score += 100;
    }
    // Title contains query
    else if (titleLower.includes(queryLower)) {
      score += 50;
    }
    // Title starts with query
    else if (titleLower.startsWith(queryLower)) {
      score += 30;
    }

    // Content exact match
    if (text.includes(queryLower)) {
      score += 20;
    }

    // Recency boost (within 24 hours)
    const hoursAgo = (Date.now() - doc.timestamp) / (1000 * 60 * 60);
    if (hoursAgo < 24) {
      score += 15;
    } else if (hoursAgo < 168) { // 1 week
      score += 5;
    }

    // File type boosts
    if (doc.type === 'file') {
      // Boost code files
      const codeExts = ['.ts', '.tsx', '.ts', '.jsx', '.vue', '.py', '.go', '.rs', '.java'];
      if (codeExts.includes(doc.metadata.extension || '')) {
        score += 5;
      }
    }

    // Status boosts
    if (doc.metadata.status === 'error') {
      score += 3; // Errors are often important
    }

    return score;
  }

  clear(): void {
    this.index.clear();
    this.documents.clear();
    this.termFrequencies.clear();
  }
}

// =============================================================================
// Search Index Manager
// =============================================================================

export class SearchIndexManager {
  private index = new InvertedIndex();
  private options: Required<SearchIndexOptions>;
  private watchers: FSWatcher[] = [];
  private isIndexing = false;
  private lastIndexedAt = 0;
  private activityStore?: ActivityStore;
  private dashboardStorage?: DashboardStorage;
  private projectRoot: string;

  // Language detection
  private languageMap: Record<string, string> = {
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.js': 'javascript',
    '.jsx': 'javascript',
    '.vue': 'vue',
    '.py': 'python',
    '.go': 'go',
    '.rs': 'rust',
    '.java': 'java',
    '.php': 'php',
    '.rb': 'ruby',
    '.swift': 'swift',
    '.kt': 'kotlin',
    '.cs': 'csharp',
    '.cpp': 'cpp',
    '.c': 'c',
    '.h': 'c',
    '.json': 'json',
    '.md': 'markdown',
    '.yml': 'yaml',
    '.yaml': 'yaml',
    '.sh': 'shell',
    '.bash': 'shell',
    '.css': 'css',
    '.scss': 'scss',
    '.html': 'html',
    '.xml': 'xml',
    '.sql': 'sql',
    '.graphql': 'graphql',
  };

  constructor(options: SearchIndexOptions) {
    this.projectRoot = options.projectRoot;
    this.options = {
      projectRoot: options.projectRoot,
      includeContent: options.includeContent ?? true,
      maxFileSize: options.maxFileSize ?? 1024 * 1024, // 1MB
      excludePatterns: options.excludePatterns ?? [
        'node_modules',
        '.git',
        'dist',
        'build',
        '.next',
        '.nuxt',
        'coverage',
        '*.log',
        '.DS_Store',
        '.idea',
        '.vscode',
        '.claude',
        '.turbo',
      ],
      binaryExtensions: options.binaryExtensions ?? [
        '.exe', '.dll', '.so', '.dylib', '.bin',
        '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.svg',
        '.mp3', '.mp4', '.avi', '.mov', '.webm',
        '.zip', '.tar', '.gz', '.rar', '.7z',
        '.pdf', '.doc', '.docx', '.xls', '.xlsx',
        '.db', '.sqlite', '.sqlite3',
      ],
      indexInterval: options.indexInterval ?? 5000,
      enableWatchers: options.enableWatchers ?? true,
    };
  }

  // ===========================================================================
  // Indexing Methods
  // ===========================================================================

  async initialize(activityStore?: ActivityStore, dashboardStorage?: DashboardStorage): Promise<void> {
    this.activityStore = activityStore;
    this.dashboardStorage = dashboardStorage;

    // Initial full index
    await this.rebuildIndex();

    // Setup watchers if enabled
    if (this.options.enableWatchers) {
      this.setupWatchers();
    }
  }

  async rebuildIndex(): Promise<void> {
    if (this.isIndexing) return;

    this.isIndexing = true;
    console.log('[SearchIndex] Starting full index rebuild...');

    try {
      this.index.clear();

      // Index all content types in parallel
      await Promise.all([
        this.indexFiles(),
        this.indexActivities(),
        this.indexWorkflows(),
        this.indexWorkflowRuns(),
        this.indexDashboardActivity(),
      ]);

      this.lastIndexedAt = Date.now();
      console.log(`[SearchIndex] Index rebuild complete. Documents: ${this.index.getAllDocuments().length}`);
    } catch (error) {
      console.error('[SearchIndex] Index rebuild failed:', error);
    } finally {
      this.isIndexing = false;
    }
  }

  private async indexFiles(): Promise<void> {
    const { projectRoot } = this.options;

    try {
      const files = await glob('**/*', {
        cwd: projectRoot,
        ignore: this.options.excludePatterns,
        dot: true,
        nodir: true,
        absolute: false,
      });

      for (const filePath of files) {
        await this.indexFile(filePath);
      }

      console.log(`[SearchIndex] Indexed ${files.length} files`);
    } catch (error) {
      console.error('[SearchIndex] File indexing error:', error);
    }
  }

  private async indexFile(filePath: string): Promise<void> {
    const ext = extname(filePath).toLowerCase();

    // Skip binary files
    if (this.options.binaryExtensions.includes(ext)) {
      return;
    }

    const fullPath = join(this.options.projectRoot, filePath);

    try {
      if (!existsSync(fullPath)) return;

      const stats = { mtime: new Date(0), size: 0 };
      try {
        const fs = await import('node:fs/promises');
        const stat = await fs.stat(fullPath);
        stats.mtime = stat.mtime;
        stats.size = stat.size;
      } catch {
        // Use defaults
      }

      // Skip large files
      if (stats.size > this.options.maxFileSize) {
        return;
      }

      let content = '';
      if (this.options.includeContent) {
        content = readFileSync(fullPath, 'utf-8');
      }

      const doc: SearchableDocument = {
        id: `file:${filePath}`,
        type: 'file',
        title: basename(filePath),
        content: content.slice(0, 10000), // Limit indexed content
        path: filePath,
        timestamp: stats.mtime.getTime(),
        metadata: {
          extension: ext,
          size: stats.size,
          language: this.languageMap[ext],
          mtime: stats.mtime.getTime(),
        },
      };

      this.index.addDocument(doc);
    } catch (error) {
      // Skip files that can't be read
    }
  }

  private async indexActivities(): Promise<void> {
    if (!this.activityStore) return;

    try {
      // Get recent activities (last 30 days)
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const activities = this.activityStore.query({ after: thirtyDaysAgo, limit: 1000 });

      for (const activity of activities) {
        this.indexActivity(activity);
      }

      console.log(`[SearchIndex] Indexed ${activities.length} activities`);
    } catch (error) {
      console.error('[SearchIndex] Activity indexing error:', error);
    }
  }

  private indexActivity(activity: Activity): void {
    const doc: SearchableDocument = {
      id: `activity:${activity.id}`,
      type: 'activity',
      title: activity.message,
      content: this.activityToContent(activity),
      timestamp: activity.timestamp,
      metadata: {
        activityType: activity.type,
        status: activity.status,
        user: activity.user,
        hostname: activity.hostname,
        projectRoot: activity.projectRoot,
        sessionId: activity.sessionId,
        agentId: activity.metadata?.agentId,
        providerName: activity.metadata?.providerName,
      },
    };

    this.index.addDocument(doc);
  }

  private activityToContent(activity: Activity): string {
    const parts = [activity.message, activity.type, activity.status];

    if (activity.metadata) {
      const m = activity.metadata;
      if (m.agentName) parts.push(m.agentName);
      if (m.agentType) parts.push(m.agentType);
      if (m.providerName) parts.push(m.providerName);
      if (m.toolName) parts.push(m.toolName);
      if (m.command) parts.push(m.command);
      if (m.filePath) parts.push(m.filePath);
      if (m.workflowName) parts.push(m.workflowName);
      if (m.error) parts.push(m.error);
      if (m.output) parts.push(m.output);
    }

    return parts.join(' ');
  }

  private async indexWorkflows(): Promise<void> {
    if (!this.dashboardStorage) return;

    try {
      const workflows = await this.dashboardStorage.listWorkflows();

      for (const workflow of workflows) {
        const doc: SearchableDocument = {
          id: `workflow:${workflow.id}`,
          type: 'workflow',
          title: workflow.name,
          content: `${workflow.description || ''} ${workflow.steps.map(s => s.name).join(' ')}`,
          timestamp: new Date(workflow.updatedAt).getTime(),
          metadata: {
            workflowId: workflow.id,
            workflowName: workflow.name,
            stepCount: workflow.steps.length,
            enabled: workflow.enabled,
          },
        };

        this.index.addDocument(doc);
      }

      console.log(`[SearchIndex] Indexed ${workflows.length} workflows`);
    } catch (error) {
      console.error('[SearchIndex] Workflow indexing error:', error);
    }
  }

  private async indexWorkflowRuns(): Promise<void> {
    if (!this.dashboardStorage) return;

    try {
      const runs = await this.dashboardStorage.getAllWorkflowRuns(100);

      for (const run of runs) {
        const doc: SearchableDocument = {
          id: `workflow_run:${run.id}`,
          type: 'workflow_run',
          title: `Workflow Run ${run.id.slice(0, 8)}`,
          content: `${run.status} ${run.error || ''} ${run.triggeredBy}`,
          timestamp: new Date(run.startedAt).getTime(),
          metadata: {
            workflowId: run.workflowId,
            status: run.status,
            triggeredBy: run.triggeredBy,
          },
        };

        this.index.addDocument(doc);
      }
    } catch (error) {
      console.error('[SearchIndex] Workflow run indexing error:', error);
    }
  }

  private async indexDashboardActivity(): Promise<void> {
    if (!this.dashboardStorage) return;

    try {
      const activities = await this.dashboardStorage.getRecentActivity(200);

      for (const activity of activities) {
        const doc: SearchableDocument = {
          id: `dashboard_activity:${activity.id}`,
          type: 'activity',
          title: activity.title,
          content: `${activity.description || ''} ${activity.type} ${activity.provider || ''} ${activity.model || ''}`,
          timestamp: new Date(activity.timestamp).getTime(),
          metadata: {
            activityType: activity.type,
            status: activity.status,
            providerName: activity.provider,
            model: activity.model,
          },
        };

        this.index.addDocument(doc);
      }
    } catch (error) {
      console.error('[SearchIndex] Dashboard activity indexing error:', error);
    }
  }

  // ===========================================================================
  // File Watching
  // ===========================================================================

  private setupWatchers(): void {
    if (this.watchers.length > 0) return;

    // Watch project root for changes
    try {
      const watcher = watch(
        this.options.projectRoot,
        { recursive: true, persistent: false },
        (eventType, filename) => {
          if (!filename) return;

          // Skip excluded patterns
          if (this.shouldExclude(filename)) return;

          // Debounce updates
          this.scheduleIndexUpdate(filename);
        }
      );

      this.watchers.push(watcher);
    } catch (error) {
      console.error('[SearchIndex] Failed to setup file watcher:', error);
    }
  }

  private shouldExclude(filePath: string): boolean {
    const normalized = filePath.toLowerCase();
    return this.options.excludePatterns.some(pattern =>
      normalized.includes(pattern.toLowerCase())
    );
  }

  private updateTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

  private scheduleIndexUpdate(filePath: string): void {
    const existing = this.updateTimeouts.get(filePath);
    if (existing) clearTimeout(existing);

    const timeout = setTimeout(async () => {
      this.updateTimeouts.delete(filePath);
      await this.indexFile(filePath);
    }, 500); // Debounce 500ms

    this.updateTimeouts.set(filePath, timeout);
  }

  // ===========================================================================
  // Search Methods
  // ===========================================================================

  search(query: SearchQuery): SearchResults {
    const startTime = performance.now();

    // Parse advanced query syntax
    const parsed = this.parseQuery(query.q);
    const searchTerm = parsed.cleanQuery;

    // Build filter function
    const filter = (doc: SearchableDocument): boolean => {
      // Type filter
      if (query.types && query.types.length > 0) {
        if (!query.types.includes(doc.type)) return false;
      }

      // Status filter
      if (query.status && doc.metadata.status !== query.status) {
        return false;
      }

      // Provider filter
      if (query.provider) {
        const provider = doc.metadata.providerName || doc.metadata.providerId;
        if (provider?.toLowerCase() !== query.provider.toLowerCase()) {
          return false;
        }
      }

      // Date range filter
      if (query.dateFrom && doc.timestamp < query.dateFrom) return false;
      if (query.dateTo && doc.timestamp > query.dateTo) return false;

      // Project filter
      if (query.projectRoot && doc.metadata.projectRoot) {
        if (!doc.metadata.projectRoot.includes(query.projectRoot)) {
          return false;
        }
      }

      // Parsed filter syntax
      if (parsed.filters.type && doc.type !== parsed.filters.type) return false;
      if (parsed.filters.status && doc.metadata.status !== parsed.filters.status) return false;
      if (parsed.filters.ext && doc.metadata.extension !== `.${parsed.filters.ext}`) return false;
      if (parsed.filters.provider && doc.metadata.providerName !== parsed.filters.provider) return false;

      return true;
    };

    // Execute search
    const results = this.index.search(searchTerm, {
      limit: query.limit || 20,
      offset: query.offset || 0,
      filter,
    });

    // Calculate facets if requested
    let facets: SearchFacets | undefined;
    if (query.facets) {
      facets = this.calculateFacets(searchTerm, filter);
    }

    // Add highlights
    const highlighted = results.map(doc => ({
      ...doc,
      highlights: this.extractHighlights(doc, searchTerm),
    }));

    const endTime = performance.now();

    return {
      documents: highlighted,
      total: this.countTotalMatches(searchTerm, filter),
      facets,
      timing: {
        indexSize: this.index.getSize(),
        searchTime: endTime - startTime,
      },
    };
  }

  private parseQuery(query: string): {
    cleanQuery: string;
    filters: { type?: string; status?: string; ext?: string; provider?: string };
  } {
    const filters: { type?: string; status?: string; ext?: string; provider?: string } = {};

    // Extract filter syntax: type:file status:success ext:ts
    const filterRegex = /(\w+):(\S+)/g;
    let match;
    let cleanQuery = query;

    while ((match = filterRegex.exec(query)) !== null) {
      const [, key, value] = match;
      switch (key) {
        case 'type':
          filters.type = value as SearchableType;
          break;
        case 'status':
          filters.status = value as Activity['status'];
          break;
        case 'ext':
          filters.ext = value;
          break;
        case 'provider':
          filters.provider = value;
          break;
      }
      cleanQuery = cleanQuery.replace(match[0], '');
    }

    return { cleanQuery: cleanQuery.trim(), filters };
  }

  private calculateFacets(searchTerm: string, filter: (doc: SearchableDocument) => boolean): SearchFacets {
    const facets: SearchFacets = {
      types: {},
      statuses: {},
      extensions: {},
      languages: {},
      providers: {},
      dates: {},
    };

    const allDocs = this.index.getAllDocuments();

    for (const doc of allDocs) {
      // Only count documents that match the search
      const matchesSearch = this.documentMatchesSearch(doc, searchTerm);
      if (!matchesSearch) continue;

      // Apply filters
      if (!filter(doc)) continue;

      // Count facets
      facets.types[doc.type] = (facets.types[doc.type] || 0) + 1;

      if (doc.metadata.status) {
        facets.statuses[doc.metadata.status] = (facets.statuses[doc.metadata.status] || 0) + 1;
      }

      if (doc.metadata.extension) {
        const ext = doc.metadata.extension.slice(1); // Remove leading dot
        facets.extensions[ext] = (facets.extensions[ext] || 0) + 1;
      }

      if (doc.metadata.language) {
        facets.languages[doc.metadata.language] = (facets.languages[doc.metadata.language] || 0) + 1;
      }

      if (doc.metadata.providerName) {
        facets.providers[doc.metadata.providerName] = (facets.providers[doc.metadata.providerName] || 0) + 1;
      }

      // Date facet (YYYY-MM-DD)
      const date = new Date(doc.timestamp).toISOString().split('T')[0];
      if (date) {
        facets.dates[date] = (facets.dates[date] || 0) + 1;
      }
    }

    return facets;
  }

  private documentMatchesSearch(doc: SearchableDocument, query: string): boolean {
    if (!query) return true;

    const terms = query.toLowerCase().split(/\s+/);
    const text = `${doc.title} ${doc.content}`.toLowerCase();

    return terms.every(term => text.includes(term));
  }

  private countTotalMatches(searchTerm: string, filter: (doc: SearchableDocument) => boolean): number {
    const allDocs = this.index.getAllDocuments();
    let count = 0;

    for (const doc of allDocs) {
      if (this.documentMatchesSearch(doc, searchTerm) && filter(doc)) {
        count++;
      }
    }

    return count;
  }

  private extractHighlights(doc: SearchableDocument, query: string): string[] {
    const highlights: string[] = [];
    if (!query) return highlights;

    const terms = query.toLowerCase().split(/\s+/).filter(t => t.length >= 2);
    const content = doc.content.toLowerCase();

    for (const term of terms) {
      const index = content.indexOf(term);
      if (index !== -1) {
        const start = Math.max(0, index - 40);
        const end = Math.min(doc.content.length, index + term.length + 40);
        const snippet = doc.content.slice(start, end);
        highlights.push(snippet);
      }
    }

    return highlights.slice(0, 3); // Max 3 highlights
  }

  // ===========================================================================
  // Public API Methods
  // ===========================================================================

  getStats(): IndexStats {
    const allDocs = this.index.getAllDocuments();
    const byType: Record<SearchableType, number> = {
      file: 0,
      activity: 0,
      workflow: 0,
      workflow_run: 0,
      chat: 0,
      provider: 0,
    };

    for (const doc of allDocs) {
      byType[doc.type] = (byType[doc.type] || 0) + 1;
    }

    return {
      totalDocuments: allDocs.length,
      byType,
      indexSize: this.index.getSize(),
      lastUpdated: this.lastIndexedAt,
      isIndexing: this.isIndexing,
    };
  }

  async addActivity(activity: Activity): Promise<void> {
    this.indexActivity(activity);
  }

  async addWorkflow(workflow: WorkflowDefinition): Promise<void> {
    const doc: SearchableDocument = {
      id: `workflow:${workflow.id}`,
      type: 'workflow',
      title: workflow.name,
      content: workflow.description || '',
      timestamp: new Date(workflow.updatedAt).getTime(),
      metadata: {
        workflowId: workflow.id,
        workflowName: workflow.name,
        enabled: workflow.enabled,
      },
    };
    this.index.addDocument(doc);
  }

  async removeDocument(id: string): Promise<void> {
    this.index.removeDocument(id);
  }

  dispose(): void {
    for (const watcher of this.watchers) {
      watcher.close();
    }
    this.watchers = [];

    for (const timeout of Array.from(this.updateTimeouts.values())) {
      clearTimeout(timeout);
    }
    this.updateTimeouts.clear();
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let globalSearchManager: SearchIndexManager | null = null;

export async function getSearchIndexManager(projectRoot?: string): Promise<SearchIndexManager> {
  if (!globalSearchManager) {
    const root = projectRoot || process.cwd();
    globalSearchManager = new SearchIndexManager({
      projectRoot: root,
      includeContent: true,
      maxFileSize: 1024 * 1024,
      enableWatchers: true,
    });
  }
  return globalSearchManager;
}

export function resetSearchIndexManager(): void {
  if (globalSearchManager) {
    globalSearchManager.dispose();
  }
  globalSearchManager = null;
}

export async function initializeSearchIndex(
  projectRoot: string,
  activityStore?: ActivityStore,
  dashboardStorage?: DashboardStorage
): Promise<SearchIndexManager> {
  resetSearchIndexManager();
  globalSearchManager = new SearchIndexManager({
    projectRoot,
    includeContent: true,
    maxFileSize: 1024 * 1024,
    enableWatchers: true,
  });

  await globalSearchManager.initialize(activityStore, dashboardStorage);
  return globalSearchManager;
}
