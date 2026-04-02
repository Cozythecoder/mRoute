/**
 * File Service - Core file operations with security and git tracking
 */

import { promises as fs, constants as fsConstants } from 'node:fs';
import { join, resolve, relative, dirname, basename, extname, isAbsolute } from 'node:path';
import { execSync } from 'node:child_process';
import { glob } from 'glob';
import { globStream } from 'glob';
import type { GlobOptions } from 'glob';

// =============================================================================
// Types
// =============================================================================

export interface FileReadOptions {
  path: string;
  offset?: number;
  limit?: number;
  encoding?: BufferEncoding;
}

export interface FileReadResult {
  path: string;
  content: string;
  isTruncated: boolean;
  totalLines: number;
  startLine: number;
  endLine: number;
  encoding: string;
  size: number;
  mtime: Date;
}

export interface FileEditOptions {
  path: string;
  oldString: string;
  newString: string;
  replaceAll?: boolean;
  requireApproval?: boolean;
}

export interface FileWriteOptions {
  path: string;
  content: string;
  encoding?: BufferEncoding;
  requireApproval?: boolean;
  backup?: boolean;
}

export interface FileDiffResult {
  path: string;
  originalContent: string;
  newContent: string;
  diff: string;
  isNewFile: boolean;
  changes: number;
  additions: number;
  deletions: number;
}

export interface GlobResult {
  pattern: string;
  matches: string[];
  total: number;
  truncated: boolean;
}

export interface GrepMatch {
  path: string;
  line: number;
  column: number;
  content: string;
  contextBefore: string[];
  contextAfter: string[];
}

export interface GrepResult {
  pattern: string;
  matches: GrepMatch[];
  total: number;
  truncated: boolean;
  filesSearched: number;
}

export interface ApprovalRequest {
  id: string;
  type: 'edit' | 'write' | 'delete';
  path: string;
  diff?: string;
  preview?: string;
  timestamp: Date;
  approved?: boolean;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size?: number;
  mtime?: Date;
  children?: FileTreeNode[];
}

// =============================================================================
// Configuration
// =============================================================================

export interface FileServiceConfig {
  rootPath: string;
  maxFileSize: number;
  maxLines: number;
  maxGlobResults: number;
  maxGrepResults: number;
  requireApproval: boolean;
  gitTrackEdits: boolean;
  allowedExtensions?: string[];
  blockedExtensions?: string[];
  blockedPaths?: string[];
}

const defaultConfig: FileServiceConfig = {
  rootPath: process.cwd(),
  maxFileSize: 10 * 1024 * 1024, // 10MB
  maxLines: 10000,
  maxGlobResults: 1000,
  maxGrepResults: 1000,
  requireApproval: true,
  gitTrackEdits: true,
  blockedExtensions: ['.exe', '.dll', '.so', '.dylib', '.bin'],
  blockedPaths: ['node_modules', '.git', '.svn', '.hg', 'dist', 'build', '.next', '.nuxt'],
};

let config: FileServiceConfig = { ...defaultConfig };
const approvalStore = new Map<string, ApprovalRequest>();

// =============================================================================
// Configuration Management
// =============================================================================

export function configureFileService(newConfig: Partial<FileServiceConfig>): void {
  config = { ...config, ...newConfig };
}

export function getFileServiceConfig(): FileServiceConfig {
  return { ...config };
}

// =============================================================================
// Security Utilities
// =============================================================================

function resolveSecurePath(userPath: string): string {
  // Resolve to absolute path
  const resolvedPath = isAbsolute(userPath)
    ? resolve(userPath)
    : resolve(config.rootPath, userPath);

  // Check path traversal
  const relativeToRoot = relative(config.rootPath, resolvedPath);
  if (relativeToRoot.startsWith('..') || isAbsolute(relativeToRoot)) {
    throw new FileOperationError('Path traversal detected', 'PATH_TRAVERSAL', { path: userPath });
  }

  // Check blocked paths
  const normalizedPath = resolvedPath.toLowerCase();
  for (const blocked of config.blockedPaths || []) {
    if (normalizedPath.includes(blocked.toLowerCase())) {
      throw new FileOperationError(`Access to path blocked: ${blocked}`, 'BLOCKED_PATH', { path: userPath });
    }
  }

  // Check blocked extensions
  const ext = extname(resolvedPath).toLowerCase();
  if (config.blockedExtensions?.includes(ext)) {
    throw new FileOperationError(`File extension blocked: ${ext}`, 'BLOCKED_EXTENSION', { path: userPath });
  }

  return resolvedPath;
}

