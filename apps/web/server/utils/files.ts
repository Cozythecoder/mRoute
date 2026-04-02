/**
 * Real File System Operations
 * Secure file operations restricted to workspace root
 */

import { promises as fs, constants as fsConstants } from 'node:fs';
import { join, resolve, relative, dirname, basename, extname, isAbsolute } from 'node:path';
import { execSync } from 'node:child_process';

// =============================================================================
// Configuration
// =============================================================================

const WORKSPACE_ROOT = process.cwd();
const BLOCKED_PATHS = [
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.claude',
];

const BLOCKED_EXTENSIONS = ['.exe', '.dll', '.so', '.dylib', '.bin'];

// File type icons mapping
export const FILE_ICONS: Record<string, string> = {
  // Code
  ts: 'typescript',
  tsx: 'react',
  js: 'javascript',
  jsx: 'react',
  py: 'python',
  rs: 'rust',
  go: 'go',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
  h: 'header',
  hpp: 'header',
  cs: 'csharp',
  php: 'php',
  rb: 'ruby',
  swift: 'swift',
  kt: 'kotlin',
  scala: 'scala',
  // Web
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'sass',
  sass: 'sass',
  less: 'less',
  vue: 'vue',
  svelte: 'svelte',
  // Data
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  xml: 'xml',
  csv: 'table',
  sql: 'database',
  // Config
  md: 'markdown',
  txt: 'text',
  env: 'config',
  gitignore: 'git',
  dockerfile: 'docker',
  // Media
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  svg: 'svg',
  webp: 'image',
  ico: 'image',
  pdf: 'pdf',
  mp4: 'video',
  mp3: 'audio',
  // Archives
  zip: 'archive',
  tar: 'archive',
  gz: 'archive',
  rar: 'archive',
  '7z': 'archive',
  // Other
  lock: 'lock',
  log: 'log',
};

// Monaco language mapping
export const MONACO_LANGUAGES: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  py: 'python',
  rs: 'rust',
  go: 'go',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
  h: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  rb: 'ruby',
  swift: 'swift',
  kt: 'kotlin',
  scala: 'scala',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  sass: 'scss',
  less: 'less',
  vue: 'html',
  svelte: 'html',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  xml: 'xml',
  sql: 'sql',
  md: 'markdown',
  txt: 'plaintext',
  env: 'plaintext',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  ps1: 'powershell',
  dockerfile: 'dockerfile',
};

// =============================================================================
// Types
// =============================================================================

export interface FileSystemNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size?: number;
  mtime?: Date;
  gitStatus?: GitFileStatus;
  children?: FileSystemNode[];
  icon?: string;
  language?: string;
  isBinary?: boolean;
}

export type GitFileStatus =
  | 'unmodified'
  | 'modified'
  | 'added'
  | 'deleted'
  | 'renamed'
  | 'copied'
  | 'unmerged'
  | 'untracked'
  | 'ignored'
  | 'conflicted';

export interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  files: Map<string, GitFileStatus>;
  staged: string[];
  unstaged: string[];
  untracked: string[];
}

export interface SearchResult {
  path: string;
  line: number;
  column: number;
  content: string;
  contextBefore: string[];
  contextAfter: string[];
}

export interface FileSearchResults {
  pattern: string;
  results: SearchResult[];
  total: number;
  truncated: boolean;
}

export class FileSystemError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'FileSystemError';
  }
}

// =============================================================================
// Security
// =============================================================================

function resolveSecurePath(userPath: string): string {
  // Normalize and resolve to absolute path
  const resolvedPath = isAbsolute(userPath)
    ? resolve(userPath)
    : resolve(WORKSPACE_ROOT, userPath);

  // Check path traversal
  const relativeToRoot = relative(WORKSPACE_ROOT, resolvedPath);
  if (relativeToRoot.startsWith('..') || isAbsolute(relativeToRoot)) {
    throw new FileSystemError('Path traversal detected', 'PATH_TRAVERSAL', { path: userPath });
  }

  // Check blocked paths
  const normalizedPath = resolvedPath.toLowerCase();
  for (const blocked of BLOCKED_PATHS) {
    if (normalizedPath.includes(`/${blocked}/`) || normalizedPath.endsWith(`/${blocked}`)) {
      throw new FileSystemError(`Access to path blocked: ${blocked}`, 'BLOCKED_PATH', { path: userPath });
    }
  }

  // Check blocked extensions
  const ext = extname(resolvedPath).toLowerCase();
  if (BLOCKED_EXTENSIONS.includes(ext)) {
    throw new FileSystemError(`File extension blocked: ${ext}`, 'BLOCKED_EXTENSION', { path: userPath });
  }

  return resolvedPath;
}

