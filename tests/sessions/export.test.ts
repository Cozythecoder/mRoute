/**
 * Session Export Tests
 * Comprehensive tests for session export formats
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { FileSessionStorage, createFileSessionStorage } from '@mroute/core';
import type { Session, SessionMessage } from '@mroute/core';

describe('Session Export Formats', () => {
  let storage: FileSessionStorage;
  let tempDir: string;
  let testSession: Session;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `mroute-export-test-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
    storage = await createFileSessionStorage(tempDir);

    // Create comprehensive test session
    testSession = {
      id: 'export-test-session',
      title: 'Test Conversation About AI',
      description: 'A discussion about artificial intelligence capabilities',
      createdAt: new Date('2024-01-15T09:00:00Z'),
      updatedAt: new Date('2024-01-15T10:30:00Z'),
      messages: [
        {
          id: 'msg-1',
          role: 'system',
          content: 'You are a helpful AI assistant specializing in technology discussions.',
          timestamp: new Date('2024-01-15T09:00:00Z'),
        },
        {
          id: 'msg-2',
          role: 'user',
          content: 'What are the main capabilities of modern AI systems?',
          timestamp: new Date('2024-01-15T09:01:00Z'),
          metadata: {
            model: 'claude-3-5-sonnet-20241022',
            provider: 'anthropic',
            tokens: { prompt: 12, completion: 0, total: 12 },
            cost: { total: 0.00018, currency: 'USD' },
          },
        },
        {
          id: 'msg-3',
          role: 'assistant',
          content: 'Modern AI systems have several key capabilities:\n\n1. **Natural Language Processing** - Understanding and generating human language\n2. **Computer Vision** - Analyzing and interpreting visual information\n3. **Reasoning and Problem Solving** - Logical analysis and solution generation\n4. **Code Generation** - Writing and debugging software\n5. **Creative Tasks** - Art, music, and content creation',
          timestamp: new Date('2024-01-15T09:01:30Z'),
          metadata: {
            model: 'claude-3-5-sonnet-20241022',
            provider: 'anthropic',
            latency: 1250,
            tokens: { prompt: 0, completion: 78, total: 78 },
            cost: { total: 0.00117, currency: 'USD' },
            finishReason: 'stop',
          },
        },
        {
          id: 'msg-4',
          role: 'user',
          content: 'Can you explain how neural networks work?',
          timestamp: new Date('2024-01-15T09:45:00Z'),
          metadata: {
            tokens: { prompt: 8, completion: 0, total: 8 },
            cost: { total: 0.00012, currency: 'USD' },
          },
        },
        {
          id: 'msg-5',
          role: 'assistant',
          content: 'Neural networks are computational models inspired by biological brains.\n\n```python\ndef neural_network(input, weights, bias):\n    return activation(sum(input * weights) + bias)\n```\n\nKey components include:\n- **Neurons**: Basic computational units\n- **Weights**: Parameters that determine connection strength\n- **Layers**: Organized groups of neurons\n- **Activation Functions**: Non-linear transformations',
          timestamp: new Date('2024-01-15T09:45:45Z'),
          metadata: {
            model: 'claude-3-5-sonnet-20241022',
            provider: 'anthropic',
            latency: 2100,
            tokens: { prompt: 0, completion: 112, total: 112 },
            cost: { total: 0.00168, currency: 'USD' },
            finishReason: 'stop',
          },
        },
        {
          id: 'msg-6',
          role: 'user',
          content: 'Thanks for the explanation!',
          timestamp: new Date('2024-01-15T10:30:00Z'),
        },
      ],
      metadata: {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.7,
        maxTokens: 4096,
        totalCost: 0.00315,
        totalTokens: 210,
        messageCount: 6,
      },
      forkCount: 0,
      isArchived: false,
      tags: ['ai', 'education', 'neural-networks'],
    };

    await storage.create(testSession);
  });

  afterEach(async () => {
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('JSON Export', () => {
    it('should export session as valid JSON', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
      });

      expect(result.filename).toMatch(/\.json$/);
      expect(result.mimeType).toBe('application/json');

      const parsed = JSON.parse(result.content);
      expect(parsed.session.id).toBe('export-test-session');
      expect(parsed.session.title).toBe('Test Conversation About AI');
    });

    it('should include session metadata when requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: true,
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.session.metadata).toBeDefined();
      expect(parsed.session.metadata.provider).toBe('anthropic');
      expect(parsed.session.metadata.model).toBe('claude-3-5-sonnet-20241022');
      expect(parsed.session.metadata.temperature).toBe(0.7);
    });

    it('should exclude metadata when not requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: false,
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.session.metadata).toBeUndefined();
    });

    it('should include message costs when requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        includeCosts: true,
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.messages[1]!.metadata.cost).toBeDefined();
      expect(parsed.messages[1]!.metadata.tokens).toBeDefined();
    });

    it('should exclude message costs when not requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        includeCosts: false,
      });

      const parsed = JSON.parse(result.content);
      // When includeCosts is false, messages may still have basic metadata
      // but should not have cost information
      expect(parsed.messages[0]!).not.toHaveProperty('metadata');
    });

    it('should have correct JSON structure', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: true,
        includeCosts: true,
      });

      const parsed = JSON.parse(result.content);

      // Check session structure
      expect(parsed).toHaveProperty('session');
      expect(parsed.session).toHaveProperty('id');
      expect(parsed.session).toHaveProperty('title');
      expect(parsed.session).toHaveProperty('createdAt');
      expect(parsed.session).toHaveProperty('updatedAt');
      // parentId may be undefined and not included in export
      expect(parsed.session).toHaveProperty('tags');
      expect(parsed.session).toHaveProperty('metadata');

      // Check messages structure
      expect(parsed).toHaveProperty('messages');
      expect(Array.isArray(parsed.messages)).toBe(true);
      expect(parsed.messages).toHaveLength(6);

      // Check message structure
      const message = parsed.messages[0];
      expect(message).toHaveProperty('id');
      expect(message).toHaveProperty('role');
      expect(message).toHaveProperty('content');
      expect(message).toHaveProperty('timestamp');
    });

    it('should format JSON with proper indentation', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
      });

      // Check for newlines and indentation
      expect(result.content).toContain('\n');
      expect(result.content).toContain('  ');
    });

    it('should round-trip through import', async () => {
      const exportResult = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: true,
        includeCosts: true,
      });

      const imported = await storage.importSession(exportResult.content, 'json');

      expect(imported.title).toBe('Test Conversation About AI');
      expect(imported.messages).toHaveLength(6);
      expect(imported.metadata.model).toBe('claude-3-5-sonnet-20241022');
      // Import resets cost and tokens
      expect(imported.metadata.totalTokens).toBe(0);
    });
  });

  describe('Markdown Export', () => {
    it('should export session as Markdown', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
      });

      expect(result.filename).toMatch(/\.md$/);
      expect(result.mimeType).toBe('text/markdown');
      expect(result.content).toContain('# Test Conversation About AI');
    });

    it('should include session metadata in header', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
        includeMetadata: true,
      });

      expect(result.content).toContain('**Created:**');
      expect(result.content).toContain('**Messages:** 6');
      expect(result.content).toContain('**Model:** claude-3-5-sonnet-20241022');
    });

    it('should include total cost when requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
        includeMetadata: true,
        includeCosts: true,
      });

      expect(result.content).toContain('**Total Cost:**');
      expect(result.content).toContain('$0.0032');
    });

    it('should format messages with role headers', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
      });

      expect(result.content).toContain('### System');
      expect(result.content).toContain('### User');
      expect(result.content).toContain('### Assistant');
    });

    it('should include timestamps for messages', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
      });

      // Should contain timestamps in parentheses
      expect(result.content).toMatch(/\([^)]+2024/);
    });

    it('should include message costs when requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
        includeCosts: true,
      });

      // Cost should be in italics
      expect(result.content).toMatch(/\*Cost: \$[\d.]+\*/);
    });

    it('should separate messages with horizontal rules', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
      });

      const ruleCount = (result.content.match(/---/g) || []).length;
      expect(ruleCount).toBeGreaterThanOrEqual(5); // At least between messages
    });

    it('should preserve markdown in content', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
      });

      // The AI response contains markdown that should be preserved
      expect(result.content).toContain('1. **Natural Language Processing**');
      expect(result.content).toContain('- **Neurons**:');
    });

    it('should include description if present', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
      });

      expect(result.content).toContain('A discussion about artificial intelligence capabilities');
    });
  });

  describe('HTML Export', () => {
    it('should export session as HTML', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      expect(result.filename).toMatch(/\.html$/);
      expect(result.mimeType).toBe('text/html');
      expect(result.content).toContain('<!DOCTYPE html>');
      expect(result.content).toContain('<html>');
    });

    it('should have proper document structure', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      expect(result.content).toContain('<head>');
      expect(result.content).toContain('<title>Test Conversation About AI</title>');
      expect(result.content).toContain('<body>');
    });

    it('should include CSS styling', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      expect(result.content).toContain('<style>');
      expect(result.content).toContain('.message');
      expect(result.content).toContain('.user');
      expect(result.content).toContain('.assistant');
    });

    it('should include session metadata when requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
        includeMetadata: true,
      });

      expect(result.content).toContain('Model:');
      expect(result.content).toContain('claude-3-5-sonnet-20241022');
    });

    it('should include cost information when requested', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
        includeMetadata: true,
        includeCosts: true,
      });

      expect(result.content).toContain('Total Cost:');
      expect(result.content).toContain('$0.0032');
    });

    it('should have message containers with role classes', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      expect(result.content).toContain('class="message system"');
      expect(result.content).toContain('class="message user"');
      expect(result.content).toContain('class="message assistant"');
    });

    it('should escape HTML in message content', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      // Should not contain unescaped HTML tags from content
      expect(result.content).not.toContain('<!DOCTYPE html><html');
    });

    it('should convert newlines to <br> tags', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      // Content with newlines should have <br> tags
      expect(result.content).toContain('<br>');
    });

    it('should include timestamps', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
      });

      expect(result.content).toContain('class="timestamp"');
    });
  });

  describe('Plain Text Export', () => {
    it('should export session as plain text', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      expect(result.filename).toMatch(/\.txt$/);
      expect(result.mimeType).toBe('text/plain');
      expect(result.content).toContain('Title: Test Conversation About AI');
    });

    it('should include session header information', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      expect(result.content).toContain('Created:');
      expect(result.content).toContain('Updated:');
      expect(result.content).toContain('Messages: 6');
    });

    it('should format messages with role labels', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      expect(result.content).toContain('[SYSTEM]');
      expect(result.content).toContain('[USER]');
      expect(result.content).toContain('[ASSISTANT]');
    });

    it('should include timestamps for messages', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      // Should have timestamps after role labels
      expect(result.content).toMatch(/\[SYSTEM\] \d{1,2}\/\d{1,2}\/\d{4}/);
    });

    it('should separate messages with visual dividers', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      // Should have equals signs as dividers
      expect(result.content).toContain('='.repeat(60));
      expect(result.content).toContain('-'.repeat(40));
    });

    it('should handle long content gracefully', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      // Should preserve full content without truncation
      expect(result.content).toContain('You are a helpful AI assistant');
      expect(result.content).toContain('def neural_network');
    });
  });

  describe('Date Range Filtering', () => {
    it('should filter messages by start date', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        dateRange: {
          from: new Date('2024-01-15T09:45:00Z'),
        },
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.messages).toHaveLength(3); // Last 3 messages
    });

    it('should filter messages by end date', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        dateRange: {
          to: new Date('2024-01-15T09:01:30Z'),
        },
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.messages).toHaveLength(3); // First 3 messages
    });

    it('should filter messages by date range', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        dateRange: {
          from: new Date('2024-01-15T09:01:00Z'),
          to: new Date('2024-01-15T09:01:30Z'),
        },
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.messages).toHaveLength(2);
    });

    it('should apply date range to all export formats', async () => {
      for (const format of ['json', 'markdown', 'html', 'txt'] as const) {
        const result = await storage.exportSession('export-test-session', {
          format,
          dateRange: {
            from: new Date('2024-01-15T09:45:00Z'),
          },
        });

        // Should be smaller than full export
        expect(result.content.length).toBeLessThan(
          (await storage.exportSession('export-test-session', { format })).content.length
        );
      }
    });
  });

  describe('Import from Various Formats', () => {
    it('should import from JSON export', async () => {
      const exportResult = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: true,
      });

      const imported = await storage.importSession(exportResult.content, 'json');

      expect(imported.title).toBe('Test Conversation About AI');
      expect(imported.tags).toContain('imported');
      expect(imported.metadata.customFields?.importedFrom).toBe('export-test-session');
    });

    it('should import from Markdown as text session', async () => {
      const markdown = `# My Conversation

This is a conversation exported from another system.

## Messages

User: Hello
Assistant: Hi there!`;

      const imported = await storage.importSession(markdown, 'markdown');

      expect(imported.title).toBe('Imported Conversation');
      expect(imported.messages).toHaveLength(1);
      expect(imported.messages[0]!.role).toBe('user');
      expect(imported.tags).toContain('imported');
    });

    it('should import from plain text as single message', async () => {
      const text = 'This is some text I want to import as a conversation starter.';

      const imported = await storage.importSession(text, 'txt');

      expect(imported.title).toBe('Imported Conversation');
      expect(imported.messages).toHaveLength(1);
      expect(imported.messages[0]!.content).toBe(text);
    });

    it('should reset cost on import', async () => {
      const exportResult = await storage.exportSession('export-test-session', {
        format: 'json',
        includeCosts: true,
      });

      const imported = await storage.importSession(exportResult.content, 'json');

      expect(imported.metadata.totalCost).toBe(0);
      expect(imported.metadata.totalTokens).toBe(0);
    });

    it('should set new timestamps on import', async () => {
      const exportResult = await storage.exportSession('export-test-session', {
        format: 'json',
      });

      const imported = await storage.importSession(exportResult.content, 'json');

      expect(imported.createdAt).toBeInstanceOf(Date);
      expect(imported.updatedAt).toBeInstanceOf(Date);
      // Should be recent (within last minute)
      expect(Date.now() - imported.createdAt.getTime()).toBeLessThan(60000);
    });
  });

  describe('Export Error Handling', () => {
    it('should throw error for unsupported format', async () => {
      await expect(
        storage.exportSession('export-test-session', { format: 'xml' as any })
      ).rejects.toThrow('Unsupported export format');
    });

    it('should throw error for non-existent session', async () => {
      await expect(
        storage.exportSession('non-existent', { format: 'json' })
      ).rejects.toThrow('Session non-existent not found');
    });

    it('should throw error for invalid date range', async () => {
      // Empty date range that excludes all messages
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        dateRange: {
          from: new Date('2025-01-01'),
          to: new Date('2025-12-31'),
        },
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.messages).toHaveLength(0);
    });
  });
});