export class FileOperationError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'FileOperationError';
  }
}

// =============================================================================
// File Reading
// =============================================================================

export async function readFile(options: FileReadOptions): Promise<FileReadResult> {
  const resolvedPath = resolveSecurePath(options.path);

  // Check file exists and is readable
  try {
    await fs.access(resolvedPath, fsConstants.R_OK);
  } catch {
    throw new FileOperationError('File not found or not readable', 'FILE_NOT_FOUND', { path: options.path });
  }

  const stats = await fs.stat(resolvedPath);

  if (stats.isDirectory()) {
    throw new FileOperationError('Path is a directory, not a file', 'IS_DIRECTORY', { path: options.path });
  }

  if (stats.size > config.maxFileSize) {
    throw new FileOperationError(
      `File too large (${stats.size} bytes, max ${config.maxFileSize})`,
      'FILE_TOO_LARGE',
      { path: options.path, size: stats.size, maxSize: config.maxFileSize }
    );
  }

  const encoding = options.encoding || 'utf-8';
  const content = await fs.readFile(resolvedPath, { encoding });
  const lines = content.split('\n');

  const offset = options.offset || 1;
  const limit = options.limit || lines.length;

  const startLine = Math.max(1, offset);
  const endLine = Math.min(lines.length, offset + limit - 1);

  const selectedLines = lines.slice(startLine - 1, endLine);
  const truncatedContent = selectedLines.join('\n');

  return {
    path: options.path,
    content: truncatedContent,
    isTruncated: lines.length > limit || startLine > 1,
    totalLines: lines.length,
    startLine,
    endLine,
    encoding,
    size: stats.size,
    mtime: stats.mtime,
  };
}

export async function readBinaryFile(filePath: string): Promise<Buffer> {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    await fs.access(resolvedPath, fsConstants.R_OK);
  } catch {
    throw new FileOperationError('File not found or not readable', 'FILE_NOT_FOUND', { path: filePath });
  }

  const stats = await fs.stat(resolvedPath);

  if (stats.size > config.maxFileSize) {
    throw new FileOperationError('File too large', 'FILE_TOO_LARGE', { path: filePath, size: stats.size });
  }

  return fs.readFile(resolvedPath);
}

// =============================================================================
// File Editing with Git Tracking
// =============================================================================

export async function generateDiff(options: FileEditOptions): Promise<FileDiffResult> {
  const resolvedPath = resolveSecurePath(options.path);

  let originalContent: string;
  let isNewFile = false;

  try {
    originalContent = await fs.readFile(resolvedPath, 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      originalContent = '';
      isNewFile = true;
    } else {
      throw error;
    }
  }

  // Perform replacement
  let newContent: string;
  if (isNewFile) {
    newContent = options.newString;
  } else if (options.replaceAll) {
    newContent = originalContent.replaceAll(options.oldString, options.newString);
  } else {
    newContent = originalContent.replace(options.oldString, options.newString);
    // Only replace first occurrence
  }

  // Generate unified diff
  const diff = generateUnifiedDiff(options.path, originalContent, newContent);

  // Count changes
  const originalLines = originalContent.split('\n');
  const newLines = newContent.split('\n');
  const changes = countChanges(originalLines, newLines);

  return {
    path: options.path,
    originalContent,
    newContent,
    diff,
    isNewFile,
    changes: changes.additions + changes.deletions,
    additions: changes.additions,
    deletions: changes.deletions,
  };
}

function generateUnifiedDiff(filePath: string, oldContent: string, newContent: string): string {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');

  const timestamp = new Date().toISOString();
  let diff = `--- a/${filePath}\t${timestamp}\n`;
  diff += `+++ b/${filePath}\t${timestamp}\n`;

  // Simple LCS-based diff (simplified for brevity)
  // In production, consider using a proper diff library
  const hunks = computeDiffHunks(oldLines, newLines);

  for (const hunk of hunks) {
    diff += `@@ -${hunk.oldStart},${hunk.oldLength} +${hunk.newStart},${hunk.newLength} @@\n`;
    for (const line of hunk.lines) {
      diff += `${line.type}${line.content}\n`;
    }
  }

  return diff;
}

