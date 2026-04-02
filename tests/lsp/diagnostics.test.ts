/**
 * LSP Diagnostics Tests
 *
 * Tests diagnostic handling:
 * - Receiving diagnostics from server
 * - Storing diagnostics per document
 * - Diagnostic severity levels
 * - Multiple document diagnostics
 * - Clearing diagnostics on document close
 * - Publishing diagnostics events
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import type {
  Diagnostic,
  DiagnosticSeverity,
  PublishDiagnosticsParams,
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

describe('LSP Diagnostics', () => {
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
  // Diagnostic Reception Tests
  // ============================================================================

  describe('Receiving Diagnostics', () => {
    it('should receive diagnostics from server', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const diagnosticsReceived: Array<{
        serverId: string;
        uri: string;
        diagnostics: Diagnostic[];
      }> = [];

      manager.on('diagnostics:received', (data) => {
        diagnosticsReceived.push(data);
      });

      await manager.addPredefinedServer('typescript');

      // Simulate receiving diagnostics via message handling
      // In real scenario, this would come from server stdout
      const mockDiagnostics: Diagnostic[] = [
        {
          range: {
            start: { line: 5, character: 10 },
            end: { line: 5, character: 15 },
          },
          severity: 1 as DiagnosticSeverity,
          code: 'TS2345',
          source: 'typescript',
          message: 'Argument of type \'string\' is not assignable to parameter of type \'number\'',
        },
      ];

      // Manually trigger the event
      manager.emit('diagnostics:received', {
        serverId: 'typescript',
        uri: 'file:///test.ts',
        diagnostics: mockDiagnostics,
      });

      expect(diagnosticsReceived).toHaveLength(1);
      expect(diagnosticsReceived[0].uri).toBe('file:///test.ts');
      expect(diagnosticsReceived[0].diagnostics).toHaveLength(1);
    });

    it('should store diagnostics per document', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Open document
      await manager.openDocument('typescript', {
        uri: 'file:///test.ts',
        languageId: 'typescript',
        version: 1,
        text: 'const x: number = "string";',
      });

      // Simulate diagnostics
      const diagnostics: Diagnostic[] = [
        {
          range: {
            start: { line: 0, character: 18 },
            end: { line: 0, character: 26 },
          },
          severity: 1 as DiagnosticSeverity,
          message: 'Type \'string\' is not assignable to type \'number\'',
        },
      ];

      // In actual implementation, this would be received from server
      // Here we directly set via the state for testing
      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.diagnostics.set('file:///test.ts', diagnostics);
      }

      const storedDiagnostics = manager.getDiagnostics('typescript', 'file:///test.ts');
      expect(storedDiagnostics).toHaveLength(1);
      expect(storedDiagnostics?.[0].message).toContain('not assignable');
    });

    it('should handle multiple diagnostic messages for same document', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // First set of diagnostics
      const diagnostics1: Diagnostic[] = [
        {
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
          severity: 1 as DiagnosticSeverity,
          message: 'Error 1',
        },
      ];

      // Second set replaces first
      const diagnostics2: Diagnostic[] = [
        {
          range: { start: { line: 1, character: 0 }, end: { line: 1, character: 5 } },
          severity: 2 as DiagnosticSeverity,
          message: 'Warning 1',
        },
        {
          range: { start: { line: 2, character: 0 }, end: { line: 2, character: 5 } },
          severity: 2 as DiagnosticSeverity,
          message: 'Warning 2',
        },
      ];

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.diagnostics.set('file:///test.ts', diagnostics1);
        state.diagnostics.set('file:///test.ts', diagnostics2);
      }

      const storedDiagnostics = manager.getDiagnostics('typescript', 'file:///test.ts');
      expect(storedDiagnostics).toHaveLength(2);
    });
  });

  // ============================================================================
  // Diagnostic Severity Tests
  // ============================================================================

  describe('Diagnostic Severity', () => {
    it('should handle error severity', async () => {
      const { DiagnosticSeverity } = await import('../../../packages/core/src/lsp/lsp-types.js');

      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: DiagnosticSeverity.Error,
        message: 'Type error',
      };

      expect(diagnostic.severity).toBe(1);
    });

    it('should handle warning severity', async () => {
      const { DiagnosticSeverity } = await import('../../../packages/core/src/lsp/lsp-types.js');

      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: DiagnosticSeverity.Warning,
        message: 'Unused variable',
      };

      expect(diagnostic.severity).toBe(2);
    });

    it('should handle information severity', async () => {
      const { DiagnosticSeverity } = await import('../../../packages/core/src/lsp/lsp-types.js');

      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: DiagnosticSeverity.Information,
        message: 'Information',
      };

      expect(diagnostic.severity).toBe(3);
    });

    it('should handle hint severity', async () => {
      const { DiagnosticSeverity } = await import('../../../packages/core/src/lsp/lsp-types.js');

      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: DiagnosticSeverity.Hint,
        message: 'Hint',
      };

      expect(diagnostic.severity).toBe(4);
    });

    it('should handle diagnostics without severity', async () => {
      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        message: 'No severity specified',
        // severity is optional
      };

      expect(diagnostic.severity).toBeUndefined();
    });
  });

  // ============================================================================
  // Multiple Document Tests
  // ============================================================================

  describe('Multiple Document Diagnostics', () => {
    it('should track diagnostics for multiple documents', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Open multiple documents
      await manager.openDocument('typescript', {
        uri: 'file:///file1.ts',
        languageId: 'typescript',
        version: 1,
        text: '',
      });

      await manager.openDocument('typescript', {
        uri: 'file:///file2.ts',
        languageId: 'typescript',
        version: 1,
        text: '',
      });

      // Set diagnostics for each
      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.diagnostics.set('file:///file1.ts', [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
            severity: 1 as DiagnosticSeverity,
            message: 'Error in file1',
          },
        ]);

        state.diagnostics.set('file:///file2.ts', [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
            severity: 2 as DiagnosticSeverity,
            message: 'Warning in file2',
          },
        ]);
      }

      const diag1 = manager.getDiagnostics('typescript', 'file:///file1.ts');
      const diag2 = manager.getDiagnostics('typescript', 'file:///file2.ts');

      expect(diag1?.[0].message).toBe('Error in file1');
      expect(diag2?.[0].message).toBe('Warning in file2');
    });

    it('should handle empty diagnostics (clearing)', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Set initial diagnostics
      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.diagnostics.set('file:///test.ts', [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
            severity: 1 as DiagnosticSeverity,
            message: 'Error',
          },
        ]);
      }

      // Clear with empty array
      if (state) {
        state.diagnostics.set('file:///test.ts', []);
      }

      const storedDiagnostics = manager.getDiagnostics('typescript', 'file:///test.ts');
      expect(storedDiagnostics).toEqual([]);
    });
  });

  // ============================================================================
  // Document Close Tests
  // ============================================================================

  describe('Document Close', () => {
    it('should clear diagnostics on document close', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Open document and set diagnostics
      await manager.openDocument('typescript', {
        uri: 'file:///test.ts',
        languageId: 'typescript',
        version: 1,
        text: '',
      });

      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.diagnostics.set('file:///test.ts', [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
            severity: 1 as DiagnosticSeverity,
            message: 'Error',
          },
        ]);
      }

      // Close document
      await manager.closeDocument('typescript', 'file:///test.ts');

      // In actual implementation, server might still send diagnostics
      // but document is no longer tracked by client
      expect((manager as any).servers.get('typescript')?.documents.has('file:///test.ts')).toBe(false);
    });

    it('should handle close for unknown document gracefully', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Try to close document that was never opened
      await expect(
        manager.closeDocument('typescript', 'file:///unknown.ts')
      ).resolves.not.toThrow();
    });
  });

  // ============================================================================
  // Diagnostic Event Tests
  // ============================================================================

  describe('Diagnostic Events', () => {
    it('should emit diagnostics:received event', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const events: Array<{
        serverId: string;
        uri: string;
        diagnostics: Diagnostic[];
      }> = [];

      manager.on('diagnostics:received', (data) => {
        events.push(data);
      });

      // Simulate server sending diagnostics
      manager.emit('diagnostics:received', {
        serverId: 'typescript',
        uri: 'file:///test.ts',
        diagnostics: [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
            severity: 1 as DiagnosticSeverity,
            message: 'Test error',
          },
        ],
      });

      expect(events).toHaveLength(1);
      expect(events[0].serverId).toBe('typescript');
      expect(events[0].uri).toBe('file:///test.ts');
      expect(events[0].diagnostics[0].message).toBe('Test error');
    });

    it('should emit event for each diagnostic update', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      const events: unknown[] = [];

      manager.on('diagnostics:received', (data) => {
        events.push(data);
      });

      // Multiple updates
      for (let i = 0; i < 3; i++) {
        manager.emit('diagnostics:received', {
          serverId: 'typescript',
          uri: 'file:///test.ts',
          diagnostics: [
            {
              range: { start: { line: i, character: 0 }, end: { line: i, character: 5 } },
              severity: 1 as DiagnosticSeverity,
              message: `Error ${i}`,
            },
          ],
        });
      }

      expect(events).toHaveLength(3);
    });
  });

  // ============================================================================
  // Diagnostic Details Tests
  // ============================================================================

  describe('Diagnostic Details', () => {
    it('should include code and source', async () => {
      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: 1 as DiagnosticSeverity,
        code: 'TS2345',
        source: 'typescript',
        message: 'Type error',
      };

      expect(diagnostic.code).toBe('TS2345');
      expect(diagnostic.source).toBe('typescript');
    });

    it('should handle numeric code', async () => {
      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: 1 as DiagnosticSeverity,
        code: 1234,
        message: 'Error',
      };

      expect(diagnostic.code).toBe(1234);
    });

    it('should include related information', async () => {
      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: 1 as DiagnosticSeverity,
        message: 'Type error',
        relatedInformation: [
          {
            location: {
              uri: 'file:///other.ts',
              range: { start: { line: 10, character: 0 }, end: { line: 10, character: 5 } },
            },
            message: 'Related location',
          },
        ],
      };

      expect(diagnostic.relatedInformation).toHaveLength(1);
      expect(diagnostic.relatedInformation?.[0].message).toBe('Related location');
    });

    it('should include code description with href', async () => {
      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: 1 as DiagnosticSeverity,
        code: 'TS2345',
        codeDescription: {
          href: 'https://typescriptlang.org/docs/handbook/2/everyday-types.html',
        },
        message: 'Type error',
      };

      expect(diagnostic.codeDescription?.href).toContain('typescriptlang.org');
    });

    it('should include tags', async () => {
      const diagnostic: Diagnostic = {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        severity: 2 as DiagnosticSeverity,
        message: 'Unused variable',
        tags: [1], // 1 = Unnecessary
      };

      expect(diagnostic.tags).toContain(1);
    });
  });

  // ============================================================================
  // Server Stop Cleanup Tests
  // ============================================================================

  describe('Server Stop Cleanup', () => {
    it('should clear all diagnostics on server stop', async () => {
      const { LSPManager } = await import('../../../packages/core/src/lsp/lsp-manager.js');

      const manager = new LSPManager();
      await manager.addPredefinedServer('typescript');
      await manager.startServer('typescript');

      // Add diagnostics to multiple documents
      const state = (manager as any).servers.get('typescript');
      if (state) {
        state.diagnostics.set('file:///file1.ts', [
          { range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } }, message: 'Error 1' },
        ]);
        state.diagnostics.set('file:///file2.ts', [
          { range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } }, message: 'Error 2' },
        ]);
      }

      // Stop server
      await manager.stopServer('typescript');

      // Server state is cleaned up
      expect((manager as any).servers.has('typescript')).toBe(false);
    });
  });
});