// =============================================================================
// Git Operations
// =============================================================================

export function getGitRoot(): string | null {
  try {
    return execSync('git rev-parse --show-toplevel', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    }).trim();
  } catch {
    return null;
  }
}

export function getCurrentBranch(): string {
  try {
    return execSync('git branch --show-current', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    }).trim();
  } catch {
    return 'main';
  }
}

export function getGitStatus(): GitStatus {
  const status: GitStatus = {
    branch: getCurrentBranch(),
    ahead: 0,
    behind: 0,
    files: new Map(),
    staged: [],
    unstaged: [],
    untracked: [],
  };

  try {
    // Get branch status
    const branchOutput = execSync('git rev-list --left-right --count HEAD...@{upstream}', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    }).trim();
    const [ahead, behind] = branchOutput.split(/\s+/).map(n => parseInt(n, 10) || 0);
    status.ahead = ahead;
    status.behind = behind;
  } catch {
    // No upstream
  }

  try {
    // Get file status
    const output = execSync('git status --porcelain', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    });

    const statusMap: Record<string, GitFileStatus> = {
      ' ': 'unmodified',
      M: 'modified',
      A: 'added',
      D: 'deleted',
      R: 'renamed',
      C: 'copied',
      U: 'unmerged',
      '?': 'untracked',
      '!': 'ignored',
    };

    for (const line of output.split('\n').filter(Boolean)) {
      const staged = line[0] || ' ';
      const unstaged = line[1] || ' ';
      const path = line.slice(3).trim();

      if (staged === '?') {
        status.untracked.push(path);
        status.files.set(path, 'untracked');
      } else if (staged !== ' ') {
        status.staged.push(path);
        status.files.set(path, statusMap[staged] || 'modified');
      } else if (unstaged !== ' ') {
        status.unstaged.push(path);
        status.files.set(path, statusMap[unstaged] || 'modified');
      }
    }
  } catch {
    // Not a git repo
  }

  return status;
}

export function stageFile(filePath: string): void {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    execSync(`git add "${resolvedPath}"`, {
      cwd: WORKSPACE_ROOT,
      stdio: 'pipe',
    });
  } catch (error) {
    throw new FileSystemError('Failed to stage file', 'GIT_STAGE_FAILED', { path: filePath, error });
  }
}

export function unstageFile(filePath: string): void {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    execSync(`git reset HEAD "${resolvedPath}"`, {
      cwd: WORKSPACE_ROOT,
      stdio: 'pipe',
    });
  } catch (error) {
    throw new FileSystemError('Failed to unstage file', 'GIT_UNSTAGE_FAILED', { path: filePath, error });
  }
}

export function commit(message: string): { hash: string; message: string } {
  try {
    execSync(`git commit -m "${message.replace(/"/g, '\\"')}"`, {
      cwd: WORKSPACE_ROOT,
      stdio: 'pipe',
    });

    const hash = execSync('git rev-parse HEAD', {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    }).trim();

    return { hash: hash.slice(0, 7), message };
  } catch (error) {
    throw new FileSystemError('Failed to commit', 'GIT_COMMIT_FAILED', { error });
  }
}

export function getFileGitStatus(filePath: string): GitFileStatus {
  try {
    const output = execSync(`git status --porcelain "${filePath}"`, {
      cwd: WORKSPACE_ROOT,
      encoding: 'utf-8',
      stdio: 'pipe',
    }).trim();

    if (!output) return 'unmodified';

    const staged = output[0] || ' ';
    const unstaged = output[1] || ' ';

    const statusMap: Record<string, GitFileStatus> = {
      M: 'modified',
      A: 'added',
      D: 'deleted',
      R: 'renamed',
      C: 'copied',
      U: 'unmerged',
      '?': 'untracked',
      '!': 'ignored',
    };

    return statusMap[staged] || statusMap[unstaged] || 'unmodified';
  } catch {
    return 'unmodified';
  }
}

// =============================================================================
// File System Operations
// =============================================================================

