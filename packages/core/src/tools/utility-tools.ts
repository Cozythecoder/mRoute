/**
 * mRoute Core - Utility Tools
 * Todo management and notebook editing tools
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';

// ============================================
// Todo Write Tool
// ============================================

const TodoWriteInputSchema = z.object({
  todos: z.array(z.object({
    id: z.string().describe('Unique identifier for the todo item'),
    content: z.string().describe('Text content of the todo item'),
    status: z.enum(['in_progress', 'done', 'skipped', 'blocked']).describe('Status of the todo item'),
    priority: z.enum(['low', 'medium', 'high']).optional().describe('Priority of the todo item'),
    dueDate: z.string().optional().describe('Due date in ISO format'),
  })).describe('Array of todo items to create or update'),
  append: z.boolean().optional().default(false).describe('If true, append to existing todos instead of replacing'),
});

export interface TodoItem {
  id: string;
  content: string;
  status: 'in_progress' | 'done' | 'skipped' | 'blocked';
  priority?: 'low' | 'medium' | 'high';
  dueDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TodoWriteResult {
  todos: TodoItem[];
  created: number;
  updated: number;
  unchanged: number;
}

export class TodoWriteTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'TodoWriteTool',
    description: 'Create or update todo items. Use this to track sub-tasks within a larger task. Each todo has an ID, content, and status.',
    category: 'memory',
    inputSchema: TodoWriteInputSchema,
    requiresApproval: false,
    dangerous: false,
    examples: [
      {
        name: 'Create todos',
        input: {
          todos: [
            { id: '1', content: 'Set up project structure', status: 'in_progress', priority: 'high' },
            { id: '2', content: 'Implement core functionality', status: 'in_progress' },
            { id: '3', content: 'Write tests', status: 'done' },
          ],
        },
        description: 'Create multiple todo items',
      },
      {
        name: 'Update todo status',
        input: {
          todos: [
            { id: '1', content: 'Set up project structure', status: 'done' },
          ],
        },
        description: 'Mark a todo as done',
      },
    ],
    aliases: ['todo', 'todos'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { todos, append } = input as z.infer<typeof TodoWriteInputSchema>;

    this.reportProgress(context, 'processing', `Processing ${todos.length} todo items...`, 50);

    // In a real implementation, this would:
    // 1. Load existing todos if append mode
    // 2. Merge or replace todos
    // 3. Save to storage (file, database, etc.)

    const now = new Date().toISOString();
    const processedTodos: TodoItem[] = todos.map(todo => ({
      ...todo,
      createdAt: now,
      updatedAt: now,
    }));

    const result: TodoWriteResult = {
      todos: processedTodos,
      created: todos.length,
      updated: 0,
      unchanged: 0,
    };

    this.reportProgress(context, 'complete', `Processed ${todos.length} todo items`, 100, {
      type: 'todo_update',
      count: todos.length,
    });

    return {
      type: 'todo_update',
      ...result,
    };
  }
}

// ============================================
// Notebook Edit Tool
// ============================================

const NotebookEditInputSchema = z.object({
  notebookPath: z.string().describe('Absolute path to the notebook file (.ipynb)'),
  cellNumber: z.number().describe('Index of the cell to edit (0-indexed)'),
  newSource: z.string().describe('New source content for the cell'),
  cellType: z.enum(['code', 'markdown']).optional().describe('Type of the cell (code or markdown)'),
  editMode: z.enum(['replace', 'insert', 'delete']).optional().default('replace').describe('Edit mode'),
});

export interface NotebookCell {
  cell_type: 'code' | 'markdown' | 'raw';
  source: string | string[];
  metadata?: Record<string, unknown>;
  outputs?: unknown[];
  execution_count?: number | null;
}

export interface Notebook {
  cells: NotebookCell[];
  metadata: Record<string, unknown>;
  nbformat: number;
  nbformat_minor: number;
}

export interface NotebookEditResult {
  notebookPath: string;
  cellNumber: number;
  editMode: string;
  success: boolean;
  previousCellCount: number;
  newCellCount: number;
}

export class NotebookEditTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'NotebookEditTool',
    description: 'Edit a Jupyter notebook (.ipynb) file. Can replace, insert, or delete cells.',
    category: 'file',
    inputSchema: NotebookEditInputSchema,
    requiresApproval: true,
    dangerous: true,
    examples: [
      {
        name: 'Replace cell content',
        input: {
          notebookPath: '/path/to/notebook.ipynb',
          cellNumber: 2,
          newSource: 'print("Hello, World!")',
        },
        description: 'Replace the content of cell 2',
      },
      {
        name: 'Insert new cell',
        input: {
          notebookPath: '/path/to/notebook.ipynb',
          cellNumber: 1,
          newSource: '# New Section',
          cellType: 'markdown',
          editMode: 'insert',
        },
        description: 'Insert a new markdown cell after cell 1',
      },
      {
        name: 'Delete cell',
        input: {
          notebookPath: '/path/to/notebook.ipynb',
          cellNumber: 3,
          newSource: '',
          editMode: 'delete',
        },
        description: 'Delete cell 3',
      },
    ],
    aliases: ['notebook', 'nbedit'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { notebookPath, cellNumber, newSource, cellType, editMode } = input as z.infer<typeof NotebookEditInputSchema>;

    this.reportProgress(context, 'reading', `Reading notebook ${notebookPath}...`, 10);

    // Check permission
    if (!this.checkFilePermission(context, 'edit', notebookPath)) {
      throw new Error('Permission denied: notebook editing not allowed');
    }

    // Validate notebook path
    if (!notebookPath.endsWith('.ipynb')) {
      throw new Error('File must be a Jupyter notebook (.ipynb)');
    }

    // Sanitize and resolve path
    const absolutePath = await this.sanitizePath(context, notebookPath);

    // Read the notebook
    const { readFile, writeFile } = await import('node:fs/promises');
    let notebook: Notebook;

    try {
      const content = await readFile(absolutePath, 'utf-8');
      notebook = JSON.parse(content);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // Create a new notebook if it doesn't exist
        notebook = {
          cells: [],
          metadata: {},
          nbformat: 4,
          nbformat_minor: 5,
        };
      } else {
        throw new Error(`Failed to read notebook: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (!notebook.cells) {
      notebook.cells = [];
    }

    const previousCellCount = notebook.cells.length;

    this.reportProgress(context, 'editing', `${editMode === 'replace' ? 'Replacing' : editMode === 'insert' ? 'Inserting' : 'Deleting'} cell ${cellNumber}...`, 50);

    // Normalize newSource to array format
    const sourceArray = newSource.split('\n').map(line => line + '\n');
    // Remove trailing newline from last line
    if (sourceArray.length > 0) {
      const lastLine = sourceArray[sourceArray.length - 1];
      if (lastLine === '\n') {
        sourceArray.pop();
      } else if (lastLine?.endsWith('\n')) {
        sourceArray[sourceArray.length - 1] = lastLine.slice(0, -1);
      }
    }

    switch (editMode) {
      case 'replace': {
        if (cellNumber < 0 || cellNumber >= notebook.cells.length) {
          throw new Error(`Cell number ${cellNumber} is out of range. Notebook has ${notebook.cells.length} cells.`);
        }

        const cell = notebook.cells[cellNumber];
        if (!cell) {
          throw new Error(`Cell ${cellNumber} does not exist`);
        }

        if (cellType) {
          cell.cell_type = cellType;
        }
        cell.source = sourceArray;
        break;
      }

      case 'insert': {
        const newCell: NotebookCell = {
          cell_type: cellType || 'code',
          source: sourceArray,
          metadata: {},
        };

        // Insert after the specified cell number
        const insertIndex = cellNumber + 1;
        if (insertIndex > notebook.cells.length) {
          notebook.cells.push(newCell);
        } else {
          notebook.cells.splice(insertIndex, 0, newCell);
        }
        break;
      }

      case 'delete': {
        if (cellNumber < 0 || cellNumber >= notebook.cells.length) {
          throw new Error(`Cell number ${cellNumber} is out of range. Notebook has ${notebook.cells.length} cells.`);
        }
        notebook.cells.splice(cellNumber, 1);
        break;
      }
    }

    this.reportProgress(context, 'saving', `Saving notebook...`, 80);

    // Write the notebook back
    await writeFile(absolutePath, JSON.stringify(notebook, null, 2), 'utf-8');

    const result: NotebookEditResult = {
      notebookPath,
      cellNumber,
      editMode,
      success: true,
      previousCellCount,
      newCellCount: notebook.cells.length,
    };

    this.reportProgress(context, 'complete', `Successfully edited notebook`, 100, {
      type: 'notebook_edit',
      cellNumber,
      editMode,
    });

    return {
      type: 'notebook_edit',
      ...result,
    };
  }
}
