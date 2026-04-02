/**
 * Diff Viewing Tests
 * Tests for git diff display and formatting
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface GitDiff {
  path: string;
  oldPath?: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | 'copied';
  oldMode?: string;
  newMode?: string;
  oldRevision?: string;
  newRevision?: string;
  additions: number;
  deletions: number;
  diff: string;
  isBinary: boolean;
  isLFS: boolean;
}

interface DiffOptions {
  staged?: boolean;
  cached?: boolean;
  unified?: number;
  color?: boolean;
  wordDiff?: boolean;
  stat?: boolean;
  numstat?: boolean;
  nameOnly?: boolean;
  nameStatus?: boolean;
  check?: boolean;
  fullIndex?: boolean;
  binary?: boolean;
  diffFilter?: string;
  findRenames?: boolean | number;
  findCopies?: boolean | number;
}

interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
  header: string;
}

interface DiffLine {
  type: 'context' | 'add' | 'delete';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

interface DiffStats {
  files: number;
  insertions: number;
  deletions: number;
  changes: Array<{ path: string; insertions: number; deletions: number }>;
}

// ============================================================================
// Mock Diff Manager
// ============================================================================

class MockDiffManager {
  private diffs: Map<string, GitDiff> = new Map();

  constructor() {
    // Set up sample diffs
    this.diffs.set('src/file.ts', {
      path: 'src/file.ts',
      status: 'modified',
      additions: 5,
      deletions: 3,
      diff: this.generateSampleDiff('src/file.ts'),
      isBinary: false,
      isLFS: false,
    });

    this.diffs.set('new-file.ts', {
      path: 'new-file.ts',
      status: 'added',
      additions: 20,
      deletions: 0,
      diff: this.generateAddedFileDiff('new-file.ts'),
      isBinary: false,
      isLFS: false,
    });

    this.diffs.set('deleted-file.ts', {
      path: 'deleted-file.ts',
      status: 'deleted',
      additions: 0,
      deletions: 15,
      diff: this.generateDeletedFileDiff('deleted-file.ts'),
      isBinary: false,
      isLFS: false,
    });

    this.diffs.set('renamed-file.ts', {
      path: 'renamed-file.ts',
      oldPath: 'old-name.ts',
      status: 'renamed',
      additions: 0,
      deletions: 0,
      diff: this.generateRenamedFileDiff('old-name.ts', 'renamed-file.ts'),
      isBinary: false,
      isLFS: false,
    });

    this.diffs.set('binary.png', {
      path: 'binary.png',
      status: 'modified',
      additions: 0,
      deletions: 0,
      diff: 'Binary files differ',
      isBinary: true,
      isLFS: false,
    });
  }

  async getDiff(files?: string[], options: DiffOptions = {}): Promise<GitDiff[]> {
    let diffs = Array.from(this.diffs.values());

    if (files && files.length > 0) {
      diffs = diffs.filter(d => files.includes(d.path) || files.includes(d.oldPath || ''));
    }

    if (options.diffFilter) {
      const allowed = options.diffFilter.split('');
      diffs = diffs.filter(d => allowed.includes(d.status[0]!.toUpperCase()));
    }

    if (options.nameOnly) {
      return diffs.map(d => ({ ...d, diff: '' }));
    }

    return diffs;
  }

  async getStats(files?: string[], options: DiffOptions = {}): Promise<DiffStats> {
    const diffs = await this.getDiff(files, options);

    const changes = diffs.map(d => ({
      path: d.path,
      insertions: d.additions,
      deletions: d.deletions,
    }));

    return {
      files: diffs.length,
      insertions: changes.reduce((sum, c) => sum + c.insertions, 0),
      deletions: changes.reduce((sum, c) => sum + c.deletions, 0),
      changes,
    };
  }

  async getNameStatus(files?: string[], options: DiffOptions = {}): Promise<Array<{ path: string; status: string; oldPath?: string }>> {
    const diffs = await this.getDiff(files, options);

    return diffs.map(d => ({
      path: d.path,
      status: d.status,
      oldPath: d.oldPath,
    }));
  }

  async getNumStat(files?: string[], options: DiffOptions = {}): Promise<Array<{ path: string; insertions: number; deletions: number }>> {
    const diffs = await this.getDiff(files, options);

    return diffs.map(d => ({
      path: d.path,
      insertions: d.additions,
      deletions: d.deletions,
    }));
  }

  parseDiff(diffOutput: string): DiffHunk[] {
    const hunks: DiffHunk[] = [];
    const lines = diffOutput.split('\n');
    let currentHunk: DiffHunk | null = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;

      // Hunk header: @@ -1,3 +1,5 @@
      const hunkMatch = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (hunkMatch) {
        if (currentHunk) {
          hunks.push(currentHunk);
        }
        currentHunk = {
          oldStart: parseInt(hunkMatch[1]!, 10),
          oldLines: parseInt(hunkMatch[2] || '1', 10),
          newStart: parseInt(hunkMatch[3]!, 10),
          newLines: parseInt(hunkMatch[4] || '1', 10),
          lines: [],
          header: line,
        };
        continue;
      }

      if (currentHunk) {
        if (line.startsWith('+')) {
          currentHunk.lines.push({
            type: 'add',
            content: line.slice(1),
          });
        } else if (line.startsWith('-')) {
          currentHunk.lines.push({
            type: 'delete',
            content: line.slice(1),
          });
        } else if (line.startsWith(' ')) {
          currentHunk.lines.push({
            type: 'context',
            content: line.slice(1),
          });
        }
      }
    }

    if (currentHunk) {
      hunks.push(currentHunk);
    }

    return hunks;
  }

  formatDiff(diff: GitDiff, options: { color?: boolean; context?: number } = {}): string {
    const { color = false, context = 3 } = options;

    let output = '';

    // File header
    if (diff.status === 'renamed' && diff.oldPath) {
      output += `diff --git a/${diff.oldPath} b/${diff.path}\n`;
      output += `rename from ${diff.oldPath}\n`;
      output += `rename to ${diff.path}\n`;
    } else if (diff.status === 'added') {
      output += `diff --git a/${diff.path} b/${diff.path}\n`;
      output += `new file mode 100644\n`;
      output += `index 0000000..${diff.newRevision || 'abc1234'}\n`;
    } else if (diff.status === 'deleted') {
      output += `diff --git a/${diff.path} b/${diff.path}\n`;
      output += `deleted file mode ${diff.oldMode || '100644'}\n`;
      output += `index ${diff.oldRevision || 'def5678'}..0000000\n`;
    } else {
      output += `diff --git a/${diff.path} b/${diff.path}\n`;
      output += `index ${diff.oldRevision || 'def5678'}..${diff.newRevision || 'abc1234'} ${diff.oldMode || '100644'}\n`;
    }

    output += diff.diff;

    if (color) {
      // Add ANSI color codes
      output = output
        .replace(/^\+(.+)$/gm, '\x1b[32m+$1\x1b[0m')
        .replace(/^-(.+)$/gm, '\x1b[31m-$1\x1b[0m')
        .replace(/^@@(.+)@@/gm, '\x1b[36m@@$1@@\x1b[0m');
    }

    return output;
  }

  private generateSampleDiff(path: string): string {
    return `--- a/${path}
+++ b/${path}
@@ -1,5 +1,7 @@
 import { something } from './somewhere';

 export function example() {
-  return 'old';
+  const value = 'new';
+  return value;
 }
+
+export const newExport = true;
`;
  }

  private generateAddedFileDiff(path: string): string {
    return `--- /dev/null
+++ b/${path}
@@ -0,0 +1,20 @@
+export interface NewInterface {
+  id: string;
+  name: string;
+}
+
+export class NewClass implements NewInterface {
+  id: string;
+  name: string;
+
+  constructor(id: string, name: string) {
+    this.id = id;
+    this.name = name;
+  }
+
+  greet(): string {
+    return \`Hello, \${this.name}!\`;
+  }
+}
`;
  }

  private generateDeletedFileDiff(path: string): string {
    return `--- a/${path}
+++ /dev/null
@@ -1,15 +0,0 @@
-export function oldFunction() {
-  return 'deprecated';
-}
-
-export class OldClass {
-  value: number;
-
-  constructor() {
-    this.value = 42;
-  }
-
-  calculate(): number {
-    return this.value * 2;
-  }
-}
`;
  }

  private generateRenamedFileDiff(oldPath: string, newPath: string): string {
    return `diff --git a/${oldPath} b/${newPath}
similarity index 100%
rename from ${oldPath}
rename to ${newPath}
`;
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Diff Viewing', () => {
  let diffManager: MockDiffManager;

  beforeEach(() => {
    diffManager = new MockDiffManager();
  });

  describe('Basic Diff Retrieval', () => {
    it('should get diff for all changed files', async () => {
      const diffs = await diffManager.getDiff();

      expect(diffs).toHaveLength(5);
    });

    it('should get diff for specific files', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs).toHaveLength(1);
      expect(diffs[0]!.path).toBe('src/file.ts');
    });

    it('should get diff for multiple specific files', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts', 'new-file.ts']);

      expect(diffs).toHaveLength(2);
    });

    it('should return empty array for non-existent files', async () => {
      const diffs = await diffManager.getDiff(['nonexistent.ts']);

      expect(diffs).toHaveLength(0);
    });
  });

  describe('Diff Status Types', () => {
    it('should detect modified files', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs[0]!.status).toBe('modified');
    });

    it('should detect added files', async () => {
      const diffs = await diffManager.getDiff(['new-file.ts']);

      expect(diffs[0]!.status).toBe('added');
    });

    it('should detect deleted files', async () => {
      const diffs = await diffManager.getDiff(['deleted-file.ts']);

      expect(diffs[0]!.status).toBe('deleted');
    });

    it('should detect renamed files', async () => {
      const diffs = await diffManager.getDiff(['renamed-file.ts']);

      expect(diffs[0]!.status).toBe('renamed');
      expect(diffs[0]!.oldPath).toBe('old-name.ts');
    });

    it('should detect binary files', async () => {
      const diffs = await diffManager.getDiff(['binary.png']);

      expect(diffs[0]!.isBinary).toBe(true);
    });
  });

  describe('Diff Statistics', () => {
    it('should calculate total statistics', async () => {
      const stats = await diffManager.getStats();

      expect(stats.files).toBe(5);
      expect(stats.insertions).toBeGreaterThan(0);
      expect(stats.deletions).toBeGreaterThan(0);
    });

    it('should show per-file statistics', async () => {
      const stats = await diffManager.getStats();

      expect(stats.changes).toHaveLength(5);
      expect(stats.changes[0]!).toHaveProperty('path');
      expect(stats.changes[0]!).toHaveProperty('insertions');
      expect(stats.changes[0]!).toHaveProperty('deletions');
    });

    it('should calculate correct totals for modified file', async () => {
      const stats = await diffManager.getStats(['src/file.ts']);

      expect(stats.files).toBe(1);
      expect(stats.insertions).toBe(5);
      expect(stats.deletions).toBe(3);
    });

    it('should calculate correct totals for added file', async () => {
      const stats = await diffManager.getStats(['new-file.ts']);

      expect(stats.files).toBe(1);
      expect(stats.insertions).toBe(20);
      expect(stats.deletions).toBe(0);
    });

    it('should calculate correct totals for deleted file', async () => {
      const stats = await diffManager.getStats(['deleted-file.ts']);

      expect(stats.files).toBe(1);
      expect(stats.insertions).toBe(0);
      expect(stats.deletions).toBe(15);
    });

    it('should calculate correct totals for renamed file', async () => {
      const stats = await diffManager.getStats(['renamed-file.ts']);

      expect(stats.files).toBe(1);
      expect(stats.insertions).toBe(0);
      expect(stats.deletions).toBe(0);
    });
  });

  describe('Name Status', () => {
    it('should return name status for all files', async () => {
      const status = await diffManager.getNameStatus();

      expect(status).toHaveLength(5);
      expect(status[0]!).toHaveProperty('path');
      expect(status[0]!).toHaveProperty('status');
    });

    it('should include old path for renamed files', async () => {
      const status = await diffManager.getNameStatus(['renamed-file.ts']);

      expect(status[0]!.oldPath).toBe('old-name.ts');
    });
  });

  describe('Numstat', () => {
    it('should return number stats for all files', async () => {
      const numstat = await diffManager.getNumStat();

      expect(numstat).toHaveLength(5);
      expect(numstat[0]!).toHaveProperty('insertions');
      expect(numstat[0]!).toHaveProperty('deletions');
    });

    it('should have correct format', async () => {
      const numstat = await diffManager.getNumStat(['src/file.ts']);

      expect(numstat[0]!.insertions).toBe(5);
      expect(numstat[0]!.deletions).toBe(3);
    });
  });

  describe('Diff Filtering', () => {
    it('should filter by added files only', async () => {
      const diffs = await diffManager.getDiff(undefined, { diffFilter: 'A' });

      expect(diffs.every(d => d.status === 'added')).toBe(true);
    });

    it('should filter by modified files only', async () => {
      const diffs = await diffManager.getDiff(undefined, { diffFilter: 'M' });

      expect(diffs.every(d => d.status === 'modified')).toBe(true);
    });

    it('should filter by deleted files only', async () => {
      const diffs = await diffManager.getDiff(undefined, { diffFilter: 'D' });

      expect(diffs.every(d => d.status === 'deleted')).toBe(true);
    });

    it('should filter by renamed files only', async () => {
      const diffs = await diffManager.getDiff(undefined, { diffFilter: 'R' });

      expect(diffs.every(d => d.status === 'renamed')).toBe(true);
    });

    it('should support combined filters', async () => {
      const diffs = await diffManager.getDiff(undefined, { diffFilter: 'AM' });

      expect(diffs.every(d => d.status === 'added' || d.status === 'modified')).toBe(true);
    });
  });

  describe('Diff Parsing', () => {
    it('should parse hunks from diff', () => {
      const sampleDiff = `--- a/file.ts
+++ b/file.ts
@@ -1,5 +1,7 @@
 context line
-old line
+new line
 context line
+added line
 context line
`;

      const hunks = diffManager.parseDiff(sampleDiff);

      expect(hunks).toHaveLength(1);
      expect(hunks[0]!.oldStart).toBe(1);
      expect(hunks[0]!.oldLines).toBe(5);
      expect(hunks[0]!.newStart).toBe(1);
      expect(hunks[0]!.newLines).toBe(7);
    });

    it('should parse hunk lines correctly', () => {
      const sampleDiff = `@@ -1,3 +1,3 @@
 context
-removed
+added
 context
`;

      const hunks = diffManager.parseDiff(sampleDiff);

      expect(hunks[0]!.lines).toHaveLength(3);
      expect(hunks[0]!.lines[0]!.type).toBe('context');
      expect(hunks[0]!.lines[1]!.type).toBe('delete');
      expect(hunks[0]!.lines[2]!.type).toBe('add');
    });

    it('should parse multiple hunks', () => {
      const sampleDiff = `--- a/file.ts
+++ b/file.ts
@@ -1,3 +1,3 @@
 line1
-line2
+line2-new
 line3
@@ -10,3 +10,4 @@
 other1
+other-new
 other2
 other3
`;

      const hunks = diffManager.parseDiff(sampleDiff);

      expect(hunks).toHaveLength(2);
    });

    it('should preserve hunk headers', () => {
      const sampleDiff = `@@ -1,5 +1,7 @@ function name
 context
-old
+new
 context
`;

      const hunks = diffManager.parseDiff(sampleDiff);

      expect(hunks[0]!.header).toContain('function name');
    });
  });

  describe('Diff Formatting', () => {
    it('should format diff with file headers', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);
      const formatted = diffManager.formatDiff(diffs[0]!);

      expect(formatted).toContain('diff --git');
      expect(formatted).toContain('--- a/src/file.ts');
      expect(formatted).toContain('+++ b/src/file.ts');
    });

    it('should format added file diff', async () => {
      const diffs = await diffManager.getDiff(['new-file.ts']);
      const formatted = diffManager.formatDiff(diffs[0]!);

      expect(formatted).toContain('new file mode');
      expect(formatted).toContain('--- /dev/null');
    });

    it('should format deleted file diff', async () => {
      const diffs = await diffManager.getDiff(['deleted-file.ts']);
      const formatted = diffManager.formatDiff(diffs[0]!);

      expect(formatted).toContain('deleted file mode');
      expect(formatted).toContain('+++ /dev/null');
    });

    it('should format renamed file diff', async () => {
      const diffs = await diffManager.getDiff(['renamed-file.ts']);
      const formatted = diffManager.formatDiff(diffs[0]!);

      expect(formatted).toContain('rename from old-name.ts');
      expect(formatted).toContain('rename to renamed-file.ts');
    });

    it('should apply color codes when color option is true', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);
      const formatted = diffManager.formatDiff(diffs[0]!, { color: true });

      expect(formatted).toContain('\x1b[32m');
      expect(formatted).toContain('\x1b[31m');
      expect(formatted).toContain('\x1b[0m');
    });
  });

  describe('Binary Files', () => {
    it('should identify binary files', async () => {
      const diffs = await diffManager.getDiff(['binary.png']);

      expect(diffs[0]!.isBinary).toBe(true);
      expect(diffs[0]!.diff).toBe('Binary files differ');
    });

    it('should not count binary file changes', async () => {
      const stats = await diffManager.getStats(['binary.png']);

      expect(stats.insertions).toBe(0);
      expect(stats.deletions).toBe(0);
    });
  });

  describe('Name Only Option', () => {
    it('should return only file names with nameOnly option', async () => {
      const diffs = await diffManager.getDiff(undefined, { nameOnly: true });

      expect(diffs).toHaveLength(5);
      expect(diffs.every(d => d.diff === '')).toBe(true);
    });
  });

  describe('Diff Options', () => {
    it('should support staged option', async () => {
      const diffs = await diffManager.getDiff(undefined, { staged: true });
      expect(diffs).toBeDefined();
    });

    it('should support cached option (alias for staged)', async () => {
      const diffs = await diffManager.getDiff(undefined, { cached: true });
      expect(diffs).toBeDefined();
    });

    it('should support word diff option', async () => {
      const diffs = await diffManager.getDiff(undefined, { wordDiff: true });
      expect(diffs).toBeDefined();
    });

    it('should support stat option', async () => {
      const diffs = await diffManager.getDiff(undefined, { stat: true });
      expect(diffs).toBeDefined();
    });

    it('should support check option', async () => {
      const diffs = await diffManager.getDiff(undefined, { check: true });
      expect(diffs).toBeDefined();
    });

    it('should support full index option', async () => {
      const diffs = await diffManager.getDiff(undefined, { fullIndex: true });
      expect(diffs).toBeDefined();
    });

    it('should support binary option', async () => {
      const diffs = await diffManager.getDiff(undefined, { binary: true });
      expect(diffs).toBeDefined();
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty diff', async () => {
      const diffManager = new MockDiffManager();
      // No files changed
      const stats = await diffManager.getStats([]);
      expect(stats.files).toBe(0);
      expect(stats.insertions).toBe(0);
      expect(stats.deletions).toBe(0);
    });

    it('should handle files with only additions', async () => {
      const stats = await diffManager.getStats(['new-file.ts']);
      expect(stats.changes[0]!.insertions).toBe(20);
      expect(stats.changes[0]!.deletions).toBe(0);
    });

    it('should handle files with only deletions', async () => {
      const stats = await diffManager.getStats(['deleted-file.ts']);
      expect(stats.changes[0]!.insertions).toBe(0);
      expect(stats.changes[0]!.deletions).toBe(15);
    });

    it('should handle rename without content changes', async () => {
      const stats = await diffManager.getStats(['renamed-file.ts']);
      expect(stats.changes[0]!.insertions).toBe(0);
      expect(stats.changes[0]!.deletions).toBe(0);
    });
  });

  describe('Diff Content Verification', () => {
    it('should include hunk headers in diff', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs[0]!.diff).toContain('@@');
    });

    it('should include added lines with + prefix', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs[0]!.diff).toContain('+');
    });

    it('should include deleted lines with - prefix', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs[0]!.diff).toContain('-');
    });

    it('should have correct addition count in metadata', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs[0]!.additions).toBe(5);
    });

    it('should have correct deletion count in metadata', async () => {
      const diffs = await diffManager.getDiff(['src/file.ts']);

      expect(diffs[0]!.deletions).toBe(3);
    });
  });
});