export async function listDirectory(dirPath = ''): Promise<FileSystemNode> {
  const resolvedPath = dirPath ? resolveSecurePath(dirPath) : WORKSPACE_ROOT;

  try {
    await fs.access(resolvedPath, fsConstants.R_OK);
  } catch {
    throw new FileSystemError('Directory not found or not readable', 'DIR_NOT_FOUND', { path: dirPath });
  }

  const stats = await fs.stat(resolvedPath);
  if (!stats.isDirectory()) {
    throw new FileSystemError('Path is not a directory', 'NOT_DIRECTORY', { path: dirPath });
  }

  const gitStatus = getGitStatus();

  async function buildNode(currentPath: string): Promise<FileSystemNode> {
    const name = basename(currentPath);
    const relativePath = relative(WORKSPACE_ROOT, currentPath) || '.';
    const stat = await fs.stat(currentPath);

    if (stat.isDirectory()) {
      const entries = await fs.readdir(currentPath, { withFileTypes: true });
      const children: FileSystemNode[] = [];

      for (const entry of entries) {
        // Skip hidden files and blocked paths
        if (entry.name.startsWith('.') && !['.gitignore', '.env', '.github'].includes(entry.name)) continue;
        if (BLOCKED_PATHS.includes(entry.name)) continue;

        const childPath = join(currentPath, entry.name);
        children.push(await buildNode(childPath));
      }

      return {
        name,
        path: relativePath,
        type: 'directory',
        mtime: stat.mtime,
        gitStatus: gitStatus.files.get(relativePath),
        children: children.sort((a, b) => {
          if (a.type === b.type) return a.name.localeCompare(b.name);
          return a.type === 'directory' ? -1 : 1;
        }),
        icon: 'folder',
      };
    } else {
      const ext = extname(name).slice(1).toLowerCase();
      const fileGitStatus = gitStatus.files.get(relativePath);

      return {
        name,
        path: relativePath,
        type: 'file',
        size: stat.size,
        mtime: stat.mtime,
        gitStatus: fileGitStatus,
        icon: FILE_ICONS[ext] || 'file',
        language: MONACO_LANGUAGES[ext],
      };
    }
  }

  return buildNode(resolvedPath);
}

export async function readFileContent(
  filePath: string,
  options?: { offset?: number; limit?: number; encoding?: BufferEncoding }
): Promise<{ content: string; isBinary: boolean; size: number; totalLines: number }> {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    await fs.access(resolvedPath, fsConstants.R_OK);
  } catch {
    throw new FileSystemError('File not found or not readable', 'FILE_NOT_FOUND', { path: filePath });
  }

  const stats = await fs.stat(resolvedPath);
  if (stats.isDirectory()) {
    throw new FileSystemError('Path is a directory', 'IS_DIRECTORY', { path: filePath });
  }

  // Check if binary
  const buffer = await fs.readFile(resolvedPath);
  let isBinary = false;
  for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
    if (buffer[i] === 0) {
      isBinary = true;
      break;
    }
  }

  if (isBinary) {
    return {
      content: buffer.toString('base64'),
      isBinary: true,
      size: stats.size,
      totalLines: 0,
    };
  }

  const encoding = options?.encoding || 'utf-8';
  const content = buffer.toString(encoding);
  const lines = content.split('\n');

  const offset = options?.offset || 1;
  const limit = options?.limit || lines.length;

  const startLine = Math.max(1, offset);
  const endLine = Math.min(lines.length, offset + limit - 1);

  const selectedLines = lines.slice(startLine - 1, endLine);

  return {
    content: selectedLines.join('\n'),
    isBinary: false,
    size: stats.size,
    totalLines: lines.length,
  };
}

export async function writeFileContent(
  filePath: string,
  content: string,
  options?: { encoding?: BufferEncoding; createBackup?: boolean }
): Promise<void> {
  const resolvedPath = resolveSecurePath(filePath);

  // Ensure parent directory exists
  await fs.mkdir(dirname(resolvedPath), { recursive: true });

  // Create backup if file exists and requested
  if (options?.createBackup) {
    try {
      await fs.access(resolvedPath);
      const backupPath = `${resolvedPath}.backup.${Date.now()}`;
      await fs.copyFile(resolvedPath, backupPath);
    } catch {
      // File doesn't exist, no backup needed
    }
  }

  const encoding = options?.encoding || 'utf-8';
  await fs.writeFile(resolvedPath, content, { encoding });
}

export async function createFile(filePath: string, content = ''): Promise<void> {
  const resolvedPath = resolveSecurePath(filePath);

  try {
    await fs.access(resolvedPath);
    throw new FileSystemError('File already exists', 'FILE_EXISTS', { path: filePath });
  } catch (error) {
    if ((error as FileSystemError).code === 'FILE_EXISTS') throw error;
    // File doesn't exist, proceed with creation
  }

  await fs.mkdir(dirname(resolvedPath), { recursive: true });
  await fs.writeFile(resolvedPath, content, 'utf-8');
}