interface DiffHunk {
  oldStart: number;
  oldLength: number;
  newStart: number;
  newLength: number;
  lines: { type: ' ' | '-' | '+'; content: string }[];
}

function computeDiffHunks(oldLines: string[], newLines: string[]): DiffHunk[] {
  // Simplified diff - in production use a proper algorithm
  const hunks: DiffHunk[] = [];

  if (oldLines.length === 0 && newLines.length === 0) {
    return hunks;
  }

  // Find differences
  let i = 0, j = 0;
  const hunkLines: DiffHunk['lines'] = [];

  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      hunkLines.push({ type: ' ', content: oldLines[i]! });
      i++;
      j++;
    } else if (i < oldLines.length) {
      hunkLines.push({ type: '-', content: oldLines[i]! });
      i++;
    } else if (j < newLines.length) {
      hunkLines.push({ type: '+', content: newLines[j]! });
      j++;
    }
  }

  if (hunkLines.length > 0) {
    hunks.push({
      oldStart: 1,
      oldLength: oldLines.length,
      newStart: 1,
      newLength: newLines.length,
      lines: hunkLines,
    });
  }

  return hunks;
}

function countChanges(oldLines: string[], newLines: string[]): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;

  // Simple count (can be improved with proper diff algorithm)
  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen; i++) {
    if (i >= oldLines.length) {
      additions++;
    } else if (i >= newLines.length) {
      deletions++;
    } else if (oldLines[i] !== newLines[i]) {
      additions++;
      deletions++;
    }
  }

  return { additions, deletions };
}

// =============================================================================
// Approval Workflow
// =============================================================================

