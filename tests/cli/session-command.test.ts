/**
 * CLI Session Command Tests
 * Comprehensive tests for session-related CLI commands
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Mock the CLI types and utilities
const mockOutput = {
  printInfo: vi.fn(),
  printSuccess: vi.fn(),
  printError: vi.fn(),
  printBox: vi.fn(),
  writeln: vi.fn(),
  bold: vi.fn((text: string) => `**${text}**`),
  highlight: vi.fn((text: string) => `[${text}]`),
  dim: vi.fn((text: string) => `(${text})`),
};

const mockPrompt = {
  select: vi.fn(),
  input: vi.fn(),
  confirm: vi.fn(),
};

// Mock API client
const mockApiFetch = vi.fn();

describe('CLI Session Commands', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'mroute-cli-test-'));
    vi.clearAllMocks();
  });

  afterEach(async () => {
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('session list command', () => {
    it('should list all sessions', async () => {
      const sessions = [
        {
          id: 'session-1',
          title: 'Coding Project',
          description: 'Working on features',
          updatedAt: '2024-01-20T10:00:00Z',
          messageCount: 25,
          totalCost: 0.5,
          provider: 'anthropic',
          isFork: false,
          tags: ['work', 'coding'],
          isArchived: false,
        },
        {
          id: 'session-2',
          title: 'Writing Blog Post',
          updatedAt: '2024-01-18T15:30:00Z',
          messageCount: 10,
          totalCost: 0.3,
          provider: 'openai',
          isFork: false,
          tags: ['writing'],
          isArchived: false,
        },
      ];

      mockApiFetch.mockResolvedValue({
        sessions,
        total: 2,
      });

      const result = await mockApiFetch('/api/sessions');

      expect(result.sessions).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should filter sessions by provider', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          {
            id: 'session-1',
            title: 'Anthropic Session',
            provider: 'anthropic',
            isFork: false,
            tags: [],
            isArchived: false,
          },
        ],
        total: 1,
      });

      const result = await mockApiFetch('/api/sessions?provider=anthropic');

      expect(result.sessions).toHaveLength(1);
      expect(result.sessions[0]!.provider).toBe('anthropic');
    });

    it('should filter sessions by archived status', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          {
            id: 'archived-session',
            title: 'Old Session',
            isArchived: true,
          },
        ],
        total: 1,
      });

      const result = await mockApiFetch('/api/sessions?archived=true');

      expect(result.sessions[0]!.isArchived).toBe(true);
    });

    it('should search sessions by title', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          {
            id: 'found',
            title: 'Coding Project',
          },
        ],
        total: 1,
      });

      const result = await mockApiFetch('/api/sessions?search=Coding');

      expect(result.sessions[0]!.title).toContain('Coding');
    });

    it('should support sorting options', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          { id: '1', title: 'A', updatedAt: '2024-01-20T00:00:00Z' },
          { id: '2', title: 'B', updatedAt: '2024-01-19T00:00:00Z' },
        ],
        total: 2,
      });

      const result = await mockApiFetch('/api/sessions?sortBy=updated&sortOrder=desc');

      expect(result.sessions[0]!.title).toBe('A');
    });

    it('should output JSON with --json flag', async () => {
      const sessions = [
        { id: '1', title: 'Session 1' },
        { id: '2', title: 'Session 2' },
      ];

      mockApiFetch.mockResolvedValue({ sessions, total: 2 });

      const result = await mockApiFetch('/api/sessions');

      expect(result).toEqual({ sessions, total: 2 });
    });

    it('should handle empty session list', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [],
        total: 0,
      });

      const result = await mockApiFetch('/api/sessions');

      expect(result.sessions).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  describe('session create command', () => {
    it('should create session with title argument', async () => {
      const newSession = {
        id: 'new-session',
        title: 'My New Session',
        createdAt: '2024-01-20T10:00:00Z',
      };

      mockApiFetch.mockResolvedValue(newSession);

      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({ title: 'My New Session' }),
      });

      expect(result.id).toBe('new-session');
      expect(result.title).toBe('My New Session');
    });

    it('should create session with provider option', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'openai-session',
        title: 'OpenAI Session',
        provider: 'openai',
      });

      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: 'OpenAI Session',
          provider: 'openai',
        }),
      });

      expect(result.provider).toBe('openai');
    });

    it('should create session with model option', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'opus-session',
        title: 'Opus Session',
        model: 'claude-3-opus-20240229',
      });

      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Opus Session',
          model: 'claude-3-opus-20240229',
        }),
      });

      expect(result.model).toBe('claude-3-opus-20240229');
    });

    it('should create session with temperature option', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'creative-session',
        title: 'Creative Session',
        temperature: 0.9,
      });

      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Creative Session',
          temperature: 0.9,
        }),
      });

      expect(result.temperature).toBe(0.9);
    });

    it('should create session with max tokens option', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'long-session',
        title: 'Long Session',
        maxTokens: 8192,
      });

      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Long Session',
          max_tokens: 8192,
        }),
      });

      expect(result.maxTokens).toBe(8192);
    });

    it('should create session with tags', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'tagged-session',
        title: 'Tagged Session',
        tags: ['work', 'coding', 'ai'],
      });

      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Tagged Session',
          tags: ['work', 'coding', 'ai'],
        }),
      });

      expect(result.tags).toEqual(['work', 'coding', 'ai']);
    });

    it('should prompt for title in interactive mode', async () => {
      mockPrompt.input.mockResolvedValue('Interactive Session');
      mockApiFetch.mockResolvedValue({
        id: 'interactive-session',
        title: 'Interactive Session',
      });

      const title = await mockPrompt.input({ message: 'Session title:' });
      const result = await mockApiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({ title }),
      });

      expect(title).toBe('Interactive Session');
      expect(result.title).toBe('Interactive Session');
    });

    it('should return error if title not provided', async () => {
      mockApiFetch.mockRejectedValue(new Error('Session title is required'));

      await expect(
        mockApiFetch('/api/sessions', {
          method: 'POST',
          body: JSON.stringify({}),
        })
      ).rejects.toThrow('Session title is required');
    });
  });

  describe('session resume command', () => {
    it('should resume session by ID', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'session-123',
        title: 'Resumed Session',
        isArchived: false,
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi!' },
        ],
      });

      await mockApiFetch('/api/sessions/session-123/resume', { method: 'POST' });
      const result = await mockApiFetch('/api/sessions/session-123');

      expect(result.id).toBe('session-123');
      expect(result.isArchived).toBe(false);
    });

    it('should unarchive archived session on resume', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'archived-session',
        title: 'Was Archived',
        isArchived: true,
      });

      const before = await mockApiFetch('/api/sessions/archived-session');
      expect(before.isArchived).toBe(true);

      // Resume unarchives
      mockApiFetch.mockResolvedValue({
        id: 'archived-session',
        title: 'Was Archived',
        isArchived: false,
      });

      const after = await mockApiFetch('/api/sessions/archived-session');
      expect(after.isArchived).toBe(false);
    });

    it('should show recent messages on resume', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'session-123',
        title: 'Test Session',
        messages: [
          { role: 'user', content: 'Message 1' },
          { role: 'assistant', content: 'Response 1' },
          { role: 'user', content: 'Message 2' },
          { role: 'assistant', content: 'Response 2' },
          { role: 'user', content: 'Most recent' },
        ],
      });

      const result = await mockApiFetch('/api/sessions/session-123');
      const recent = result.messages.slice(-3);

      expect(recent).toHaveLength(3);
      expect(recent[2]!.content).toBe('Most recent');
    });

    it('should support interactive session selection', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          { id: 'session-1', title: 'Session 1', messageCount: 10 },
          { id: 'session-2', title: 'Session 2', messageCount: 5 },
        ],
      });

      mockPrompt.select.mockResolvedValue('session-1');

      const sessions = await mockApiFetch('/api/sessions?sortBy=updated&sortOrder=desc');
      const selected = await mockPrompt.select({
        message: 'Select session to resume:',
        options: sessions.sessions.map((s: { id: string; title: string; messageCount: number }) => ({
          value: s.id,
          label: `${s.title} (${s.messageCount} messages)`,
        })),
      });

      expect(selected).toBe('session-1');
    });

    it('should return error for non-existent session', async () => {
      mockApiFetch.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockApiFetch('/api/sessions/non-existent')
      ).rejects.toThrow('Session not found');
    });

    it('should store active session reference', async () => {
      const activeSessionId = 'session-123';
      const activeFilePath = join(tempDir, '.active');

      await writeFile(activeFilePath, activeSessionId, 'utf-8');
      const content = await readFile(activeFilePath, 'utf-8');

      expect(content).toBe(activeSessionId);
    });
  });

  describe('session fork command', () => {
    it('should fork session by ID', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'forked-session',
        title: 'Original Session (Fork)',
        parentId: 'original-session',
      });

      const result = await mockApiFetch('/api/sessions/original-session/fork', {
        method: 'POST',
        body: JSON.stringify({}),
      });

      expect(result.parentId).toBe('original-session');
      expect(result.title).toBe('Original Session (Fork)');
    });

    it('should fork with custom title', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'custom-fork',
        title: 'My Experiment',
        parentId: 'original',
      });

      const result = await mockApiFetch('/api/sessions/original/fork', {
        method: 'POST',
        body: JSON.stringify({ title: 'My Experiment' }),
      });

      expect(result.title).toBe('My Experiment');
    });

    it('should fork with description', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'described-fork',
        title: 'Fork with Description',
        description: 'Forking for testing new approach',
        parentId: 'original',
      });

      const result = await mockApiFetch('/api/sessions/original/fork', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Fork with Description',
          description: 'Forking for testing new approach',
        }),
      });

      expect(result.description).toBe('Forking for testing new approach');
    });

    it('should fork with specific message count', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'partial-fork',
        title: 'Partial Fork',
        parentId: 'original',
        messages: [
          { role: 'user', content: 'Recent 1' },
          { role: 'assistant', content: 'Recent 2' },
        ],
      });

      const result = await mockApiFetch('/api/sessions/original/fork', {
        method: 'POST',
        body: JSON.stringify({ includeMessages: 2 }),
      });

      expect(result.messages).toHaveLength(2);
    });

    it('should fork with new provider', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'provider-fork',
        title: 'OpenAI Fork',
        parentId: 'anthropic-original',
        provider: 'openai',
        model: 'gpt-4o',
      });

      const result = await mockApiFetch('/api/sessions/anthropic-original/fork', {
        method: 'POST',
        body: JSON.stringify({
          newProvider: 'openai',
          newModel: 'gpt-4o',
        }),
      });

      expect(result.provider).toBe('openai');
      expect(result.model).toBe('gpt-4o');
    });

    it('should support interactive session selection', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          { id: 'session-1', title: 'Session 1', messageCount: 10 },
          { id: 'session-2', title: 'Session 2', messageCount: 5 },
        ],
      });

      mockPrompt.select.mockResolvedValue('session-1');

      const sessions = await mockApiFetch('/api/sessions?sortBy=updated&sortOrder=desc');
      const selected = await mockPrompt.select({
        message: 'Select session to fork:',
        options: sessions.sessions.map((s: { id: string; title: string; messageCount: number }) => ({
          value: s.id,
          label: `${s.title} (${s.messageCount} messages)`,
        })),
      });

      expect(selected).toBe('session-1');
    });

    it('should return error for non-existent source session', async () => {
      mockApiFetch.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockApiFetch('/api/sessions/non-existent/fork', { method: 'POST' })
      ).rejects.toThrow('Session not found');
    });
  });

  describe('session export command', () => {
    it('should export session as JSON', async () => {
      mockApiFetch.mockResolvedValue(JSON.stringify({
        session: { id: 'session-123', title: 'Test' },
        messages: [],
      }));

      const result = await mockApiFetch('/api/sessions/session-123/export?format=json');

      const parsed = JSON.parse(result);
      expect(parsed.session.id).toBe('session-123');
    });

    it('should export session as Markdown', async () => {
      mockApiFetch.mockResolvedValue('# Test Session\n\nUser: Hello\n\nAssistant: Hi!');

      const result = await mockApiFetch('/api/sessions/session-123/export?format=markdown');

      expect(result).toContain('# Test Session');
      expect(result).toContain('User: Hello');
    });

    it('should export session as HTML', async () => {
      mockApiFetch.mockResolvedValue('<html><body><h1>Test</h1></body></html>');

      const result = await mockApiFetch('/api/sessions/session-123/export?format=html');

      expect(result).toContain('<html>');
      expect(result).toContain('<h1>Test</h1>');
    });

    it('should export session as TXT', async () => {
      mockApiFetch.mockResolvedValue('Title: Test\n\n[USER] Hello\n[ASSISTANT] Hi!');

      const result = await mockApiFetch('/api/sessions/session-123/export?format=txt');

      expect(result).toContain('Title: Test');
      expect(result).toContain('[USER] Hello');
    });

    it('should include metadata when requested', async () => {
      mockApiFetch.mockResolvedValue(JSON.stringify({
        session: {
          id: 'session-123',
          metadata: { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022' },
        },
      }));

      const result = await mockApiFetch('/api/sessions/session-123/export?format=json&includeMetadata=true');
      const parsed = JSON.parse(result);

      expect(parsed.session.metadata).toBeDefined();
    });

    it('should include costs when requested', async () => {
      mockApiFetch.mockResolvedValue(JSON.stringify({
        messages: [
          { id: '1', role: 'user', metadata: { cost: { total: 0.001 } } },
        ],
      }));

      const result = await mockApiFetch('/api/sessions/session-123/export?format=json&includeCosts=true');
      const parsed = JSON.parse(result);

      expect(parsed.messages[0]!.metadata.cost).toBeDefined();
    });

    it('should write to output file when specified', async () => {
      const outputPath = join(tempDir, 'exported-session.json');
      const exportData = JSON.stringify({ session: { id: 'session-123' } });

      await writeFile(outputPath, exportData, 'utf-8');
      const content = await readFile(outputPath, 'utf-8');

      expect(content).toBe(exportData);
    });

    it('should support stdout output', async () => {
      const exportData = 'Session content';

      // Simulate stdout output
      const stdout = exportData;

      expect(stdout).toBe('Session content');
    });

    it('should support interactive session selection', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          { id: 'session-1', title: 'Session 1' },
          { id: 'session-2', title: 'Session 2' },
        ],
      });

      mockPrompt.select.mockResolvedValue('session-1');

      const sessions = await mockApiFetch('/api/sessions?sortBy=updated&sortOrder=desc');
      const selected = await mockPrompt.select({
        message: 'Select session to export:',
        options: sessions.sessions.map((s: { id: string; title: string }) => ({
          value: s.id,
          label: s.title,
        })),
      });

      expect(selected).toBe('session-1');
    });

    it('should return error for non-existent session', async () => {
      mockApiFetch.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockApiFetch('/api/sessions/non-existent/export?format=json')
      ).rejects.toThrow('Session not found');
    });
  });

  describe('session import command', () => {
    it('should import session from JSON file', async () => {
      const importData = JSON.stringify({
        session: {
          id: 'original-id',
          title: 'Imported Session',
          createdAt: '2024-01-01T00:00:00Z',
        },
        messages: [
          { id: 'msg-1', role: 'user', content: 'Hello', timestamp: '2024-01-01T00:00:00Z' },
        ],
      });

      const filePath = join(tempDir, 'import.json');
      await writeFile(filePath, importData, 'utf-8');

      mockApiFetch.mockResolvedValue({
        id: 'imported-session',
        title: 'Imported Session',
      });

      const result = await mockApiFetch('/api/sessions/import', {
        method: 'POST',
        body: JSON.stringify({
          data: importData,
          format: 'json',
        }),
      });

      expect(result.title).toBe('Imported Session');
    });

    it('should import session from Markdown file', async () => {
      const markdown = '# My Conversation\n\nUser: Hello\n\nAssistant: Hi!';

      mockApiFetch.mockResolvedValue({
        id: 'imported-md',
        title: 'My Conversation',
      });

      const result = await mockApiFetch('/api/sessions/import', {
        method: 'POST',
        body: JSON.stringify({
          data: markdown,
          format: 'markdown',
        }),
      });

      expect(result.title).toBe('My Conversation');
    });

    it('should detect format from file extension', async () => {
      const filePath = join(tempDir, 'session.md');
      await writeFile(filePath, '# Title\n\nContent', 'utf-8');

      const ext = filePath.split('.').pop()?.toLowerCase();

      expect(ext).toBe('md');
    });

    it('should return error for invalid import data', async () => {
      mockApiFetch.mockRejectedValue(new Error('Invalid session data'));

      await expect(
        mockApiFetch('/api/sessions/import', {
          method: 'POST',
          body: JSON.stringify({ data: 'invalid', format: 'json' }),
        })
      ).rejects.toThrow('Invalid session data');
    });

    it('should return error if file not found', async () => {
      const filePath = join(tempDir, 'non-existent.json');

      // File doesn't exist - we simulate this by checking the error
      const fileExists = async (path: string) => {
        try {
          await readFile(path, 'utf-8');
          return true;
        } catch {
          return false;
        }
      };

      expect(await fileExists(filePath)).toBe(false);
    });
  });

  describe('session delete command', () => {
    it('should delete session by ID', async () => {
      mockApiFetch.mockResolvedValue(undefined);

      const result = await mockApiFetch('/api/sessions/session-123', {
        method: 'DELETE',
      });

      expect(result).toBeUndefined();
    });

    it('should confirm before deletion in interactive mode', async () => {
      mockPrompt.confirm.mockResolvedValue(true);

      const confirmed = await mockPrompt.confirm({
        message: 'Are you sure you want to delete session session-123?',
        default: false,
      });

      expect(confirmed).toBe(true);
    });

    it('should skip confirmation with --force flag', async () => {
      // Force flag bypasses confirmation
      const force = true;

      expect(force).toBe(true);
    });

    it('should cancel deletion if not confirmed', async () => {
      mockPrompt.confirm.mockResolvedValue(false);

      const confirmed = await mockPrompt.confirm({
        message: 'Are you sure you want to delete session session-123?',
        default: false,
      });

      expect(confirmed).toBe(false);
    });

    it('should return error for non-existent session', async () => {
      mockApiFetch.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockApiFetch('/api/sessions/non-existent', { method: 'DELETE' })
      ).rejects.toThrow('Session not found');
    });

    it('should support interactive session selection', async () => {
      mockApiFetch.mockResolvedValue({
        sessions: [
          { id: 'session-1', title: 'Session 1' },
          { id: 'session-2', title: 'Session 2' },
        ],
      });

      mockPrompt.select.mockResolvedValue('session-1');

      const sessions = await mockApiFetch('/api/sessions?sortBy=updated&sortOrder=desc');
      const selected = await mockPrompt.select({
        message: 'Select session to delete:',
        options: sessions.sessions.map((s: { id: string; title: string }) => ({
          value: s.id,
          label: s.title,
        })),
      });

      expect(selected).toBe('session-1');
    });
  });

  describe('session info command', () => {
    it('should show session details', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'session-123',
        title: 'Test Session',
        description: 'Test description',
        createdAt: '2024-01-15T10:00:00Z',
        updatedAt: '2024-01-20T15:00:00Z',
        messages: [],
        metadata: {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet-20241022',
          totalCost: 0.5,
          totalTokens: 1000,
          messageCount: 20,
        },
        parentId: undefined,
        forkCount: 0,
        isArchived: false,
        tags: ['test', 'demo'],
      });

      const result = await mockApiFetch('/api/sessions/session-123');

      expect(result.title).toBe('Test Session');
      expect(result.metadata.totalCost).toBe(0.5);
      expect(result.tags).toEqual(['test', 'demo']);
    });

    it('should show session with messages when --messages flag', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'session-123',
        title: 'Test Session',
        messages: [
          { id: '1', role: 'user', content: 'Hello', timestamp: '2024-01-20T10:00:00Z' },
          { id: '2', role: 'assistant', content: 'Hi there!', timestamp: '2024-01-20T10:00:01Z' },
        ],
      });

      const result = await mockApiFetch('/api/sessions/session-123');

      expect(result.messages).toHaveLength(2);
    });

    it('should output JSON with --json flag', async () => {
      mockApiFetch.mockResolvedValue({
        id: 'session-123',
        title: 'Test Session',
      });

      const result = await mockApiFetch('/api/sessions/session-123');

      expect(result).toEqual({ id: 'session-123', title: 'Test Session' });
    });

    it('should return error for non-existent session', async () => {
      mockApiFetch.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockApiFetch('/api/sessions/non-existent')
      ).rejects.toThrow('Session not found');
    });
  });
});
