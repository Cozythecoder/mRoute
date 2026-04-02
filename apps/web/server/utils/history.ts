/**
 * Server-side History Management Utility
 * Used by Nuxt server API routes
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';

// =============================================================================
// Types
// =============================================================================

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

export interface HistorySearchOptions {
  query: string;
  projectRoot?: string;
  workingDir?: string;
  limit?: number;
  before?: number;
  after?: number;
  exitCode?: number;
  unique?: boolean;
}

export interface HistorySearchResult {
  entries: HistoryEntry[];
  total: number;
  hasMore: boolean;
}

export interface Suggestion {
  text: string;
  score: number;
  type: 'recent' | 'frequent' | 'project' | 'match';
}

// =============================================================================
// Content Store
// =============================================================================

export class ContentStore {
  private contentDir: string;

  constructor(contentDir: string = join(homedir(), '.claude', 'content')) {
    this.contentDir = contentDir;
    this.ensureDir();
  }

  private ensureDir(): void {
    if (!existsSync(this.contentDir)) {
      mkdirSync(this.contentDir, { recursive: true });
    }
  }

  private hashContent(content: string): string {
    return createHash('sha256').update(content).digest('hex').slice(0, 16);
  }

  store(content: string, type: ContentReference['type'] = 'snippet'): ContentReference {
    const hash = this.hashContent(content);
    const filePath = join(this.contentDir, `${hash}.txt`);

    if (!existsSync(filePath)) {
      writeFileSync(filePath, content, 'utf-8');
    }

    const preview = content.length > 100 ? content.slice(0, 100) + '...' : content;

    return {
      hash,
      type,
      originalLength: content.length,
      preview,
    };
  }

  retrieve(hash: string): string | null {
    const filePath = join(this.contentDir, `${hash}.txt`);
    if (!existsSync(filePath)) {
      return null;
    }
    try {
      return readFileSync(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  expandReferences(entry: HistoryEntry): string {
    if (!entry.references || entry.references.length === 0) {
      return entry.command;
    }

    let expanded = entry.command;
    for (const ref of entry.references) {
      const content = this.retrieve(ref.hash);
      if (content) {
        const placeholder = `{{${ref.hash}}}`;
        expanded = expanded.replace(placeholder, content);
      }
    }
    return expanded;
  }
}

// =============================================================================
// Nucleo Fuzzy Matching
// =============================================================================

interface MatchResult {
  score: number;
  positions: number[];
}

export class NucleoMatcher {
  match(query: string, target: string): MatchResult | null {
    if (!query) {
      return { score: 1, positions: [] };
    }

    const queryLower = query.toLowerCase();
    const targetLower = target.toLowerCase();

    let queryIndex = 0;
    let targetIndex = 0;
    const positions: number[] = [];
    let score = 0;
    let consecutiveBonus = 0;

    while (queryIndex < queryLower.length && targetIndex < targetLower.length) {
      if (queryLower[queryIndex] === targetLower[targetIndex]) {
        positions.push(targetIndex);

        score += 10;

        if (positions.length > 1 && targetIndex === positions[positions.length - 2]! + 1) {
          consecutiveBonus += 5;
          score += consecutiveBonus;
        } else {
          consecutiveBonus = 0;
        }

        if (targetIndex > 0 && /[\s\-_\/]/.test(target[targetIndex - 1]!)) {
          score += 15;
        }

        if (query[queryIndex] === target[targetIndex]) {
          score += 5;
        }

        queryIndex++;
      }
      targetIndex++;
    }

    if (queryIndex < queryLower.length) {
      return null;
    }

    score -= target.length * 0.1;

    if (positions[0] === 0) {
      score += 20;
    }

    return { score: Math.max(0, score), positions };
  }

  scoreAll(query: string, targets: string[]): Array<{ target: string; score: number; positions: number[] }> {
    const results: Array<{ target: string; score: number; positions: number[] }> = [];

    for (const target of targets) {
      const match = this.match(query, target);
      if (match) {
        results.push({ target, score: match.score, positions: match.positions });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }
}

// =============================================================================
// History Manager
// =============================================================================

export class HistoryManager {
  private globalHistoryPath: string;
  private projectHistoryPath: string | null = null;
  private contentStore: ContentStore;
  private nucleo: NucleoMatcher;

  constructor(options?: {
    globalPath?: string;
    projectRoot?: string;
    contentStore?: ContentStore;
  }) {
    const claudeDir = join(homedir(), '.claude');
    this.globalHistoryPath = options?.globalPath ?? join(claudeDir, 'history.jsonl');

    if (options?.projectRoot) {
      this.projectHistoryPath = join(options.projectRoot, '.claude', 'history.jsonl');
    }

    this.contentStore = options?.contentStore ?? new ContentStore();
    this.nucleo = new NucleoMatcher();

    this.ensureDirs();
  }

  private ensureDirs(): void {
    const globalDir = dirname(this.globalHistoryPath);
    if (!existsSync(globalDir)) {
      mkdirSync(globalDir, { recursive: true });
    }

    if (this.projectHistoryPath) {
      const projectDir = dirname(this.projectHistoryPath);
      if (!existsSync(projectDir)) {
        mkdirSync(projectDir, { recursive: true });
      }
    }
  }

  private generateId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  private extractContentReferences(command: string): {
    command: string;
    references: ContentReference[];
  } {
    const references: ContentReference[] = [];
    let processedCommand = command;

    const pastePattern = /<<<\n([\s\S]*?)\n>>>/g;
    let match;

    while ((match = pastePattern.exec(command)) !== null) {
      const content = match[1]!;
      if (content.length > 500) {
        const ref = this.contentStore.store(content, 'clipboard');
        references.push(ref);
        processedCommand = processedCommand.replace(match[0], `{{${ref.hash}}}`);
      }
    }

    const longArgPattern = /\s(\S{1000,})(?:\s|$)/g;
    while ((match = longArgPattern.exec(command)) !== null) {
      const content = match[1]!;
      const ref = this.contentStore.store(content, 'snippet');
      references.push(ref);
      processedCommand = processedCommand.replace(content, `{{${ref.hash}}}`);
    }

    return { command: processedCommand, references };
  }

  add(entry: Omit<HistoryEntry, 'id' | 'timestamp' | 'references'> & { command: string }): HistoryEntry {
    const { command: processedCommand, references } = this.extractContentReferences(entry.command);

    const historyEntry: HistoryEntry = {
      ...entry,
      id: this.generateId(),
      timestamp: Date.now(),
      command: processedCommand,
      references: references.length > 0 ? references : undefined,
    };

    const line = JSON.stringify(historyEntry) + '\n';

    appendFileSync(this.globalHistoryPath, line, 'utf-8');

    if (this.projectHistoryPath) {
      appendFileSync(this.projectHistoryPath, line, 'utf-8');
    }

    return historyEntry;
  }

  private readEntries(path: string): HistoryEntry[] {
    if (!existsSync(path)) {
      return [];
    }

    try {
      const content = readFileSync(path, 'utf-8');
      return content
        .split('\n')
        .filter(line => line.trim())
        .map(line => {
          try {
            return JSON.parse(line) as HistoryEntry;
          } catch {
            return null;
          }
        })
        .filter((e): e is HistoryEntry => e !== null);
    } catch {
      return [];
    }
  }

  getAll(options?: {
    projectRoot?: string;
    workingDir?: string;
    limit?: number;
    unique?: boolean;
  }): HistoryEntry[] {
    let entries = this.readEntries(this.globalHistoryPath);

    if (options?.projectRoot) {
      entries = entries.filter(e => e.projectRoot === options.projectRoot);
    }

    if (options?.workingDir) {
      entries = entries.filter(e => e.workingDir === options.workingDir);
    }

    entries.sort((a, b) => b.timestamp - a.timestamp);

    if (options?.unique) {
      const seen = new Set<string>();
      entries = entries.filter(e => {
        const normalized = e.command.replace(/\s+/g, ' ').trim();
        if (seen.has(normalized)) return false;
        seen.add(normalized);
        return true;
      });
    }

    if (options?.limit && options.limit > 0) {
      entries = entries.slice(0, options.limit);
    }

    return entries;
  }

  search(options: HistorySearchOptions): HistorySearchResult {
    let entries = this.readEntries(this.globalHistoryPath);

    if (options.projectRoot) {
      entries = entries.filter(e => e.projectRoot === options.projectRoot);
    }
    if (options.workingDir) {
      entries = entries.filter(e => e.workingDir === options.workingDir);
    }
    if (options.after !== undefined) {
      entries = entries.filter(e => e.timestamp >= options.after!);
    }
    if (options.before !== undefined) {
      entries = entries.filter(e => e.timestamp <= options.before!);
    }
    if (options.exitCode !== undefined) {
      entries = entries.filter(e => e.exitCode === options.exitCode);
    }

    if (options.query) {
      const scored = this.nucleo.scoreAll(
        options.query,
        entries.map(e => e.command)
      );

      const scoredMap = new Map(scored.map(s => [s.target, s]));
      entries = entries
        .filter(e => scoredMap.has(e.command))
        .sort((a, b) => (scoredMap.get(b.command)?.score ?? 0) - (scoredMap.get(a.command)?.score ?? 0));
    } else {
      entries.sort((a, b) => b.timestamp - a.timestamp);
    }

    if (options.unique) {
      const seen = new Set<string>();
      entries = entries.filter(e => {
        const normalized = e.command.replace(/\s+/g, ' ').trim();
        if (seen.has(normalized)) return false;
        seen.add(normalized);
        return true;
      });
    }

    const total = entries.length;
    const limit = options.limit ?? 50;

    return {
      entries: entries.slice(0, limit),
      total,
      hasMore: total > limit,
    };
  }

  getSuggestions(partial: string, options?: {
    projectRoot?: string;
    limit?: number;
  }): Suggestion[] {
    const entries = this.readEntries(this.globalHistoryPath);
    const limit = options?.limit ?? 10;

    const filteredEntries = options?.projectRoot
      ? entries.filter(e => e.projectRoot === options.projectRoot)
      : entries;

    const commandMap = new Map<string, { entry: HistoryEntry; count: number }>();
    for (const entry of filteredEntries) {
      const existing = commandMap.get(entry.command);
      if (existing) {
        existing.count++;
      } else {
        commandMap.set(entry.command, { entry, count: 1 });
      }
    }

    const suggestions: Suggestion[] = [];

    for (const [command, { entry, count }] of commandMap) {
      if (!command.toLowerCase().includes(partial.toLowerCase())) {
        continue;
      }

      let score = 0;
      const commandLower = command.toLowerCase();
      const partialLower = partial.toLowerCase();

      if (commandLower.startsWith(partialLower)) {
        score += 100;
      } else if (commandLower.includes(partialLower)) {
        score += 50;
      }

      const ageHours = (Date.now() - entry.timestamp) / (1000 * 60 * 60);
      score += Math.max(0, 50 - ageHours);
      score += count * 5;

      if (options?.projectRoot && entry.projectRoot === options.projectRoot) {
        score += 30;
      }

      suggestions.push({
        text: command,
        score,
        type: entry.projectRoot === options?.projectRoot ? 'project' : count > 5 ? 'frequent' : 'recent',
      });
    }

    return suggestions
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  expandEntry(entry: HistoryEntry): HistoryEntry {
    return {
      ...entry,
      command: this.contentStore.expandReferences(entry),
    };
  }

  clear(options?: { global?: boolean; project?: boolean }): void {
    const clearGlobal = options?.global ?? true;
    const clearProject = options?.project ?? true;

    if (clearGlobal && existsSync(this.globalHistoryPath)) {
      writeFileSync(this.globalHistoryPath, '', 'utf-8');
    }

    if (clearProject && this.projectHistoryPath && existsSync(this.projectHistoryPath)) {
      writeFileSync(this.projectHistoryPath, '', 'utf-8');
    }
  }
}

let globalHistoryManager: HistoryManager | null = null;

export function getHistoryManager(projectRoot?: string): HistoryManager {
  if (!globalHistoryManager || (projectRoot && globalHistoryManager['projectHistoryPath'] === null)) {
    globalHistoryManager = new HistoryManager({ projectRoot });
  }
  return globalHistoryManager;
}

export function createHistoryManager(options?: { projectRoot?: string }): HistoryManager {
  return new HistoryManager(options);
}
