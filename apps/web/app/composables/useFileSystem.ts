/**
 * File System Composable - Real file operations
 */

import { ref, computed } from 'vue';

// Types
export interface FileSystemNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size?: number;
  mtime?: string;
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
  files: { path: string; status: GitFileStatus }[];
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

export interface OpenFile {
  path: string;
  name: string;
  content: string;
  language?: string;
  isDirty: boolean;
  originalContent: string;
  gitStatus?: GitFileStatus;
}

// State
const currentDirectory = ref<string>('');
const directoryTree = ref<FileSystemNode | null>(null);
const gitStatus = ref<GitStatus | null>(null);
const openFiles = ref<OpenFile[]>([]);
const activeFilePath = ref<string>('');
const isLoading = ref(false);
const error = ref<string | null>(null);

// Computed
export const activeFile = computed(() => {
  return openFiles.value.find(f => f.path === activeFilePath.value) || null;
});

export const modifiedFiles = computed(() => {
  return openFiles.value.filter(f => f.isDirty);
});

export function useFileSystem() {
  // Directory operations
  async function listDirectory(path: string = ''): Promise<FileSystemNode | null> {
    isLoading.value = true;
    error.value = null;

    try {
      const response = await $fetch<{ success: boolean; data: FileSystemNode }>('/api/files', {
        query: { path },
      });

      if (response.success) {
        directoryTree.value = response.data;
        currentDirectory.value = path;
        return response.data;
      }
      return null;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to list directory';
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  // File operations
  async function readFile(path: string): Promise<{ content: string; language?: string; isBinary: boolean }> {
    try {
      const response = await $fetch<{
        success: boolean
        data: { content: string; language?: string; isBinary: boolean }
      }>('/api/files/content', {
        query: { path },
      });

      if (response.success) {
        return {
          content: response.data.content,
          language: response.data.language,
          isBinary: response.data.isBinary,
        };
      }
      throw new Error('Failed to read file');
    } catch (err) {
      throw err;
    }
  }

  async function saveFile(path: string, content: string, createBackup = false): Promise<void> {
    try {
      await $fetch('/api/files/save', {
        method: 'POST',
        body: {
          path,
          content,
          createBackup,
        },
      });

      // Update open file state
      const openFile = openFiles.value.find(f => f.path === path);
      if (openFile) {
        openFile.originalContent = content;
        openFile.isDirty = false;
      }
    } catch (err) {
      throw err;
    }
  }

  async function createItem(path: string, type: 'file' | 'directory', content = ''): Promise<void> {
    try {
      await $fetch('/api/files/create', {
        method: 'POST',
        body: {
          path,
          type,
          content,
        },
      });

      // Refresh current directory
      await listDirectory(currentDirectory.value);
    } catch (err) {
      throw err;
    }
  }

  async function deleteItem(path: string, recursive = false): Promise<void> {
    try {
      const response = await fetch(`/api/files?${new URLSearchParams({
        path,
        ...(recursive ? { recursive: 'true' } : {}),
      })}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error('Failed to delete item')
      }

      // Close file if open
      closeFile(path);

      // Refresh current directory
      await listDirectory(currentDirectory.value);
    } catch (err) {
      throw err;
    }
  }

  async function renameItem(oldPath: string, newPath: string): Promise<void> {
    try {
      await $fetch('/api/files/rename', {
        method: 'POST',
        body: {
          oldPath,
          newPath,
        },
      });

      // Update open file if renamed
      const openFile = openFiles.value.find(f => f.path === oldPath);
      if (openFile) {
        openFile.path = newPath;
        openFile.name = newPath.split('/').pop() || newPath;
        if (activeFilePath.value === oldPath) {
          activeFilePath.value = newPath;
        }
      }

      // Refresh current directory
      await listDirectory(currentDirectory.value);
    } catch (err) {
      throw err;
    }
  }

  // Open file management
  async function openFile(path: string): Promise<void> {
    // Check if already open
    const existing = openFiles.value.find(f => f.path === path);
    if (existing) {
      activeFilePath.value = path;
      return;
    }

    try {
      const fileInfo = await readFile(path);

      // Skip binary files
      if (fileInfo.isBinary) {
        throw new Error('Cannot open binary files in editor');
      }

      const newFile: OpenFile = {
        path,
        name: path.split('/').pop() || path,
        content: fileInfo.content,
        language: fileInfo.language,
        isDirty: false,
        originalContent: fileInfo.content,
      };

      openFiles.value.push(newFile);
      activeFilePath.value = path;
    } catch (err) {
      throw err;
    }
  }

  function closeFile(path: string): void {
    const index = openFiles.value.findIndex(f => f.path === path);
    if (index > -1) {
      const file = openFiles.value[index];

      // Warn if unsaved changes
      if (file?.isDirty) {
        // Could show confirmation dialog here
        console.warn(`Closing unsaved file: ${path}`);
      }

      openFiles.value.splice(index, 1);

      // Update active file
      if (activeFilePath.value === path) {
        activeFilePath.value = openFiles.value[Math.min(index, openFiles.value.length - 1)]?.path || '';
      }
    }
  }

  function closeAllFiles(): void {
    // Check for unsaved changes
    const unsaved = openFiles.value.filter(f => f.isDirty);
    if (unsaved.length > 0) {
      console.warn(`${unsaved.length} unsaved files`);
    }

    openFiles.value = [];
    activeFilePath.value = '';
  }

  function setFileContent(path: string, content: string): void {
    const file = openFiles.value.find(f => f.path === path);
    if (file) {
      file.content = content;
      file.isDirty = content !== file.originalContent;
    }
  }

  function setActiveFile(path: string): void {
    if (openFiles.value.some(f => f.path === path)) {
      activeFilePath.value = path;
    }
  }

  // Git operations
  async function getGitStatus(): Promise<GitStatus | null> {
    try {
      const response = await $fetch<{ success: boolean; data: GitStatus }>('/api/files/git/status');

      if (response.success) {
        gitStatus.value = response.data;
        return response.data;
      }
      return null;
    } catch (err) {
      return null;
    }
  }

  async function stageFiles(paths: string[], unstage = false): Promise<void> {
    try {
      await $fetch('/api/files/git/stage', {
        method: 'POST',
        body: {
          paths,
          unstage,
        },
      });

      // Refresh git status
      await getGitStatus();
    } catch (err) {
      throw err;
    }
  }

  async function commitChanges(message: string): Promise<{ hash: string }> {
    try {
      const response = await $fetch<{ success: boolean; data: { hash: string } }>('/api/files/git/commit', {
        method: 'POST',
        body: { message },
      });

      // Refresh git status
      await getGitStatus();

      return response.data;
    } catch (err) {
      throw err;
    }
  }

  // Search operations
  async function searchInFiles(
    pattern: string,
    options?: {
      path?: string;
      glob?: string;
      caseSensitive?: boolean;
      wholeWord?: boolean;
    }
  ): Promise<{ results: SearchResult[]; total: number; truncated: boolean }> {
    try {
      const response = await $fetch<{
        success: boolean
        data?: { results: SearchResult[]; total: number; truncated: boolean }
      }>('/api/files/search', {
        method: 'POST',
        body: {
          pattern,
          ...options,
        },
      });

      if (response.success) {
        return {
          results: response.data?.results || [],
          total: response.data?.total || 0,
          truncated: response.data?.truncated || false,
        };
      }
      throw new Error('Search failed');
    } catch (err) {
      throw err;
    }
  }

  async function replaceInFiles(
    searchPattern: string,
    replacePattern: string,
    options?: {
      path?: string;
      glob?: string;
      caseSensitive?: boolean;
    }
  ): Promise<{ replaced: number; files: string[] }> {
    try {
      const response = await $fetch<{
        success: boolean
        data?: { replaced: number; files: string[] }
      }>('/api/files/replace', {
        method: 'POST',
        body: {
          searchPattern,
          replacePattern,
          ...options,
        },
      });

      if (response.success) {
        // Refresh open files that were modified
        for (const modifiedPath of response.data?.files || []) {
          const openFile = openFiles.value.find(f => f.path === modifiedPath);
          if (openFile) {
            const updated = await readFile(modifiedPath);
            openFile.content = updated.content;
            openFile.originalContent = updated.content;
            openFile.isDirty = false;
          }
        }

        return response.data || { replaced: 0, files: [] };
      }
      throw new Error('Replace failed');
    } catch (err) {
      throw err;
    }
  }

  // Utilities
  function getFileIcon(node: FileSystemNode): string {
    if (node.type === 'directory') return 'folder';
    return node.icon || 'file';
  }

  function getGitStatusColor(status?: GitFileStatus): string {
    switch (status) {
      case 'modified': return 'orange';
      case 'added': return 'green';
      case 'deleted': return 'red';
      case 'untracked': return 'gray';
      default: return 'transparent';
    }
  }

  function navigateToParent(): void {
    if (!currentDirectory.value) return;
    const parts = currentDirectory.value.split('/').filter(Boolean);
    parts.pop();
    const parentPath = parts.join('/');
    listDirectory(parentPath);
  }

  return {
    // State
    currentDirectory,
    directoryTree,
    gitStatus,
    openFiles,
    activeFilePath,
    activeFile,
    modifiedFiles,
    isLoading,
    error,

    // Directory operations
    listDirectory,
    navigateToParent,

    // File operations
    readFile,
    saveFile,
    createItem,
    deleteItem,
    renameItem,

    // Open file management
    openFile,
    closeFile,
    closeAllFiles,
    setFileContent,
    setActiveFile,

    // Git operations
    getGitStatus,
    stageFiles,
    commitChanges,

    // Search operations
    searchInFiles,
    replaceInFiles,

    // Utilities
    getFileIcon,
    getGitStatusColor,
  };
}