export async function createDirectory(dirPath: string): Promise<void> {
  const resolvedPath = resolveSecurePath(dirPath);

  try {
    await fs.access(resolvedPath);
    throw new FileSystemError('Directory already exists', 'DIR_EXISTS', { path: dirPath });
  } catch (error) {
    if ((error as FileSystemError).code === 'DIR_EXISTS') throw error;
    // Directory doesn't exist, proceed with creation
  }

  await fs.mkdir(resolvedPath, { recursive: true });
}

export async function deleteItem(itemPath: string, recursive = false): Promise<void> {
  const resolvedPath = resolveSecurePath(itemPath);

  try {
    const stats = await fs.stat(resolvedPath);

    if (stats.isDirectory()) {
      if (recursive) {
        await fs.rm(resolvedPath, { recursive: true });
      } else {
        // Check if empty
        const entries = await fs.readdir(resolvedPath);
        if (entries.length > 0) {
          throw new FileSystemError('Directory not empty', 'DIR_NOT_EMPTY', { path: itemPath });
        }
        await fs.rmdir(resolvedPath);
      }
    } else {
      await fs.unlink(resolvedPath);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new FileSystemError('File or directory not found', 'NOT_FOUND', { path: itemPath });
    }
    throw error;
  }
}

export async function renameItem(oldPath: string, newPath: string): Promise<void> {
  const resolvedOldPath = resolveSecurePath(oldPath);
  const resolvedNewPath = resolveSecurePath(newPath);

  try {
    await fs.rename(resolvedOldPath, resolvedNewPath);
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError.code === 'ENOENT') {
      throw new FileSystemError('Source not found', 'NOT_FOUND', { path: oldPath });
    }
    if (nodeError.code === 'EEXIST') {
      throw new FileSystemError('Destination already exists', 'ALREADY_EXISTS', { path: newPath });
    }
    throw error;
  }
}

export async function copyItem(sourcePath: string, destPath: string): Promise<void> {
  const resolvedSourcePath = resolveSecurePath(sourcePath);
  const resolvedDestPath = resolveSecurePath(destPath);

  try {
    await fs.mkdir(dirname(resolvedDestPath), { recursive: true });
    await fs.copyFile(resolvedSourcePath, resolvedDestPath);
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError.code === 'ENOENT') {
      throw new FileSystemError('Source not found', 'NOT_FOUND', { path: sourcePath });
    }
    if (nodeError.code === 'EISDIR') {
      throw new FileSystemError('Cannot copy directory (use recursive copy)', 'IS_DIRECTORY', { path: sourcePath });
    }
    throw error;
  }
}

export async function moveItem(sourcePath: string, destPath: string): Promise<void> {
  await renameItem(sourcePath, destPath);
}

// =============================================================================
// Search Operations
// =============================================================================

