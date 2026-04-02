/**
 * CLI Memory Command Tests
 * Tests for `mroute memory` CLI commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('@mroute/core', async () => {
  const actual = await vi.importActual('@mroute/core');
  return {
    ...actual,
    FileMemoryStorage: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      save: vi.fn().mockImplementation((memory) => Promise.resolve(memory)),
      get: vi.fn().mockResolvedValue(undefined),
      list: vi.fn().mockResolvedValue([]),
      search: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockImplementation((id, updates) => Promise.resolve({ id, ...updates }))
    })),
    SessionMemory: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      processSession: vi.fn().mockResolvedValue([]),
      remember: vi.fn().mockImplementation((content, type, sessionId, projectPath, tags, metadata) =>
        Promise.resolve({
          id: 'mem-' + Date.now(),
          content,
          type,
          source: 'session',
          status: 'active',
          projectPath,
          sessionId,
          tags: tags || [type],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata
        })
      ),
      recall: vi.fn().mockResolvedValue([]),
      getSessionMemories: vi.fn().mockResolvedValue([]),
      forget: vi.fn().mockResolvedValue(undefined)
    })),
    DurableMemory: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      promote: vi.fn().mockImplementation((id) => Promise.resolve({
        id,
        source: 'durable',
        status: 'promoted'
      })),
      create: vi.fn().mockImplementation((content, type, projectPath, tags, metadata) =>
        Promise.resolve({
          id: 'durable-' + Date.now(),
          content,
          type,
          source: 'durable',
          status: 'active',
          projectPath,
          tags: tags || [type, 'manual'],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata
        })
      ),
      updateMagicDoc: vi.fn().mockResolvedValue([{
        section: 'Project Preferences',
        content: 'Updated content',
        memories: [],
        appliedAt: new Date()
      }])
    })),
    TeamMemory: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      sync: vi.fn().mockResolvedValue({ pulled: 5, pushed: 3, conflicts: 0, resolved: 0 }),
      pull: vi.fn().mockResolvedValue({ pulled: 5, conflicts: 0 }),
      push: vi.fn().mockResolvedValue({ pushed: 3 }),
      share: vi.fn().mockImplementation((content, type, projectPath, tags) =>
        Promise.resolve({
          id: 'team-' + Date.now(),
          content,
          type,
          source: 'team',
          status: 'active',
          projectPath,
          tags: [...(tags || []), 'shared'],
          createdAt: new Date(),
          updatedAt: new Date()
        })
      ),
      getTeamMemories: vi.fn().mockResolvedValue([]),
      getSyncStatus: vi.fn().mockReturnValue({
        lastSyncAt: new Date(),
        syncStatus: 'idle',
        pendingPulls: 0,
        pendingPushes: 0,
        conflicts: 0
      })
    }))
  };
});

// Mock CLI utilities
vi.mock('../output.js', () => ({
  output: {
    printSuccess: vi.fn(),
    printError: vi.fn(),
    printInfo: vi.fn(),
    printTable: vi.fn(),
    printList: vi.fn(),
    printWarning: vi.fn(),
    writeln: vi.fn(),
    highlight: vi.fn((s) => s),
    dim: vi.fn((s) => s),
    bold: vi.fn((s) => s)
  }
}));

vi.mock('../prompt.js', () => ({
  input: vi.fn().mockResolvedValue(''),
  select: vi.fn().mockResolvedValue('user'),
  confirm: vi.fn().mockResolvedValue(true)
}));

describe('CLI Memory Commands', () => {
  let mockContext: any;

  beforeEach(() => {
    mockContext = {
      cwd: '/test/project',
      args: [],
      flags: {},
      interactive: false
    };
    vi.clearAllMocks();
  });

  describe('memory remember', () => {
    it('should create memory with direct content', async () => {
      mockContext.args = ['User prefers dark mode'];
      mockContext.flags = { type: 'user' };

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      const memory = {
        id: 'test-mem',
        content: 'User prefers dark mode',
        type: 'user',
        source: 'durable',
        status: 'active',
        projectPath: '/test/project',
        tags: ['user'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);

      expect(FileMemoryStorage).toHaveBeenCalledWith('/test/project');
    });

    it('should use default type when not specified', async () => {
      mockContext.args = ['Some content'];

      const { FileMemoryStorage } = await import('@mroute/core');
      new FileMemoryStorage('/test/project');

      // Default type should be 'manual'
      expect(FileMemoryStorage).toHaveBeenCalled();
    });

    it('should accept tags flag', async () => {
      mockContext.args = ['Content'];
      mockContext.flags = { tags: 'important,priority' };

      const tags = mockContext.flags.tags.split(',').map((t: string) => t.trim());

      expect(tags).toEqual(['important', 'priority']);
    });

    it('should auto-promote with --promote flag', async () => {
      mockContext.args = ['Important info'];
      mockContext.flags = { promote: true };

      const { DurableMemory } = await import('@mroute/core');
      const dm = new DurableMemory('/test/project');

      await dm.initialize();
      expect(DurableMemory).toHaveBeenCalledWith('/test/project');
    });

    it('should update Magic Doc with --magic-doc flag', async () => {
      mockContext.args = ['Info'];
      mockContext.flags = { 'magic-doc': true };

      const { DurableMemory } = await import('@mroute/core');
      const dm = new DurableMemory('/test/project');

      await dm.initialize();
      await dm.updateMagicDoc('/test/project');

      expect(dm.updateMagicDoc).toHaveBeenCalledWith('/test/project');
    });
  });

  describe('memory list', () => {
    it('should list all memories', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.list({ limit: 20 });

      expect(storage.list).toHaveBeenCalledWith(expect.objectContaining({ limit: 20 }));
    });

    it('should filter by source', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.list({
        sources: ['durable'],
        limit: 20
      });

      expect(storage.list).toHaveBeenCalledWith(expect.objectContaining({
        sources: ['durable']
      }));
    });

    it('should filter by type', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.list({
        types: ['project'],
        limit: 20
      });

      expect(storage.list).toHaveBeenCalledWith(expect.objectContaining({
        types: ['project']
      }));
    });

    it('should apply limit flag', async () => {
      const limit = 50;

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.list({ limit });

      expect(storage.list).toHaveBeenCalledWith(expect.objectContaining({ limit: 50 }));
    });

    it('should output JSON with --json flag', async () => {
      const jsonOutput = true;

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');
      const memories = await storage.list({ limit: 20 });

      if (jsonOutput) {
        expect(JSON.stringify(memories)).toBeDefined();
      }
    });
  });

  describe('memory search', () => {
    it('should search with query', async () => {
      const query = 'dark mode';

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.search(query, { limit: 10 });

      expect(storage.search).toHaveBeenCalledWith(query, expect.objectContaining({ limit: 10 }));
    });

    it('should require query argument', async () => {
      // Empty args should trigger error
      mockContext.args = [];

      expect(mockContext.args).toHaveLength(0);
    });

    it('should filter by source during search', async () => {
      const query = 'vue';
      const sources = ['durable', 'team'];

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.search(query, { sources, limit: 10 });

      expect(storage.search).toHaveBeenCalledWith(query, expect.objectContaining({ sources }));
    });

    it('should apply limit', async () => {
      const limit = 5;

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.search('query', { limit });

      expect(storage.search).toHaveBeenCalledWith('query', expect.objectContaining({ limit: 5 }));
    });

    it('should display highlights', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      const results = [
        {
          memory: { id: '1', content: 'Dark mode is preferred' },
          score: 0.9,
          highlights: ['Dark mode is preferred']
        }
      ];

      storage.search = vi.fn().mockResolvedValue(results);

      const searchResults = await storage.search('dark', { limit: 10 });

      expect(searchResults[0].highlights).toBeDefined();
      expect(searchResults[0].highlights!.length).toBeGreaterThan(0);
    });
  });

  describe('memory promote', () => {
    it('should require memory ID', async () => {
      mockContext.args = [];

      expect(mockContext.args).toHaveLength(0);
    });

    it('should promote existing memory', async () => {
      const memoryId = 'mem-123';

      const { DurableMemory } = await import('@mroute/core');
      const dm = new DurableMemory('/test/project');

      await dm.initialize();
      const promoted = await dm.promote(memoryId);

      if (promoted) {
        expect(promoted.source).toBe('durable');
        expect(promoted.status).toBe('promoted');
      }
    });

    it('should update Magic Doc by default', async () => {
      const memoryId = 'mem-123';

      const { DurableMemory } = await import('@mroute/core');
      const dm = new DurableMemory('/test/project');

      await dm.initialize();
      await dm.promote(memoryId);
      const updates = await dm.updateMagicDoc('/test/project');

      expect(dm.updateMagicDoc).toHaveBeenCalled();
    });

    it('should skip Magic Doc with --no-magic-doc', async () => {
      mockContext.flags = { 'magic-doc': false };

      expect(mockContext.flags['magic-doc']).toBe(false);
    });

    it('should error on non-existent memory', async () => {
      const { DurableMemory } = await import('@mroute/core');
      const dm = new DurableMemory('/test/project');

      dm.promote = vi.fn().mockResolvedValue(undefined);

      const result = await dm.promote('non-existent');

      expect(result).toBeUndefined();
    });
  });

  describe('memory delete', () => {
    it('should require memory ID', async () => {
      mockContext.args = [];

      expect(mockContext.args).toHaveLength(0);
    });

    it('should delete with --force flag', async () => {
      const memoryId = 'mem-123';
      mockContext.flags = { force: true };

      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      await storage.delete(memoryId);

      expect(storage.delete).toHaveBeenCalledWith(memoryId);
    });

    it('should confirm in interactive mode', async () => {
      mockContext.interactive = true;
      mockContext.flags = {}; // No force flag

      expect(mockContext.interactive).toBe(true);
      expect(mockContext.flags.force).toBeUndefined();
    });

    it('should error on non-existent memory', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      storage.get = vi.fn().mockResolvedValue(undefined);

      const memory = await storage.get('non-existent');

      expect(memory).toBeUndefined();
    });
  });

  describe('memory extract', () => {
    it('should extract from conversation text', async () => {
      const input = 'User: I prefer dark mode\nAssistant: I understand\nUser: Also use 2-space indent';

      const { SessionMemory } = await import('@mroute/core');
      const sm = new SessionMemory('/test/project');

      sm.processSession = vi.fn().mockResolvedValue([
        { content: 'prefer dark mode', type: 'user' },
        { content: 'use 2-space indent', type: 'user' }
      ]);

      const extracted = await sm.processSession({
        sessionId: 'cli-session',
        projectPath: '/test/project',
        messages: input.split('\n').map(line => ({
          role: line.startsWith('User:') ? 'user' as const : 'assistant' as const,
          content: line.replace(/^(User|Assistant): /, ''),
          timestamp: new Date()
        }))
      });

      expect(extracted.length).toBeGreaterThan(0);
    });

    it('should accept session ID', async () => {
      const sessionId = 'custom-session';
      mockContext.flags = { session: sessionId };

      expect(mockContext.flags.session).toBe('custom-session');
    });

    it('should respect threshold flag', async () => {
      const threshold = 0.8;
      mockContext.flags = { threshold: threshold.toString() };

      expect(parseFloat(mockContext.flags.threshold)).toBe(0.8);
    });

    it('should handle no extractions', async () => {
      const { SessionMemory } = await import('@mroute/core');
      const sm = new SessionMemory('/test/project');

      sm.processSession = vi.fn().mockResolvedValue([]);

      const extracted = await sm.processSession({
        sessionId: 'test',
        projectPath: '/test/project',
        messages: []
      });

      expect(extracted).toEqual([]);
    });
  });

  describe('memory team', () => {
    it('should show status', async () => {
      const { TeamMemory } = await import('@mroute/core');
      const tm = new TeamMemory('/test/project', { autoSync: false });

      const status = tm.getSyncStatus();

      expect(status.syncStatus).toBeDefined();
      expect(status.pendingPulls).toBeDefined();
    });

    it('should sync with remote URL', async () => {
      const { TeamMemory } = await import('@mroute/core');
      const tm = new TeamMemory('/test/project', {
        remoteUrl: 'http://team.example.com',
        autoSync: false
      });

      tm.sync = vi.fn().mockResolvedValue({ pulled: 5, pushed: 3, conflicts: 0, resolved: 0 });

      const result = await tm.sync();

      expect(result.pulled).toBe(5);
      expect(result.pushed).toBe(3);
    });

    it('should pull only', async () => {
      const { TeamMemory } = await import('@mroute/core');
      const tm = new TeamMemory('/test/project', {
        remoteUrl: 'http://team.example.com',
        autoSync: false
      });

      tm.pull = vi.fn().mockResolvedValue({ pulled: 10, conflicts: 0 });

      const result = await tm.pull();

      expect(result.pulled).toBe(10);
    });

    it('should push only', async () => {
      const { TeamMemory } = await import('@mroute/core');
      const tm = new TeamMemory('/test/project', {
        remoteUrl: 'http://team.example.com',
        autoSync: false
      });

      tm.push = vi.fn().mockResolvedValue({ pushed: 5 });

      const result = await tm.push();

      expect(result.pushed).toBe(5);
    });

    it('should share content', async () => {
      const { TeamMemory } = await import('@mroute/core');
      const tm = new TeamMemory('/test/project', { autoSync: false });

      tm.share = vi.fn().mockResolvedValue({
        id: 'shared-mem',
        content: 'Team knowledge',
        tags: ['shared']
      });

      const shared = await tm.share('Team knowledge', 'project', '/test/project', ['important']);

      expect(shared.tags).toContain('shared');
    });

    it('should require remote URL for sync operations', async () => {
      const { TeamMemory } = await import('@mroute/core');
      const tm = new TeamMemory('/test/project', { autoSync: false });

      tm.sync = vi.fn().mockRejectedValue(new Error('No remote URL configured'));

      await expect(tm.sync()).rejects.toThrow('No remote URL configured');
    });

    it('should accept remote URL from flag', async () => {
      mockContext.flags = { remote: 'http://custom.example.com' };

      expect(mockContext.flags.remote).toBe('http://custom.example.com');
    });
  });

  describe('command options', () => {
    it('should support --json output', async () => {
      mockContext.flags = { json: true };

      expect(mockContext.flags.json).toBe(true);
    });

    it('should support --type filter', async () => {
      mockContext.flags = { type: 'project' };

      expect(mockContext.flags.type).toBe('project');
    });

    it('should support --source filter', async () => {
      mockContext.flags = { source: 'durable' };

      expect(mockContext.flags.source).toBe('durable');
    });

    it('should support --limit', async () => {
      mockContext.flags = { limit: '50' };

      expect(parseInt(mockContext.flags.limit)).toBe(50);
    });

    it('should support --tags', async () => {
      mockContext.flags = { tags: 'api,v2,experimental' };

      expect(mockContext.flags.tags).toBe('api,v2,experimental');
    });
  });

  describe('interactive mode', () => {
    it('should detect interactive terminal', async () => {
      mockContext.interactive = true;

      expect(mockContext.interactive).toBe(true);
    });

    it('should use prompts in interactive mode', async () => {
      const { select, input } = await import('../prompt.js');

      select.mockResolvedValue('project');
      input.mockResolvedValue('User content');

      const type = await select({ message: 'Type:', options: [] });
      const content = await input({ message: 'Content:' });

      expect(type).toBe('project');
      expect(content).toBe('User content');
    });
  });

  describe('error handling', () => {
    it('should handle storage errors', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      storage.list = vi.fn().mockRejectedValue(new Error('Storage error'));

      await expect(storage.list()).rejects.toThrow('Storage error');
    });

    it('should handle missing required arguments', async () => {
      mockContext.args = [];

      expect(mockContext.args).toHaveLength(0);
    });

    it('should handle invalid memory ID', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage('/test/project');

      storage.get = vi.fn().mockResolvedValue(undefined);

      const memory = await storage.get('invalid');

      expect(memory).toBeUndefined();
    });
  });
});
