/**
 * Utility Tools Tests
 * Tests for TodoWriteTool and NotebookEditTool
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  TodoWriteTool,
  NotebookEditTool,
  toolRegistry,
  createToolExecutor,
  DEFAULT_PERMISSIONS,
} from '@mroute/core';
import { mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('Utility Tools', () => {
  let testDir: string;
  let executor: ReturnType<typeof createToolExecutor>;

  beforeEach(async () => {
    testDir = join(tmpdir(), `mroute-utility-tools-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });

    executor = createToolExecutor({
      workspaceRoot: testDir,
      permissions: {
        ...DEFAULT_PERMISSIONS,
        fileRead: true,
        fileWrite: true,
        fileEdit: true,
      },
    });

    toolRegistry.register(new TodoWriteTool());
    toolRegistry.register(new NotebookEditTool());
  });

  afterEach(async () => {
    try {
      await rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    toolRegistry.unregister('todowritetool');
    toolRegistry.unregister('notebookedittool');
  });

  describe('TodoWriteTool', () => {
    it('should create todo items', async () => {
      const result = await executor.execute('TodoWriteTool', {
        todos: [
          { id: '1', content: 'Task 1', status: 'in_progress', priority: 'high' },
          { id: '2', content: 'Task 2', status: 'pending', priority: 'medium' },
          { id: '3', content: 'Task 3', status: 'done' },
        ],
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('todo_update');
      expect(result.result?.todos).toHaveLength(3);
      expect(result.result?.created).toBe(3);
      expect(result.result?.updated).toBe(0);
      expect(result.result?.unchanged).toBe(0);
    });

    it('should include timestamps', async () => {
      const before = Date.now();

      const result = await executor.execute('TodoWriteTool', {
        todos: [{ id: '1', content: 'Test', status: 'in_progress' }],
      });

      const after = Date.now();

      expect(result.success).toBe(true);
      expect(result.result?.todos[0]?.createdAt).toBeDefined();
      expect(result.result?.todos[0]?.updatedAt).toBeDefined();

      const createdAt = new Date(result.result?.todos[0]?.createdAt).getTime();
      expect(createdAt).toBeGreaterThanOrEqual(before);
      expect(createdAt).toBeLessThanOrEqual(after);
    });

    it('should handle all statuses', async () => {
      const todos = [
        { id: '1', content: 'In progress task', status: 'in_progress' },
        { id: '2', content: 'Done task', status: 'done' },
        { id: '3', content: 'Skipped task', status: 'skipped' },
        { id: '4', content: 'Blocked task', status: 'blocked' },
      ];

      const result = await executor.execute('TodoWriteTool', { todos });

      expect(result.success).toBe(true);
      expect(result.result?.todos).toHaveLength(4);
    });

    it('should handle all priorities', async () => {
      const todos = [
        { id: '1', content: 'Low priority', status: 'in_progress', priority: 'low' },
        { id: '2', content: 'Medium priority', status: 'in_progress', priority: 'medium' },
        { id: '3', content: 'High priority', status: 'in_progress', priority: 'high' },
      ];

      const result = await executor.execute('TodoWriteTool', { todos });

      expect(result.success).toBe(true);
      expect(result.result?.todos[0]?.priority).toBe('low');
      expect(result.result?.todos[1]?.priority).toBe('medium');
      expect(result.result?.todos[2]?.priority).toBe('high');
    });

    it('should handle optional due date', async () => {
      const dueDate = new Date('2024-12-31').toISOString();

      const result = await executor.execute('TodoWriteTool', {
        todos: [
          { id: '1', content: 'Task with due date', status: 'in_progress', dueDate },
          { id: '2', content: 'Task without due date', status: 'in_progress' },
        ],
      });

      expect(result.success).toBe(true);
      expect(result.result?.todos[0]?.dueDate).toBe(dueDate);
      expect(result.result?.todos[1]?.dueDate).toBeUndefined();
    });

    it('should handle empty todo list', async () => {
      const result = await executor.execute('TodoWriteTool', {
        todos: [],
      });

      expect(result.success).toBe(true);
      expect(result.result?.todos).toHaveLength(0);
      expect(result.result?.created).toBe(0);
    });

    it('should not require approval', () => {
      const tool = new TodoWriteTool();
      expect(tool.definition.requiresApproval).toBe(false);
      expect(tool.definition.dangerous).toBe(false);
    });

    it('should work with alias', async () => {
      const result = await executor.execute('todo', {
        todos: [{ id: '1', content: 'Test', status: 'in_progress' }],
      });

      expect(result.success).toBe(true);
    });

    it('should validate required fields', async () => {
      const result = await executor.execute('TodoWriteTool', {
        todos: [{ id: '1' }], // Missing content and status
      });

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should report progress', async () => {
      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: DEFAULT_PERMISSIONS,
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('TodoWriteTool', {
        todos: [{ id: '1', content: 'Test', status: 'in_progress' }],
      });

      expect(progressStages).toContain('processing');
      expect(progressStages).toContain('complete');
    });

    it('should handle append mode', async () => {
      // First write
      await executor.execute('TodoWriteTool', {
        todos: [{ id: '1', content: 'First', status: 'in_progress' }],
      });

      // Append more todos
      const result = await executor.execute('TodoWriteTool', {
        todos: [{ id: '2', content: 'Second', status: 'pending' }],
        append: true,
      });

      expect(result.success).toBe(true);
    });

    it('should include examples in definition', () => {
      const tool = new TodoWriteTool();
      expect(tool.definition.examples).toBeDefined();
      expect(tool.definition.examples?.length).toBeGreaterThan(0);
    });
  });

  describe('NotebookEditTool', () => {
    it('should replace cell content', async () => {
      const notebookPath = join(testDir, 'test.ipynb');
      const notebook = {
        cells: [
          { cell_type: 'markdown', source: ['# Title'], metadata: {} },
          { cell_type: 'code', source: ['print("old")'], metadata: {}, outputs: [] },
        ],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const result = await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 1,
        newSource: 'print("new")',
        editMode: 'replace',
      });

      expect(result.success).toBe(true);
      expect(result.result?.type).toBe('notebook_edit');
      expect(result.result?.success).toBe(true);
      expect(result.result?.editMode).toBe('replace');

      // Verify the change
      const updated = JSON.parse(await readFile(notebookPath, 'utf-8'));
      expect(updated.cells[1].source).toEqual(['print("new")']);
    });

    it('should insert new cell', async () => {
      const notebookPath = join(testDir, 'insert.ipynb');
      const notebook = {
        cells: [
          { cell_type: 'markdown', source: ['# Title'], metadata: {} },
          { cell_type: 'code', source: ['print("code")'], metadata: {}, outputs: [] },
        ],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const result = await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 0,
        newSource: '# New Section',
        cellType: 'markdown',
        editMode: 'insert',
      });

      expect(result.success).toBe(true);
      expect(result.result?.newCellCount).toBe(3);
      expect(result.result?.previousCellCount).toBe(2);

      const updated = JSON.parse(await readFile(notebookPath, 'utf-8'));
      expect(updated.cells).toHaveLength(3);
      expect(updated.cells[1].cell_type).toBe('markdown');
      expect(updated.cells[1].source).toContain('# New Section');
    });

    it('should delete cell', async () => {
      const notebookPath = join(testDir, 'delete.ipynb');
      const notebook = {
        cells: [
          { cell_type: 'markdown', source: ['# Keep'], metadata: {} },
          { cell_type: 'code', source: ['print("delete me")'], metadata: {}, outputs: [] },
          { cell_type: 'markdown', source: ['# Keep too'], metadata: {} },
        ],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const result = await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 1,
        newSource: '',
        editMode: 'delete',
      });

      expect(result.success).toBe(true);
      expect(result.result?.newCellCount).toBe(2);

      const updated = JSON.parse(await readFile(notebookPath, 'utf-8'));
      expect(updated.cells).toHaveLength(2);
      expect(updated.cells[0].source).toEqual(['# Keep']);
      expect(updated.cells[1].source).toEqual(['# Keep too']);
    });

    it('should create new notebook if not exists', async () => {
      const notebookPath = join(testDir, 'new.ipynb');

      const result = await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 0,
        newSource: 'print("hello")',
        cellType: 'code',
        editMode: 'insert',
      });

      expect(result.success).toBe(true);

      const created = JSON.parse(await readFile(notebookPath, 'utf-8'));
      expect(created.nbformat).toBe(4);
      expect(created.cells).toHaveLength(1);
    });

    it('should validate notebook extension', async () => {
      const result = await executor.execute('NotebookEditTool', {
        notebookPath: join(testDir, 'invalid.txt'),
        cellNumber: 0,
        newSource: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('.ipynb');
    });

    it('should fail with out of range cell number for replace', async () => {
      const notebookPath = join(testDir, 'range.ipynb');
      const notebook = {
        cells: [{ cell_type: 'code', source: ['print(1)'], metadata: {} }],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const result = await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 5, // Out of range
        newSource: 'test',
        editMode: 'replace',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('out of range');
    });

    it('should require approval', () => {
      const tool = new NotebookEditTool();
      expect(tool.definition.requiresApproval).toBe(true);
      expect(tool.definition.dangerous).toBe(true);
    });

    it('should fail without edit permission', async () => {
      const notebookPath = join(testDir, 'protected.ipynb');
      const notebook = {
        cells: [],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const restrictedExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: {
          ...DEFAULT_PERMISSIONS,
          fileEdit: false,
        },
      });

      const result = await restrictedExecutor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 0,
        newSource: 'test',
        editMode: 'insert',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('Permission denied');
    });

    it('should prevent path traversal', async () => {
      const result = await executor.execute('NotebookEditTool', {
        notebookPath: '/etc/passwd.ipynb',
        cellNumber: 0,
        newSource: 'test',
      });

      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('outside workspace');
    });

    it('should work with aliases', async () => {
      const notebookPath = join(testDir, 'alias.ipynb');
      const notebook = {
        cells: [{ cell_type: 'code', source: ['print(1)'], metadata: {} }],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const result = await executor.execute('notebook', {
        notebookPath,
        cellNumber: 0,
        newSource: 'print(2)',
      });

      expect(result.success).toBe(true);
    });

    it('should normalize source to array format', async () => {
      const notebookPath = join(testDir, 'normalize.ipynb');
      const notebook = {
        cells: [{ cell_type: 'code', source: ['original'], metadata: {} }],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 0,
        newSource: 'line1\nline2\nline3',
        editMode: 'replace',
      });

      const updated = JSON.parse(await readFile(notebookPath, 'utf-8'));
      expect(Array.isArray(updated.cells[0].source)).toBe(true);
      expect(updated.cells[0].source.length).toBeGreaterThan(1);
    });

    it('should report progress', async () => {
      const notebookPath = join(testDir, 'progress.ipynb');
      const notebook = {
        cells: [{ cell_type: 'code', source: ['print(1)'], metadata: {} }],
        metadata: {},
        nbformat: 4,
        nbformat_minor: 5,
      };
      await writeFile(notebookPath, JSON.stringify(notebook, null, 2), 'utf-8');

      const progressStages: string[] = [];
      const progressExecutor = createToolExecutor({
        workspaceRoot: testDir,
        permissions: { ...DEFAULT_PERMISSIONS, fileEdit: true },
        onProgress: (toolName, progress) => {
          progressStages.push(progress.stage);
        },
      });

      await progressExecutor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 0,
        newSource: 'print(2)',
      });

      expect(progressStages).toContain('reading');
      expect(progressStages).toContain('editing');
      expect(progressStages).toContain('saving');
      expect(progressStages).toContain('complete');
    });

    it('should include examples in definition', () => {
      const tool = new NotebookEditTool();
      expect(tool.definition.examples).toBeDefined();
      expect(tool.definition.examples?.length).toBeGreaterThan(0);
      expect(tool.definition.examples?.some(e => e.name.includes('Replace'))).toBe(true);
      expect(tool.definition.examples?.some(e => e.name.includes('Insert'))).toBe(true);
      expect(tool.definition.examples?.some(e => e.name.includes('Delete'))).toBe(true);
    });
  });

  describe('Integration', () => {
    it('should create todos and notebook in sequence', async () => {
      const notebookPath = join(testDir, 'integration.ipynb');

      const results = await executor.executeSequence([
        {
          name: 'TodoWriteTool',
          input: {
            todos: [
              { id: '1', content: 'Create notebook', status: 'done' },
              { id: '2', content: 'Add content', status: 'in_progress' },
            ],
          },
        },
        {
          name: 'NotebookEditTool',
          input: {
            notebookPath,
            cellNumber: 0,
            newSource: 'print("Hello from todo task")',
            cellType: 'code',
            editMode: 'insert',
          },
        },
      ]);

      expect(results).toHaveLength(2);
      expect(results[0]?.success).toBe(true);
      expect(results[1]?.success).toBe(true);

      const notebook = JSON.parse(await readFile(notebookPath, 'utf-8'));
      expect(notebook.cells[0].source).toContain('Hello from todo task');
    });
  });

  describe('Error Handling', () => {
    it('should provide execution time in results', async () => {
      const result = await executor.execute('TodoWriteTool', {
        todos: [{ id: '1', content: 'Test', status: 'in_progress' }],
      });

      expect(result.executionTime).toBeGreaterThanOrEqual(0);
    });

    it('should provide requestId in results', async () => {
      const result = await executor.execute('TodoWriteTool', {
        todos: [{ id: '1', content: 'Test', status: 'in_progress' }],
      });

      expect(result.requestId).toMatch(/^req-/);
    });

    it('should handle malformed notebook JSON', async () => {
      const notebookPath = join(testDir, 'malformed.ipynb');
      await writeFile(notebookPath, 'not valid json', 'utf-8');

      const result = await executor.execute('NotebookEditTool', {
        notebookPath,
        cellNumber: 0,
        newSource: 'test',
      });

      expect(result.success).toBe(false);
    });

    it('should recover from errors when possible', async () => {
      const result = await executor.execute('TodoWriteTool', {
        todos: [], // Empty but valid
      });

      expect(result.success).toBe(true);
      expect(result.error?.recoverable).not.toBeDefined();
    });
  });
});