export async function searchInFiles(
  pattern: string,
  options?: {
    path?: string;
    glob?: string;
    caseSensitive?: boolean;
    wholeWord?: boolean;
    context?: number;
  }
): Promise<FileSearchResults> {
  const { glob: globModule } = await import('glob');

  const rootPath = options?.path ? resolveSecurePath(options.path) : WORKSPACE_ROOT;
  const globPattern = options?.glob || '**/*';
  const context = options?.context ?? 2;

  // Build regex
  let flags = options?.caseSensitive ? 'g' : 'gi';
  let regexPattern = pattern;
  if (options?.wholeWord) {
    regexPattern = `\\b${pattern}\\b`;
  }

  const regex = new RegExp(regexPattern, flags);

  const results: SearchResult[] = [];
  let total = 0;
  const maxResults = 1000;

  // Find files to search
  const files = await globModule(globPattern, {
    cwd: rootPath,
    ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**', '**/.next/**', '**/.nuxt/**'],
    absolute: true,
    nodir: true,
    dot: true,
  });

  for (const filePath of files) {
    if (total >= maxResults) break;

    try {
      const stats = await fs.stat(filePath);
      if (stats.size > 10 * 1024 * 1024) continue; // Skip files > 10MB

      // Skip binary files
      const buffer = await fs.readFile(filePath);
      let isBinary = false;
      for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
        if (buffer[i] === 0) {
          isBinary = true;
          break;
        }
      }
      if (isBinary) continue;

      const content = buffer.toString('utf-8');
      const lines = content.split('\n');
      const relativePath = relative(WORKSPACE_ROOT, filePath);

      for (let i = 0; i < lines.length; i++) {
        regex.lastIndex = 0;
        const line = lines[i]!;
        const match = regex.exec(line);

        if (match) {
          total++;

          if (results.length < maxResults) {
            const contextBefore = lines.slice(Math.max(0, i - context), i);
            const contextAfter = lines.slice(i + 1, Math.min(lines.length, i + 1 + context));

            results.push({
              path: relativePath,
              line: i + 1,
              column: match.index + 1,
              content: line,
              contextBefore,
              contextAfter,
            });
          }
        }
      }
    } catch {
      // Skip files that can't be read
      continue;
    }
  }

  return {
    pattern,
    results,
    total,
    truncated: total > maxResults,
  };
}

export async function replaceInFiles(
  searchPattern: string,
  replacePattern: string,
  options?: {
    path?: string;
    glob?: string;
    caseSensitive?: boolean;
  }
): Promise<{ replaced: number; files: string[] }> {
  const { glob: globModule } = await import('glob');

  const rootPath = options?.path ? resolveSecurePath(options.path) : WORKSPACE_ROOT;
  const globPattern = options?.glob || '**/*';

  const flags = options?.caseSensitive ? 'g' : 'gi';
  const regex = new RegExp(searchPattern, flags);

  const modifiedFiles: string[] = [];
  let totalReplaced = 0;

  const files = await globModule(globPattern, {
    cwd: rootPath,
    ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
    absolute: true,
    nodir: true,
    dot: true,
  });

  for (const filePath of files) {
    try {
      const stats = await fs.stat(filePath);
      if (stats.size > 10 * 1024 * 1024) continue;

      // Skip binary files
      const buffer = await fs.readFile(filePath);
      let isBinary = false;
      for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
        if (buffer[i] === 0) {
          isBinary = true;
          break;
        }
      }
      if (isBinary) continue;

      let content = buffer.toString('utf-8');
      const originalContent = content;

      content = content.replace(regex, replacePattern);

      if (content !== originalContent) {
        await fs.writeFile(filePath, content, 'utf-8');
        modifiedFiles.push(relative(WORKSPACE_ROOT, filePath));
        totalReplaced += (originalContent.match(regex) || []).length;
      }
    } catch {
      continue;
    }
  }

  return {
    replaced: totalReplaced,
    files: modifiedFiles,
  };
}

// =============================================================================
// File Metadata
// =============================================================================

export async function getFileInfo(filePath: string): Promise<{
  path: string;
  name: string;
  exists: boolean;
  isDirectory: boolean;
  isFile: boolean;
  size: number;
  mtime: Date;
  gitStatus?: GitFileStatus;
  icon?: string;
  language?: string;
  isBinary?: boolean;
}> {
  const resolvedPath = resolveSecurePath(filePath);
  const name = basename(filePath);
  const ext = extname(name).slice(1).toLowerCase();

  try {
    const stats = await fs.stat(resolvedPath);
    const gitStatus = getFileGitStatus(filePath);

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
      name,
      exists: true,
      isDirectory: stats.isDirectory(),
      isFile: stats.isFile(),
      size: stats.size,
      mtime: stats.mtime,
      gitStatus,
      icon: stats.isDirectory() ? 'folder' : FILE_ICONS[ext] || 'file',
      language: MONACO_LANGUAGES[ext],
      isBinary,
    };
  } catch {
    return {
      path: filePath,
      name,
      exists: false,
      isDirectory: false,
      isFile: false,
      size: 0,
      mtime: new Date(0),
    };
  }
}

// =============================================================================
// Utility Functions
// =============================================================================

export function getIconForFile(fileName: string): string {
  const ext = extname(fileName).slice(1).toLowerCase();
  return FILE_ICONS[ext] || 'file';
}

export function getLanguageForFile(fileName: string): string | undefined {
  const ext = extname(fileName).slice(1).toLowerCase();
  return MONACO_LANGUAGES[ext];
}

export function isTextFile(fileName: string): boolean {
  const binaryExts = ['exe', 'dll', 'so', 'dylib', 'bin', 'png', 'jpg', 'jpeg', 'gif', 'pdf', 'zip', 'tar', 'gz'];
  const ext = extname(fileName).slice(1).toLowerCase();
  return !binaryExts.includes(ext);
}
