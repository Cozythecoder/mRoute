/**
 * LSP Features Tests
 *
 * Tests LSP feature methods:
 * - Go to definition
 * - Find references
 * - Hover information
 * - Code completion
 * - Document symbols
 * - Code actions
 * - Formatting
 * - Rename
 * - Signature help
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import type {
  Hover,
  Location,
  CompletionItem,
  CompletionList,
  DocumentSymbol,
  SymbolKind,
  CodeAction,
  TextEdit,
  Diagnostic,
} from '../../../packages/core/src/lsp/lsp-types.js';

// Mock child_process
const mockSpawn = vi.fn();
const mockChildProcesses: MockChildProcess[] = [];

class MockChildProcess extends EventEmitter {
  pid = 12345;
  killed = false;
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  stdin = {
    write: vi.fn(),
    on: vi.fn(),
  };

  constructor() {
    super();
    this.pid = 10000 + Math.floor(Math.random() * 1000);
  }

  kill(signal?: string | number): boolean {
    this.killed = true;
    setTimeout(() => {
      this.emit('exit', 0, signal);
    }, 10);
    return true;
  }
}

vi.mock('node:child_process', () => ({
  spawn: mockSpawn,
}));

// Mock fs/promises
vi.mock('node:fs/promises', () => ({
  readFile: vi.fn().mockRejectedValue(new Error('File not found')),
  writeFile: vi.fn().mockResolvedValue(undefined),
  mkdir: vi.fn().mockResolvedValue(undefined),
}));

describe('LSP Features', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockChildProcesses.length = 0;

    mockSpawn.mockImplementation(() => {
      const proc = new MockChildProcess();
      mockChildProcesses.push(proc);

      setTimeout(() => {
        proc.emit('spawn');
      }, 0);

      return proc as unknown as ChildProcess;
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ============================================================================
  // Go to Definition Tests
  // ============================================================================

  describe('Go to Definition', () => {
    it('should get single definition location', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Mock server response for definition
      const mockResponse: Location = {
        uri: 'file:///definitions.ts',
        range: {
          start: { line: 10, character: 4 },
          end: { line: 10, character: 15 },
        },
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { definitionProvider: true };
        // Mock the sendRequest method
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getDefinition(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeDefined();
      if (result && !Array.isArray(result)) {
        expect(result.uri).toBe('file:///definitions.ts');
        expect(result.range.start.line).toBe(10);
      }
    });

    it('should get multiple definition locations', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Mock server response with multiple locations
      const mockResponse: Location[] = [
        {
          uri: 'file:///file1.ts',
          range: {
            start: { line: 5, character: 0 },
            end: { line: 5, character: 10 },
          },
        },
        {
          uri: 'file:///file2.ts',
          range: {
            start: { line: 20, character: 0 },
            end: { line: 20, character: 10 },
          },
        },
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { definitionProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getDefinition(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeDefined();
      if (Array.isArray(result)) {
        expect(result).toHaveLength(2);
        expect(result[0].uri).toBe('file:///file1.ts');
        expect(result[1].uri).toBe('file:///file2.ts');
      }
    });

    it('should return null for no definition found', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { definitionProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(null);
      }

      const result = await manager.getDefinition(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeNull();
    });

    it('should throw if server does not support definition', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { definitionProvider: false };
      }

      await expect(
        manager.getDefinition('typescript', 'file:///test.ts', 5, 10)
      ).rejects.toThrow('does not support go to definition');
    });
  });

  // ============================================================================
  // Find References Tests
  // ============================================================================

  describe('Find References', () => {
    it('should find all references', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: Location[] = [
        {
          uri: 'file:///file1.ts',
          range: { start: { line: 5, character: 10 }, end: { line: 5, character: 15 } },
        },
        {
          uri: 'file:///file2.ts',
          range: { start: { line: 20, character: 8 }, end: { line: 20, character: 13 } },
        },
        {
          uri: 'file:///file3.ts',
          range: { start: { line: 30, character: 5 }, end: { line: 30, character: 10 } },
        },
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { referencesProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getReferences(
        'typescript',
        'file:///test.ts',
        10,
        5,
        true // includeDeclaration
      );

      expect(result).toBeDefined();
      expect(result).toHaveLength(3);
    });

    it('should find references excluding declaration', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { referencesProvider: true };
        (manager as any).sendRequest = vi.fn().mockImplementation(
          (serverId: string, method: string, params: { context: { includeDeclaration: boolean } }) => {
            expect(params.context.includeDeclaration).toBe(false);
            return Promise.resolve([]);
          }
        );
      }

      await manager.getReferences(
        'typescript',
        'file:///test.ts',
        10,
        5,
        false // excludeDeclaration
      );

      // Verify the mock was called with correct params
      expect((manager as any).sendRequest).toHaveBeenCalled();
    });

    it('should return null for no references found', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { referencesProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(null);
      }

      const result = await manager.getReferences(
        'typescript',
        'file:///test.ts',
        10,
        5
      );

      expect(result).toBeNull();
    });

    it('should throw if server does not support references', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { referencesProvider: false };
      }

      await expect(
        manager.getReferences('typescript', 'file:///test.ts', 10, 5)
      ).rejects.toThrow('does not support references');
    });
  });

  // ============================================================================
  // Hover Tests
  // ============================================================================

  describe('Hover Information', () => {
    it('should get hover info with markdown content', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: Hover = {
        contents: {
          kind: 'markdown',
          value: '```typescript\nfunction add(a: number, b: number): number\n```',
        },
        range: {
          start: { line: 5, character: 10 },
          end: { line: 5, character: 13 },
        },
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { hoverProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getHover(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeDefined();
      if (result && typeof result.contents === 'object' && 'kind' in result.contents) {
        expect(result.contents.kind).toBe('markdown');
        expect(result.contents.value).toContain('function add');
      }
    });

    it('should get hover info with plain text content', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: Hover = {
        contents: 'Simple hover text',
        range: {
          start: { line: 5, character: 10 },
          end: { line: 5, character: 13 },
        },
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { hoverProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getHover(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeDefined();
      if (result && typeof result.contents === 'string') {
        expect(result.contents).toBe('Simple hover text');
      }
    });

    it('should get hover info with marked string array', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: Hover = {
        contents: [
          { language: 'typescript', value: 'const x: number' },
          'Description of the variable',
        ],
        range: {
          start: { line: 5, character: 10 },
          end: { line: 5, character: 13 },
        },
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { hoverProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getHover(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeDefined();
      if (result && Array.isArray(result.contents)) {
        expect(result.contents).toHaveLength(2);
      }
    });

    it('should return null for no hover info', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { hoverProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(null);
      }

      const result = await manager.getHover(
        'typescript',
        'file:///test.ts',
        5,
        10
      );

      expect(result).toBeNull();
    });

    it('should throw if server does not support hover', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { hoverProvider: false };
      }

      await expect(
        manager.getHover('typescript', 'file:///test.ts', 5, 10)
      ).rejects.toThrow('does not support hover');
    });
  });

  // ============================================================================
  // Completion Tests
  // ============================================================================

  describe('Code Completion', () => {
    it('should get completion list', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: CompletionList = {
        isIncomplete: false,
        items: [
          {
            label: 'console',
            kind: 6, // Variable
            detail: 'console: Console',
            documentation: 'The console module',
          },
          {
            label: 'const',
            kind: 14, // Keyword
          },
          {
            label: 'continue',
            kind: 14, // Keyword
          },
        ],
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = {
          completionProvider: {
            triggerCharacters: ['.', ':'],
          },
        };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getCompletions(
        'typescript',
        'file:///test.ts',
        10,
        5
      );

      expect(result).toBeDefined();
      if (result && !Array.isArray(result) && 'items' in result) {
        expect(result.items).toHaveLength(3);
        expect(result.isIncomplete).toBe(false);
      }
    });

    it('should get completion items array', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: CompletionItem[] = [
        { label: 'function' },
        { label: 'for' },
        { label: 'false' },
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = {
          completionProvider: {
            triggerCharacters: ['.'],
          },
        };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getCompletions(
        'typescript',
        'file:///test.ts',
        10,
        5
      );

      expect(result).toBeDefined();
      if (Array.isArray(result)) {
        expect(result).toHaveLength(3);
      }
    });

    it('should get incomplete completion list', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: CompletionList = {
        isIncomplete: true,
        items: [
          { label: 'partial' },
        ],
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { completionProvider: {} };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getCompletions(
        'typescript',
        'file:///test.ts',
        10,
        5
      );

      if (result && !Array.isArray(result)) {
        expect(result.isIncomplete).toBe(true);
      }
    });

    it('should return null for no completions', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { completionProvider: {} };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(null);
      }

      const result = await manager.getCompletions(
        'typescript',
        'file:///test.ts',
        10,
        5
      );

      expect(result).toBeNull();
    });

    it('should throw if server does not support completion', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { completionProvider: undefined };
      }

      await expect(
        manager.getCompletions('typescript', 'file:///test.ts', 10, 5)
      ).rejects.toThrow('does not support completions');
    });
  });

  // ============================================================================
  // Document Symbols Tests
  // ============================================================================

  describe('Document Symbols', () => {
    it('should get document symbols', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: DocumentSymbol[] = [
        {
          name: 'MyClass',
          detail: 'class MyClass',
          kind: 5, // Class
          range: {
            start: { line: 0, character: 0 },
            end: { line: 20, character: 1 },
          },
          selectionRange: {
            start: { line: 0, character: 6 },
            end: { line: 0, character: 13 },
          },
          children: [
            {
              name: 'myMethod',
              detail: 'method',
              kind: 6, // Method
              range: {
                start: { line: 5, character: 2 },
                end: { line: 10, character: 3 },
              },
              selectionRange: {
                start: { line: 5, character: 2 },
                end: { line: 5, character: 10 },
              },
            },
          ],
        },
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentSymbolProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getDocumentSymbols(
        'typescript',
        'file:///test.ts'
      );

      expect(result).toBeDefined();
      if (result) {
        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('MyClass');
        expect(result[0].children).toHaveLength(1);
        expect(result[0].children?.[0].name).toBe('myMethod');
      }
    });

    it('should return empty array for no symbols', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentSymbolProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue([]);
      }

      const result = await manager.getDocumentSymbols(
        'typescript',
        'file:///test.ts'
      );

      expect(result).toEqual([]);
    });

    it('should throw if server does not support document symbols', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentSymbolProvider: false };
      }

      await expect(
        manager.getDocumentSymbols('typescript', 'file:///test.ts')
      ).rejects.toThrow('does not support document symbols');
    });
  });

  // ============================================================================
  // Code Actions Tests
  // ============================================================================

  describe('Code Actions', () => {
    it('should get code actions for diagnostics', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: (CodeAction | { title: string; command: string })[] = [
        {
          title: 'Fix spelling',
          kind: 'quickfix',
          isPreferred: true,
        } as CodeAction,
        {
          title: 'Add import',
          kind: 'quickfix',
        } as CodeAction,
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { codeActionProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const diagnostics: Diagnostic[] = [
        {
          range: {
            start: { line: 10, character: 5 },
            end: { line: 10, character: 10 },
          },
          severity: 1,
          message: 'Cannot find name',
        },
      ];

      const result = await manager.getCodeActions(
        'typescript',
        'file:///test.ts',
        {
          start: { line: 10, character: 5 },
          end: { line: 10, character: 10 },
        },
        diagnostics
      );

      expect(result).toBeDefined();
      if (result) {
        expect(result).toHaveLength(2);
      }
    });

    it('should throw if server does not support code actions', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { codeActionProvider: false };
      }

      await expect(
        manager.getCodeActions(
          'typescript',
          'file:///test.ts',
          { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
          []
        )
      ).rejects.toThrow('does not support code actions');
    });
  });

  // ============================================================================
  // Formatting Tests
  // ============================================================================

  describe('Document Formatting', () => {
    it('should format document', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse: TextEdit[] = [
        {
          range: {
            start: { line: 0, character: 0 },
            end: { line: 100, character: 0 },
          },
          newText: '// Formatted content',
        },
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentFormattingProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.formatDocument(
        'typescript',
        'file:///test.ts'
      );

      expect(result).toBeDefined();
      if (result) {
        expect(result).toHaveLength(1);
        expect(result[0].newText).toBe('// Formatted content');
      }
    });

    it('should format with custom options', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentFormattingProvider: true };
        (manager as any).sendRequest = vi.fn().mockImplementation(
          (serverId: string, method: string, params: { options: { tabSize: number; insertSpaces: boolean } }) => {
            expect(params.options.tabSize).toBe(4);
            expect(params.options.insertSpaces).toBe(false);
            return Promise.resolve([]);
          }
        );
      }

      await manager.formatDocument('typescript', 'file:///test.ts', {
        tabSize: 4,
        insertSpaces: false,
      });

      expect((manager as any).sendRequest).toHaveBeenCalledWith(
        'typescript',
        'textDocument/formatting',
        expect.objectContaining({
          options: { tabSize: 4, insertSpaces: false },
        })
      );
    });

    it('should use default formatting options', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentFormattingProvider: true };
        (manager as any).sendRequest = vi.fn().mockImplementation(
          (serverId: string, method: string, params: { options: { tabSize: number; insertSpaces: boolean } }) => {
            // Default options
            expect(params.options.tabSize).toBe(2);
            expect(params.options.insertSpaces).toBe(true);
            return Promise.resolve([]);
          }
        );
      }

      await manager.formatDocument('typescript', 'file:///test.ts');

      expect((manager as any).sendRequest).toHaveBeenCalled();
    });

    it('should throw if server does not support formatting', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { documentFormattingProvider: false };
      }

      await expect(
        manager.formatDocument('typescript', 'file:///test.ts')
      ).rejects.toThrow('does not support formatting');
    });
  });

  // ============================================================================
  // Signature Help Tests
  // ============================================================================

  describe('Signature Help', () => {
    it('should get signature help', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse = {
        signatures: [
          {
            label: 'add(a: number, b: number): number',
            documentation: 'Adds two numbers',
            parameters: [
              { label: 'a: number', documentation: 'First number' },
              { label: 'b: number', documentation: 'Second number' },
            ],
          },
        ],
        activeSignature: 0,
        activeParameter: 1,
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = {
          signatureHelpProvider: {
            triggerCharacters: ['(', ','],
          },
        };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.getSignatureHelp(
        'typescript',
        'file:///test.ts',
        10,
        15
      );

      expect(result).toBeDefined();
      if (result && typeof result === 'object' && 'signatures' in result) {
        expect(result.signatures).toHaveLength(1);
        expect(result.activeParameter).toBe(1);
      }
    });

    it('should throw if server does not support signature help', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { signatureHelpProvider: undefined };
      }

      await expect(
        manager.getSignatureHelp('typescript', 'file:///test.ts', 10, 15)
      ).rejects.toThrow('does not support signature help');
    });
  });

  // ============================================================================
  // Rename Tests
  // ============================================================================

  describe('Rename Symbol', () => {
    it('should rename symbol', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const mockResponse = {
        changes: {
          'file:///test.ts': [
            {
              range: {
                start: { line: 5, character: 10 },
                end: { line: 5, character: 15 },
              },
              newText: 'newName',
            },
          ],
        },
      };

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { renameProvider: true };
        (manager as any).sendRequest = vi.fn().mockResolvedValue(mockResponse);
      }

      const result = await manager.rename(
        'typescript',
        'file:///test.ts',
        5,
        10,
        'newName'
      );

      expect(result).toBeDefined();
      if (result && typeof result === 'object' && 'changes' in result) {
        expect(result.changes).toBeDefined();
      }
    });

    it('should throw if server does not support rename', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.capabilities = { renameProvider: false };
      }

      await expect(
        manager.rename('typescript', 'file:///test.ts', 5, 10, 'newName')
      ).rejects.toThrow('does not support rename');
    });
  });
});