export async function requestApproval(diff: FileDiffResult): Promise<ApprovalRequest> {
  const id = `approval-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

  const request: ApprovalRequest = {
    id,
    type: diff.isNewFile ? 'write' : 'edit',
    path: diff.path,
    diff: diff.diff,
    preview: diff.newContent.slice(0, 500),
    timestamp: new Date(),
    approved: undefined,
  };

  approvalStore.set(id, request);

  return request;
}

export function getApprovalRequest(id: string): ApprovalRequest | undefined {
  return approvalStore.get(id);
}

export function approveRequest(id: string): boolean {
  const request = approvalStore.get(id);
  if (!request) return false;

  request.approved = true;
  return true;
}

export function rejectRequest(id: string): boolean {
  const request = approvalStore.get(id);
  if (!request) return false;

  request.approved = false;
  return true;
}

export function listPendingApprovals(): ApprovalRequest[] {
  return Array.from(approvalStore.values()).filter(r => r.approved === undefined);
}

// =============================================================================
// File Write
// =============================================================================

export async function writeFile(options: FileWriteOptions & { approvalId?: string }): Promise<void> {
  const resolvedPath = resolveSecurePath(options.path);

  // Check approval if required
  if (config.requireApproval && options.requireApproval !== false) {
    if (!options.approvalId) {
      throw new FileOperationError('Approval required for file write', 'APPROVAL_REQUIRED', { path: options.path });
    }

    const approval = approvalStore.get(options.approvalId);
    if (!approval || approval.approved !== true) {
      throw new FileOperationError('Approval not granted or invalid', 'APPROVAL_DENIED', { path: options.path });
    }
  }

  // Create backup if requested
  if (options.backup) {
    try {
      const backupPath = `${resolvedPath}.backup.${Date.now()}`;
      await fs.copyFile(resolvedPath, backupPath);
    } catch {
      // File doesn't exist yet, no backup needed
    }
  }

  // Ensure directory exists
  await fs.mkdir(dirname(resolvedPath), { recursive: true });

  // Write file
  await fs.writeFile(resolvedPath, options.content, { encoding: options.encoding || 'utf-8' });
}

export async function applyEdit(options: FileEditOptions & { approvalId?: string }): Promise<void> {
  const diff = await generateDiff(options);

  // Check approval if required
  if (config.requireApproval && options.requireApproval !== false) {
    if (!options.approvalId) {
      throw new FileOperationError('Approval required for file edit', 'APPROVAL_REQUIRED', { path: options.path });
    }

    const approval = approvalStore.get(options.approvalId);
    if (!approval || approval.approved !== true) {
      throw new FileOperationError('Approval not granted or invalid', 'APPROVAL_DENIED', { path: options.path });
    }
  }

  const resolvedPath = resolveSecurePath(options.path);

  // Ensure directory exists
  await fs.mkdir(dirname(resolvedPath), { recursive: true });

  // Apply the edit
  await fs.writeFile(resolvedPath, diff.newContent, 'utf-8');
}

// =============================================================================
// Git Operations
// =============================================================================

export function getGitRoot(): string | null {
  try {
    return execSync('git rev-parse --show-toplevel', {
      cwd: config.rootPath,
      encoding: 'utf-8',
    }).trim();
  } catch {
    return null;
  }
}

export function isGitTracked(filePath: string): boolean {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    execSync(`git ls-files --error-unmatch "${resolvedPath}"`, {
      cwd: config.rootPath,
      stdio: 'pipe',
    });
    return true;
  } catch {
    return false;
  }
}

export function stageFile(filePath: string): void {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    execSync(`git add "${resolvedPath}"`, {
      cwd: config.rootPath,
      stdio: 'pipe',
    });
  } catch (error) {
    throw new FileOperationError('Failed to stage file', 'GIT_STAGE_FAILED', { path: filePath, error });
  }
}

export function getFileGitHistory(filePath: string, limit = 10): Array<{ hash: string; message: string; date: string; author: string }> {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    const output = execSync(
      `git log -${limit} --format="%H|%s|%ai|%an" -- "${resolvedPath}"`,
      {
        cwd: config.rootPath,
        encoding: 'utf-8',
        stdio: 'pipe',
      }
    );

    return output.trim().split('\n').filter(Boolean).map(line => {
      const [hash, message, date, author] = line.split('|');
      return { hash: hash || '', message: message || '', date: date || '', author: author || '' };
    });
  } catch {
    return [];
  }
}

// =============================================================================
// Glob Search
// =============================================================================

export async function searchGlob(pattern: string, options?: { cwd?: string; ignore?: string[] }): Promise<GlobResult> {
  const cwd = options?.cwd || config.rootPath;

  const globOptions: GlobOptions = {
    cwd,
    ignore: [
      '**/node_modules/**',
      '**/.git/**',
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/.nuxt/**',
      ...(options?.ignore || []),
    ],
    absolute: false,
    dot: true,
  };

  const matches = await glob(pattern, globOptions);
  const truncated = matches.length > config.maxGlobResults;

  return {
    pattern,
    matches: matches.slice(0, config.maxGlobResults).map(String),
    total: matches.length,
    truncated,
  };
}

// =============================================================================
// Grep Search
// =============================================================================

export async function searchGrep(
  pattern: string,
  options?: {
    path?: string;
    glob?: string;
    context?: number;
    offset?: number;
    limit?: number;
  }
): Promise<GrepResult> {
  const rootPath = options?.path || config.rootPath;
  const context = options?.context || 2;
  const offset = options?.offset || 0;
  const limit = options?.limit || 100;

  const matches: GrepMatch[] = [];
  let filesSearched = 0;

  // Use glob to find files to search
  const globPattern = options?.glob || '**/*';
  const files = await glob(globPattern, {
    cwd: rootPath,
    ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
    absolute: true,
    nodir: true,
    dot: true,
  });

  const regex = new RegExp(pattern, 'g');

  for (const filePath of files) {
    if (filesSearched >= config.maxGrepResults * 2) break;

    try {
      const stats = await fs.stat(filePath);
      if (stats.size > config.maxFileSize) continue;

      const content = await fs.readFile(filePath, 'utf-8');
      filesSearched++;

      const lines = content.split('\n');
      const relativePath = relative(config.rootPath, filePath);

      for (let i = 0; i < lines.length; i++) {
        regex.lastIndex = 0;
        const line = lines[i]!;
        const match = regex.exec(line);

        if (match) {
          const contextBefore = lines.slice(Math.max(0, i - context), i);
          const contextAfter = lines.slice(i + 1, Math.min(lines.length, i + 1 + context));

          matches.push({
            path: relativePath,
            line: i + 1,
            column: match.index + 1,
            content: line,
            contextBefore,
            contextAfter,
          });

          if (matches.length >= offset + limit) break;
        }
      }

      if (matches.length >= offset + limit) break;
    } catch {
      // Skip files that can't be read
      continue;
    }
  }

  const paginatedMatches = matches.slice(offset, offset + limit);
  const truncated = matches.length > offset + limit;

  return {
    pattern,
    matches: paginatedMatches,
    total: matches.length,
    truncated,
    filesSearched,
  };
}

// =============================================================================
// File Tree
// =============================================================================

export async function getFileTree(dirPath = '', depth = 3): Promise<FileTreeNode> {
  const resolvedPath = dirPath ? resolveSecurePath(dirPath) : config.rootPath;

  async function buildTree(currentPath: string, currentDepth: number): Promise<FileTreeNode> {
    const stats = await fs.stat(currentPath);
    const name = basename(currentPath);

    if (stats.isDirectory()) {
      if (currentDepth <= 0) {
        return {
          name,
          path: relative(config.rootPath, currentPath) || '.',
          type: 'directory',
          mtime: stats.mtime,
          children: [],
        };
      }

      const entries = await fs.readdir(currentPath, { withFileTypes: true });
      const children: FileTreeNode[] = [];

      for (const entry of entries) {
        if (entry.name.startsWith('.') && entry.name !== '.gitignore') continue;
        if (['node_modules', '.git', 'dist', 'build', '.next', '.nuxt'].includes(entry.name)) continue;

        const childPath = join(currentPath, entry.name);
        children.push(await buildTree(childPath, currentDepth - 1));
      }

      return {
        name,
        path: relative(config.rootPath, currentPath) || '.',
        type: 'directory',
        mtime: stats.mtime,
        children: children.sort((a, b) => {
          if (a.type === b.type) return a.name.localeCompare(b.name);
          return a.type === 'directory' ? -1 : 1;
        }),
      };
    } else {
      return {
        name,
        path: relative(config.rootPath, currentPath),
        type: 'file',
        size: stats.size,
        mtime: stats.mtime,
      };
    }
  }

  return buildTree(resolvedPath, depth);
}

// =============================================================================
// Special File Types
// =============================================================================

export function isImageFile(filePath: string): boolean {
  const ext = extname(filePath).toLowerCase();
  return ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico'].includes(ext);
}

export function isPDFFile(filePath: string): boolean {
  return extname(filePath).toLowerCase() === '.pdf';
}

export function isNotebookFile(filePath: string): boolean {
  return extname(filePath).toLowerCase() === '.ipynb';
}

export async function readNotebook(filePath: string): Promise<unknown> {
  const resolvedPath = resolveSecurePath(filePath);
  const content = await fs.readFile(resolvedPath, 'utf-8');
  return JSON.parse(content);
}

export async function writeNotebook(filePath: string, content: unknown): Promise<void> {
  const resolvedPath = resolveSecurePath(filePath);
  await fs.mkdir(dirname(resolvedPath), { recursive: true });
  await fs.writeFile(resolvedPath, JSON.stringify(content, null, 2), 'utf-8');
}

// =============================================================================
// Stats and Info
// =============================================================================

export async function getFileStats(filePath: string): Promise<{
  path: string;
  exists: boolean;
  isDirectory: boolean;
  isFile: boolean;
  size: number;
  mtime: Date;
  gitTracked: boolean;
  isBinary: boolean;
}> {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    const stats = await fs.stat(resolvedPath);
    const gitTracked = isGitTracked(filePath);

    // Simple binary detection
    let isBinary = false;
    if (stats.isFile()) {
      const buffer = await fs.readFile(resolvedPath);
      for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
        if (buffer[i] === 0) {
          isBinary = true;
          break;
        }
      }
    }

    return {
      path: filePath,
      exists: true,
      isDirectory: stats.isDirectory(),
      isFile: stats.isFile(),
      size: stats.size,
      mtime: stats.mtime,
      gitTracked,
      isBinary,
    };
  } catch {
    return {
      path: filePath,
      exists: false,
      isDirectory: false,
      isFile: false,
      size: 0,
      mtime: new Date(0),
      gitTracked: false,
      isBinary: false,
    };
  }
}
