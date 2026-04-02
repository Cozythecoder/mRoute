/**
 * File indexer with real-time updates
 * Maintains searchable file index with metadata
 */

import { fuzzySearch, type FuzzySearchResult, type FuzzySearchOptions } from './fuzzy.js';
import { searchContent, type ContentSearchOptions, type ContentSearchResult } from './content.js';

export interface FileEntry {
  path: string;
  name: string;
  extension: string;
  size: number;
  mtime: Date;
  content?: string;
  indexedAt: Date;
}

export interface IndexStats {
  totalFiles: number;
  indexedFiles: number;
  lastIndexedAt?: Date;
  indexSize: number;
}

export interface FileIndexOptions {
  includeContent?: boolean;
  maxFileSize?: number;
  excludePatterns?: string[];
  includePatterns?: string[];
  binaryExtensions?: string[];
}

const DEFAULT_BINARY_EXTENSIONS = new Set([
  '.exe', '.dll', '.so', '.dylib', '.bin',
  '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.svg',
  '.mp3', '.mp4', '.avi', '.mov', '.webm',
  '.zip', '.tar', '.gz', '.rar', '.7z',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.db', '.sqlite', '.sqlite3',
]);

const DEFAULT_EXCLUDE_PATTERNS = [
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  '*.log',
  '.DS_Store',
  '.idea',
  '.vscode',
];

/**
 * File Indexer class with real-time updates
 */
export class FileIndexer {
  private files = new Map<string, FileEntry>();
  private stats: IndexStats = { totalFiles: 0, indexedFiles: 0, indexSize: 0 };
  private options: Required<FileIndexOptions>;
  private changeListeners: Set<(event: { type: 'add' | 'update' | 'remove'; path: string }) => void> = new Set();

  constructor(options: FileIndexOptions = {}) {
    this.options = {
      includeContent: false,
      maxFileSize: 1024 * 1024, // 1MB
      excludePatterns: DEFAULT_EXCLUDE_PATTERNS,
      includePatterns: [],
      binaryExtensions: Array.from(DEFAULT_BINARY_EXTENSIONS),
      ...options,
    };
  }

  /**
   * Add a file to the index
   */
  addFile(entry: FileEntry): void {
    const existing = this.files.get(entry.path);
    this.files.set(entry.path, entry);

    if (existing) {
      this.notifyChange('update', entry.path);
    } else {
      this.stats.indexedFiles++;
      this.notifyChange('add', entry.path);
    }

    this.updateStats();
  }

  /**
   * Remove a file from the index
   */
  removeFile(path: string): void {
    if (this.files.has(path)) {
      this.files.delete(path);
      this.stats.indexedFiles--;
      this.notifyChange('remove', path);
      this.updateStats();
    }
  }

  /**
   * Update file content in the index
   */
  updateContent(path: string, content: string): void {
    const entry = this.files.get(path);
    if (entry) {
      entry.content = content;
      entry.indexedAt = new Date();
      entry.mtime = new Date();
      this.notifyChange('update', path);
    }
  }

  /**
   * Search files by name using fuzzy matching
   */
  searchFiles(query: string, options: FuzzySearchOptions = {}): FuzzySearchResult[] {
    const paths = Array.from(this.files.keys());
    return fuzzySearch(query, paths, options);
  }

  /**
   * Search content across indexed files
   */
  async searchContent(options: ContentSearchOptions): Promise<ContentSearchResult[]> {
    const contentMap = new Map<string, string>();

    for (const [path, entry] of this.files) {
      if (entry.content) {
        contentMap.set(path, entry.content);
      }
    }

    return searchContent(contentMap, options);
  }

  /**
   * Get file entry by path
   */
  getFile(path: string): FileEntry | undefined {
    return this.files.get(path);
  }

  /**
   * Get all indexed files
   */
  getAllFiles(): FileEntry[] {
    return Array.from(this.files.values());
  }

  /**
   * Get index statistics
   */
  getStats(): IndexStats {
    return { ...this.stats };
  }

  /**
   * Clear the index
   */
  clear(): void {
    this.files.clear();
    this.stats = { totalFiles: 0, indexedFiles: 0, indexSize: 0 };
  }

  /**
   * Subscribe to index changes
   */
  onChange(listener: (event: { type: 'add' | 'update' | 'remove'; path: string }) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  /**
   * Check if a path should be excluded
   */
  shouldExclude(path: string): boolean {
    // Check exclude patterns
    for (const pattern of this.options.excludePatterns) {
      if (this.matchPattern(path, pattern)) {
        return true;
      }
    }

    // Check binary extensions
    const ext = path.slice(path.lastIndexOf('.')).toLowerCase();
    if (this.options.binaryExtensions.includes(ext)) {
      return true;
    }

    return false;
  }

  /**
   * Check if a file should be included
   */
  shouldInclude(path: string): boolean {
    if (this.options.includePatterns.length === 0) {
      return true;
    }

    for (const pattern of this.options.includePatterns) {
      if (this.matchPattern(path, pattern)) {
        return true;
      }
    }

    return false;
  }

  private matchPattern(path: string, pattern: string): boolean {
    // Simple glob matching
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );

    return regex.test(path) || path.includes(pattern);
  }

  private updateStats(): void {
    this.stats.totalFiles = this.files.size;
    this.stats.lastIndexedAt = new Date();

    // Estimate index size
    let size = 0;
    for (const entry of this.files.values()) {
      size += entry.path.length;
      if (entry.content) {
        size += entry.content.length;
      }
    }
    this.stats.indexSize = size;
  }

  private notifyChange(type: 'add' | 'update' | 'remove', path: string): void {
    for (const listener of this.changeListeners) {
      try {
        listener({ type, path });
      } catch {
        // Ignore listener errors
      }
    }
  }
}

/**
 * Create a file indexer instance
 */
export function createFileIndexer(options?: FileIndexOptions): FileIndexer {
  return new FileIndexer(options);
}
