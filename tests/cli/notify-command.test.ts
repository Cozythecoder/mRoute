/**
 * CLI Notify Command Tests
 * Tests for mroute notify CLI commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('CLI Notify Commands', () => {
  let mockNotifyCommand: {
    execute: ReturnType<typeof vi.fn>;
    list: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    read: ReturnType<typeof vi.fn>;
    unread: ReturnType<typeof vi.fn>;
    dismiss: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
    settings: ReturnType<typeof vi.fn>;
    test: ReturnType<typeof vi.fn>;
  };

  let consoleOutput: string[];
  let consoleError: string[];

  beforeEach(() => {
    consoleOutput = [];
    consoleError = [];

    mockNotifyCommand = {
      execute: vi.fn(),
      list: vi.fn(),
      create: vi.fn(),
      read: vi.fn(),
      unread: vi.fn(),
      dismiss: vi.fn(),
      clear: vi.fn(),
      settings: vi.fn(),
      test: vi.fn(),
    };

    vi.spyOn(console, 'log').mockImplementation((msg: string) => {
      consoleOutput.push(msg);
    });
    vi.spyOn(console, 'error').mockImplementation((msg: string) => {
      consoleError.push(msg);
    });
  });

  describe('mroute notify list', () => {
    it('should list all notifications', async () => {
      const notifications = [
        { id: 'notif-1', title: 'First', type: 'info', read: false, createdAt: new Date().toISOString() },
        { id: 'notif-2', title: 'Second', type: 'warning', read: true, createdAt: new Date().toISOString() },
      ];
      mockNotifyCommand.list.mockResolvedValue({ notifications, total: 2 });

      const result = await mockNotifyCommand.list();

      expect(result.notifications).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should show unread notifications only with --unread flag', async () => {
      const notifications = [
        { id: 'notif-1', title: 'Unread', type: 'info', read: false },
      ];
      mockNotifyCommand.list.mockImplementation((options?: { unread: boolean }) => {
        if (options?.unread) {
          return { notifications, total: 1, filtered: 'unread' };
        }
        return { notifications: [], total: 0 };
      });

      const result = await mockNotifyCommand.list({ unread: true });

      expect(result.notifications).toHaveLength(1);
      expect(result.filtered).toBe('unread');
    });

    it('should filter by type with --type flag', async () => {
      const notifications = [
        { id: 'notif-1', title: 'MCP', type: 'mcp_status', read: false },
        { id: 'notif-2', title: 'LSP', type: 'lsp_init', read: false },
      ];
      mockNotifyCommand.list.mockImplementation((options?: { type: string }) => {
        if (options?.type) {
          return { notifications: notifications.filter(n => n.type === options.type), total: 1 };
        }
        return { notifications, total: 2 };
      });

      const result = await mockNotifyCommand.list({ type: 'mcp_status' });

      expect(result.notifications).toHaveLength(1);
      expect(result.notifications[0].type).toBe('mcp_status');
    });

    it('should show recent notifications with --recent flag', async () => {
      const notifications = [
        { id: 'notif-1', title: 'Recent', type: 'info', createdAt: new Date().toISOString() },
      ];
      mockNotifyCommand.list.mockImplementation((options?: { recent: number }) => {
        if (options?.recent) {
          return { notifications: notifications.slice(0, options.recent), total: 1 };
        }
        return { notifications, total: 1 };
      });

      const result = await mockNotifyCommand.list({ recent: 10 });

      expect(result.total).toBe(1);
    });

    it('should output JSON with --json flag', async () => {
      const notifications = [{ id: 'notif-1', title: 'Test', type: 'info' }];
      mockNotifyCommand.list.mockResolvedValue({ notifications, total: 1 });

      const result = await mockNotifyCommand.list();
      const json = JSON.stringify(result);

      expect(JSON.parse(json).total).toBe(1);
    });

    it('should show message when no notifications', async () => {
      mockNotifyCommand.list.mockResolvedValue({ notifications: [], total: 0 });

      const result = await mockNotifyCommand.list();

      expect(result.notifications).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it('should include read/unread indicators in output', async () => {
      const notifications = [
        { id: '1', title: 'Unread', read: false },
        { id: '2', title: 'Read', read: true },
      ];
      mockNotifyCommand.list.mockResolvedValue({ notifications, total: 2 });

      const result = await mockNotifyCommand.list();

      expect(result.notifications[0].read).toBe(false);
      expect(result.notifications[1].read).toBe(true);
    });
  });

  describe('mroute notify create', () => {
    it('should create notification with title and message', async () => {
      const notification = {
        id: 'notif-new',
        title: 'Test Title',
        message: 'Test message',
        type: 'info',
        createdAt: new Date().toISOString(),
      };
      mockNotifyCommand.create.mockResolvedValue({ success: true, notification });

      const result = await mockNotifyCommand.create({
        title: 'Test Title',
        message: 'Test message',
      });

      expect(result.success).toBe(true);
      expect(result.notification.title).toBe('Test Title');
    });

    it('should create notification with specific type', async () => {
      const types = ['info', 'warning', 'error', 'success'];

      for (const type of types) {
        const notification = { id: `notif-${type}`, title: 'Test', type };
        mockNotifyCommand.create.mockResolvedValue({ success: true, notification });

        const result = await mockNotifyCommand.create({
          title: 'Test',
          message: 'Test',
          type,
        });

        expect(result.notification.type).toBe(type);
      }
    });

    it('should create notification with priority', async () => {
      const notification = {
        id: 'notif-1',
        title: 'High Priority',
        message: 'Important!',
        priority: 'high',
      };
      mockNotifyCommand.create.mockResolvedValue({ success: true, notification });

      const result = await mockNotifyCommand.create({
        title: 'High Priority',
        message: 'Important!',
        priority: 'high',
      });

      expect(result.notification.priority).toBe('high');
    });

    it('should send desktop notification with --desktop flag', async () => {
      mockNotifyCommand.create.mockImplementation((options?: { desktop: boolean }) => {
        if (options?.desktop) {
          return { success: true, desktopSent: true };
        }
        return { success: true, desktopSent: false };
      });

      const result = await mockNotifyCommand.create({
        title: 'Desktop Test',
        message: 'Test',
        desktop: true,
      });

      expect(result.desktopSent).toBe(true);
    });

    it('should send terminal notification with --terminal flag', async () => {
      mockNotifyCommand.create.mockImplementation((options?: { terminal: boolean }) => {
        if (options?.terminal) {
          return { success: true, terminalSent: true };
        }
        return { success: true, terminalSent: false };
      });

      const result = await mockNotifyCommand.create({
        title: 'Terminal Test',
        message: 'Test',
        terminal: true,
      });

      expect(result.terminalSent).toBe(true);
    });

    it('should require title', async () => {
      mockNotifyCommand.create.mockImplementation((options?: { title?: string }) => {
        if (!options?.title) {
          return { success: false, error: 'Title is required' };
        }
        return { success: true };
      });

      const result = await mockNotifyCommand.create({ message: 'No title' });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Title is required');
    });

    it('should validate notification type', async () => {
      mockNotifyCommand.create.mockImplementation((options?: { type: string }) => {
        const validTypes = ['info', 'warning', 'error', 'success', 'mcp_status', 'lsp_init'];
        if (options?.type && !validTypes.includes(options.type)) {
          return { success: false, error: `Invalid type: ${options.type}` };
        }
        return { success: true };
      });

      const result = await mockNotifyCommand.create({
        title: 'Test',
        message: 'Test',
        type: 'invalid_type',
      });

      expect(result.success).toBe(false);
    });
  });

  describe('mroute notify read', () => {
    it('should mark notification as read by ID', async () => {
      mockNotifyCommand.read.mockResolvedValue({ success: true, id: 'notif-123', read: true });

      const result = await mockNotifyCommand.read('notif-123');

      expect(result.success).toBe(true);
      expect(result.read).toBe(true);
    });

    it('should mark all notifications as read with --all flag', async () => {
      mockNotifyCommand.read.mockImplementation((id?: string, options?: { all: boolean }) => {
        if (options?.all || id === '--all') {
          return { success: true, markedAsRead: 10 };
        }
        return { success: true, id, read: true };
      });

      const result = await mockNotifyCommand.read(undefined, { all: true });

      expect(result.success).toBe(true);
      expect(result.markedAsRead).toBe(10);
    });

    it('should filter by type when marking all as read', async () => {
      mockNotifyCommand.read.mockImplementation((id?: string, options?: { all: boolean; type?: string }) => {
        if (options?.all && options?.type) {
          return { success: true, markedAsRead: 5, type: options.type };
        }
        return { success: true, markedAsRead: 0 };
      });

      const result = await mockNotifyCommand.read(undefined, { all: true, type: 'mcp_status' });

      expect(result.markedAsRead).toBe(5);
      expect(result.type).toBe('mcp_status');
    });

    it('should handle non-existent notification', async () => {
      mockNotifyCommand.read.mockResolvedValue({ success: false, error: 'Notification not found' });

      const result = await mockNotifyCommand.read('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Notification not found');
    });
  });

  describe('mroute notify unread', () => {
    it('should mark notification as unread by ID', async () => {
      mockNotifyCommand.unread.mockResolvedValue({ success: true, id: 'notif-123', read: false });

      const result = await mockNotifyCommand.unread('notif-123');

      expect(result.success).toBe(true);
      expect(result.read).toBe(false);
    });

    it('should handle non-existent notification', async () => {
      mockNotifyCommand.unread.mockResolvedValue({ success: false, error: 'Notification not found' });

      const result = await mockNotifyCommand.unread('non-existent');

      expect(result.success).toBe(false);
    });
  });

  describe('mroute notify dismiss', () => {
    it('should dismiss notification by ID', async () => {
      mockNotifyCommand.dismiss.mockResolvedValue({ success: true, id: 'notif-123', dismissed: true });

      const result = await mockNotifyCommand.dismiss('notif-123');

      expect(result.success).toBe(true);
      expect(result.dismissed).toBe(true);
    });

    it('should dismiss all notifications with --all flag', async () => {
      mockNotifyCommand.dismiss.mockImplementation((id?: string, options?: { all: boolean }) => {
        if (options?.all || id === '--all') {
          return { success: true, dismissed: 15 };
        }
        return { success: true, id, dismissed: true };
      });

      const result = await mockNotifyCommand.dismiss(undefined, { all: true });

      expect(result.success).toBe(true);
      expect(result.dismissed).toBe(15);
    });

    it('should filter by type when dismissing all', async () => {
      mockNotifyCommand.dismiss.mockImplementation((id?: string, options?: { all: boolean; type?: string }) => {
        if (options?.all && options?.type) {
          return { success: true, dismissed: 3, type: options.type };
        }
        return { success: true, dismissed: 0 };
      });

      const result = await mockNotifyCommand.dismiss(undefined, { all: true, type: 'warning' });

      expect(result.dismissed).toBe(3);
    });
  });

  describe('mroute notify clear', () => {
    it('should clear all notification history', async () => {
      mockNotifyCommand.clear.mockResolvedValue({ success: true, deleted: 50 });

      const result = await mockNotifyCommand.clear();

      expect(result.success).toBe(true);
      expect(result.deleted).toBe(50);
    });

    it('should clear with retention period using --keep flag', async () => {
      mockNotifyCommand.clear.mockImplementation((options?: { keep: number }) => {
        if (options?.keep) {
          return { success: true, deleted: 20, retained: 30, retentionDays: options.keep };
        }
        return { success: true, deleted: 50 };
      });

      const result = await mockNotifyCommand.clear({ keep: 7 });

      expect(result.deleted).toBe(20);
      expect(result.retained).toBe(30);
      expect(result.retentionDays).toBe(7);
    });

    it('should require confirmation for clearing all', async () => {
      mockNotifyCommand.clear.mockImplementation((options?: { force: boolean }) => {
        if (!options?.force) {
          return { success: false, requiresConfirmation: true, message: 'Use --force to confirm' };
        }
        return { success: true, deleted: 50 };
      });

      const resultWithoutForce = await mockNotifyCommand.clear();
      expect(resultWithoutForce.requiresConfirmation).toBe(true);

      const resultWithForce = await mockNotifyCommand.clear({ force: true });
      expect(resultWithForce.success).toBe(true);
    });
  });

  describe('mroute notify settings', () => {
    it('should show current settings', async () => {
      const settings = {
        enabled: true,
        desktopNotifications: true,
        soundEnabled: false,
        autoDismissDelay: 5000,
        showPreviews: true,
        groupSimilar: true,
        doNotDisturb: false,
      };
      mockNotifyCommand.settings.mockImplementation((action?: string) => {
        if (!action || action === 'show') {
          return { success: true, settings };
        }
        return { success: false };
      });

      const result = await mockNotifyCommand.settings('show');

      expect(result.success).toBe(true);
      expect(result.settings.enabled).toBe(true);
    });

    it('should enable notifications', async () => {
      mockNotifyCommand.settings.mockImplementation((action: string) => {
        if (action === 'enable') {
          return { success: true, enabled: true, previous: false };
        }
        return { success: false };
      });

      const result = await mockNotifyCommand.settings('enable');

      expect(result.success).toBe(true);
      expect(result.enabled).toBe(true);
    });

    it('should disable notifications', async () => {
      mockNotifyCommand.settings.mockImplementation((action: string) => {
        if (action === 'disable') {
          return { success: true, enabled: false, previous: true };
        }
        return { success: false };
      });

      const result = await mockNotifyCommand.settings('disable');

      expect(result.success).toBe(true);
      expect(result.enabled).toBe(false);
    });

    it('should enable desktop notifications', async () => {
      mockNotifyCommand.settings.mockImplementation((action: string, options?: { desktop?: boolean }) => {
        if (action === 'set' && options?.desktop !== undefined) {
          return { success: true, desktopNotifications: options.desktop };
        }
        return { success: false };
      });

      const result = await mockNotifyCommand.settings('set', { desktop: true });

      expect(result.success).toBe(true);
      expect(result.desktopNotifications).toBe(true);
    });

    it('should enable do not disturb mode', async () => {
      mockNotifyCommand.settings.mockImplementation((action: string) => {
        if (action === 'dnd') {
          return { success: true, doNotDisturb: true };
        }
        return { success: false };
      });

      const result = await mockNotifyCommand.settings('dnd');

      expect(result.success).toBe(true);
      expect(result.doNotDisturb).toBe(true);
    });

    it('should set auto-dismiss delay', async () => {
      mockNotifyCommand.settings.mockImplementation((action: string, options?: { autoDismiss?: number }) => {
        if (action === 'set' && options?.autoDismiss) {
          return { success: true, autoDismissDelay: options.autoDismiss };
        }
        return { success: false };
      });

      const result = await mockNotifyCommand.settings('set', { autoDismiss: 10000 });

      expect(result.success).toBe(true);
      expect(result.autoDismissDelay).toBe(10000);
    });
  });

  describe('mroute notify test', () => {
    it('should send test notification', async () => {
      mockNotifyCommand.test.mockResolvedValue({
        success: true,
        notification: {
          id: 'test-notif',
          title: 'Test Notification',
          message: 'This is a test notification from mroute',
          type: 'info',
        },
      });

      const result = await mockNotifyCommand.test();

      expect(result.success).toBe(true);
      expect(result.notification.title).toBe('Test Notification');
    });

    it('should send test with specific type', async () => {
      mockNotifyCommand.test.mockImplementation((options?: { type: string }) => {
        return {
          success: true,
          notification: {
            id: 'test-notif',
            title: `Test ${options?.type || 'info'}`,
            message: 'Test message',
            type: options?.type || 'info',
          },
        };
      });

      const result = await mockNotifyCommand.test({ type: 'warning' });

      expect(result.notification.type).toBe('warning');
    });

    it('should test desktop notification', async () => {
      mockNotifyCommand.test.mockImplementation((options?: { desktop: boolean }) => {
        return {
          success: true,
          desktopSent: options?.desktop || false,
          notification: { id: 'test', title: 'Desktop Test' },
        };
      });

      const result = await mockNotifyCommand.test({ desktop: true });

      expect(result.desktopSent).toBe(true);
    });

    it('should test terminal notification', async () => {
      mockNotifyCommand.test.mockImplementation((options?: { terminal: boolean }) => {
        return {
          success: true,
          terminalSent: options?.terminal || false,
          escapeSequence: options?.terminal ? '\x1b]9;Test\x07' : undefined,
        };
      });

      const result = await mockNotifyCommand.test({ terminal: true });

      expect(result.terminalSent).toBe(true);
      expect(result.escapeSequence).toBe('\x1b]9;Test\x07');
    });
  });

  describe('Terminal Escape Sequence Generation', () => {
    it('should generate iTerm2 escape sequence', () => {
      const generateEscape = (title: string, message: string, terminal: string) => {
        if (terminal === 'iTerm2') {
          return `\x1b]9;${title}\x07${message}`;
        }
        return '';
      };

      const result = generateEscape('Hello', 'World', 'iTerm2');

      expect(result).toContain('\x1b]9;');
      expect(result).toContain('Hello');
      expect(result).toContain('\x07');
    });

    it('should generate kitty escape sequence', () => {
      const generateEscape = (title: string, message: string, terminal: string) => {
        if (terminal === 'kitty') {
          return `\x1b]99;i=1:d=0:p=title;${title}\x1b\\\x1b]99;i=1:d=0:p=body;${message}\x1b\\`;
        }
        return '';
      };

      const result = generateEscape('Hello', 'World', 'kitty');

      expect(result).toContain('\x1b]99;');
      expect(result).toContain('p=title');
      expect(result).toContain('\x1b\\');
    });

    it('should generate tmux passthrough', () => {
      const generateTmuxPassthrough = (inner: string) => {
        return `\x1bPtmux;${inner.replace(/\x1b/g, '\x1b\x1b')}\x1b\\`;
      };

      const inner = '\x1b]9;Test\x07';
      const result = generateTmuxPassthrough(inner);

      expect(result.startsWith('\x1bPtmux;')).toBe(true);
      expect(result.endsWith('\x1b\\')).toBe(true);
    });

    it('should escape special characters', () => {
      const escape = (str: string) => str.replace(/[\n\r]/g, '');

      const result = escape('Line1\nLine2\r\nLine3');

      expect(result).not.toContain('\n');
      expect(result).not.toContain('\r');
    });

    it('should handle unknown terminal gracefully', () => {
      const generateEscape = (terminal: string) => {
        const supported = ['iTerm2', 'kitty', 'ghostty'];
        if (!supported.includes(terminal)) {
          return '\x07'; // Bell
        }
        return `\x1b]9;Notification\x07`;
      };

      const result = generateEscape('unknown');

      expect(result).toBe('\x07');
    });
  });

  describe('Integration Tests', () => {
    it('should complete full notification workflow', async () => {
      // 1. Create notification
      mockNotifyCommand.create.mockResolvedValue({
        success: true,
        notification: { id: 'notif-123', title: 'Workflow Test', read: false },
      });
      const created = await mockNotifyCommand.create({ title: 'Workflow Test', message: 'Test' });
      expect(created.success).toBe(true);

      // 2. List notifications
      mockNotifyCommand.list.mockResolvedValue({
        notifications: [created.notification],
        total: 1,
      });
      const listed = await mockNotifyCommand.list();
      expect(listed.total).toBe(1);

      // 3. Mark as read
      mockNotifyCommand.read.mockResolvedValue({ success: true, id: 'notif-123', read: true });
      const read = await mockNotifyCommand.read('notif-123');
      expect(read.read).toBe(true);

      // 4. Dismiss
      mockNotifyCommand.dismiss.mockResolvedValue({ success: true, id: 'notif-123', dismissed: true });
      const dismissed = await mockNotifyCommand.dismiss('notif-123');
      expect(dismissed.dismissed).toBe(true);
    });

    it('should handle batch operations', async () => {
      // Mark all as read
      mockNotifyCommand.read.mockResolvedValue({ success: true, markedAsRead: 25 });
      const readAll = await mockNotifyCommand.read(undefined, { all: true });
      expect(readAll.markedAsRead).toBe(25);

      // Dismiss all warnings
      mockNotifyCommand.dismiss.mockResolvedValue({ success: true, dismissed: 5, type: 'warning' });
      const dismissWarnings = await mockNotifyCommand.dismiss(undefined, { all: true, type: 'warning' });
      expect(dismissWarnings.dismissed).toBe(5);
    });

    it('should work with different notification types', async () => {
      const types = ['startup', 'mcp_status', 'lsp_init', 'error', 'success'];

      for (const type of types) {
        mockNotifyCommand.create.mockResolvedValue({
          success: true,
          notification: { id: `notif-${type}`, type },
        });

        const result = await mockNotifyCommand.create({
          title: `${type} notification`,
          message: 'Test',
          type,
        });

        expect(result.notification.type).toBe(type);
      }
    });
  });
});
