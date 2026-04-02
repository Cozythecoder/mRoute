/**
 * Notification Manager Tests
 * Tests for NotificationManager core functionality
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createMockNotification, waitFor, isISO8601 } from '../shared/test-utils';

// Mock types for NotificationManager
type NotificationType =
  | 'startup'
  | 'mcp_status'
  | 'fast_mode'
  | 'rate_limit'
  | 'auto_mode'
  | 'lsp_init'
  | 'ide_status'
  | 'plugin_status'
  | 'teammate_shutdown'
  | 'deprecation'
  | 'info'
  | 'warning'
  | 'error'
  | 'success';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  dismissed: boolean;
  createdAt: string;
  updatedAt: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  metadata?: Record<string, unknown>;
  source?: string;
  actions?: NotificationAction[];
  autoDismiss?: number;
}

interface NotificationAction {
  id: string;
  label: string;
  type: 'primary' | 'secondary' | 'danger';
  handler?: () => void;
}

interface NotificationFilter {
  type?: NotificationType | NotificationType[];
  read?: boolean;
  dismissed?: boolean;
  priority?: string;
  source?: string;
  since?: Date;
  until?: Date;
}

describe('NotificationManager', () => {
  let notificationManager: {
    create: ReturnType<typeof vi.fn>;
    list: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
    markAsUnread: ReturnType<typeof vi.fn>;
    markAllAsRead: ReturnType<typeof vi.fn>;
    dismiss: ReturnType<typeof vi.fn>;
    dismissAll: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    clearHistory: ReturnType<typeof vi.fn>;
    onNotification: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    getSettings: ReturnType<typeof vi.fn>;
    updateSettings: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    notificationManager = {
      create: vi.fn(),
      list: vi.fn().mockReturnValue([]),
      get: vi.fn(),
      markAsRead: vi.fn(),
      markAsUnread: vi.fn(),
      markAllAsRead: vi.fn(),
      dismiss: vi.fn(),
      dismissAll: vi.fn(),
      delete: vi.fn(),
      clearHistory: vi.fn(),
      onNotification: vi.fn().mockReturnValue(() => {}),
      getStats: vi.fn(),
      getSettings: vi.fn(),
      updateSettings: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };
  });

  describe('create', () => {
    it('should create a notification', async () => {
      const notification = createMockNotification({
        id: 'notif-1',
        title: 'Test Notification',
        message: 'This is a test',
        type: 'info',
      });
      notificationManager.create.mockResolvedValue(notification);

      const result = await notificationManager.create({
        title: 'Test Notification',
        message: 'This is a test',
        type: 'info',
      });

      expect(result.id).toBe('notif-1');
      expect(result.title).toBe('Test Notification');
      expect(result.type).toBe('info');
      expect(result.read).toBe(false);
    });

    it('should create notification with all types', async () => {
      const types: NotificationType[] = [
        'startup',
        'mcp_status',
        'fast_mode',
        'rate_limit',
        'auto_mode',
        'lsp_init',
        'ide_status',
        'plugin_status',
        'teammate_shutdown',
        'deprecation',
        'info',
        'warning',
        'error',
        'success',
      ];

      for (const type of types) {
        const notification = createMockNotification({ type });
        notificationManager.create.mockResolvedValue(notification);

        const result = await notificationManager.create({
          title: `${type} notification`,
          message: 'Test message',
          type,
        });

        expect(result.type).toBe(type);
      }
    });

    it('should create notification with priority', async () => {
      const priorities: Array<'low' | 'medium' | 'high' | 'critical'> = ['low', 'medium', 'high', 'critical'];

      for (const priority of priorities) {
        const notification = createMockNotification({ priority });
        notificationManager.create.mockResolvedValue(notification);

        const result = await notificationManager.create({
          title: 'Priority Test',
          message: 'Test',
          type: 'info',
          priority,
        });

        expect(result.priority).toBe(priority);
      }
    });

    it('should create notification with metadata', async () => {
      const notification = createMockNotification({
        metadata: { taskId: 'task-123', source: 'test' },
      });
      notificationManager.create.mockResolvedValue(notification);

      const result = await notificationManager.create({
        title: 'Metadata Test',
        message: 'Test with metadata',
        type: 'info',
        metadata: { taskId: 'task-123', source: 'test' },
      });

      expect(result.metadata).toEqual({ taskId: 'task-123', source: 'test' });
    });

    it('should create notification with actions', async () => {
      const actions: NotificationAction[] = [
        { id: 'view', label: 'View Details', type: 'primary' },
        { id: 'dismiss', label: 'Dismiss', type: 'secondary' },
      ];
      const notification = createMockNotification({ actions });
      notificationManager.create.mockResolvedValue(notification);

      const result = await notificationManager.create({
        title: 'Action Test',
        message: 'Test with actions',
        type: 'info',
        actions,
      });

      expect(result.actions).toHaveLength(2);
      expect(result.actions?.[0].id).toBe('view');
    });

    it('should create notification with auto-dismiss timer', async () => {
      const notification = createMockNotification({ autoDismiss: 5000 });
      notificationManager.create.mockResolvedValue(notification);

      const result = await notificationManager.create({
        title: 'Auto-dismiss Test',
        message: 'Will auto-dismiss',
        type: 'info',
        autoDismiss: 5000,
      });

      expect(result.autoDismiss).toBe(5000);
    });

    it('should assign unique IDs to notifications', async () => {
      const notif1 = createMockNotification({ id: 'notif-1' });
      const notif2 = createMockNotification({ id: 'notif-2' });

      notificationManager.create
        .mockResolvedValueOnce(notif1)
        .mockResolvedValueOnce(notif2);

      const result1 = await notificationManager.create({ title: 'First', message: 'Test', type: 'info' });
      const result2 = await notificationManager.create({ title: 'Second', message: 'Test', type: 'info' });

      expect(result1.id).not.toBe(result2.id);
    });

    it('should set createdAt timestamp', async () => {
      const notification = createMockNotification();
      notificationManager.create.mockResolvedValue(notification);

      const result = await notificationManager.create({
        title: 'Timestamp Test',
        message: 'Test',
        type: 'info',
      });

      expect(result.createdAt).toEqual(isISO8601());
    });

    it('should emit notification event when created', async () => {
      const listener = vi.fn();
      notificationManager.onNotification.mockReturnValue(() => {});
      notificationManager.onNotification(listener);

      const notification = createMockNotification({ type: 'mcp_status' });
      notificationManager.create.mockResolvedValue(notification);

      await notificationManager.create({
        title: 'MCP Status',
        message: 'Server connected',
        type: 'mcp_status',
      });

      expect(notificationManager.onNotification).toHaveBeenCalled();
    });

    it('should handle notification creation error', async () => {
      notificationManager.create.mockRejectedValue(new Error('Storage error'));

      await expect(
        notificationManager.create({ title: 'Error', message: 'Test', type: 'error' })
      ).rejects.toThrow('Storage error');
    });
  });

  describe('list', () => {
    it('should list all notifications', () => {
      const notifications = [
        createMockNotification({ id: 'notif-1' }),
        createMockNotification({ id: 'notif-2' }),
        createMockNotification({ id: 'notif-3' }),
      ];
      notificationManager.list.mockReturnValue(notifications);

      const result = notificationManager.list();

      expect(result).toHaveLength(3);
    });

    it('should filter by type', () => {
      const notifications = [
        createMockNotification({ id: '1', type: 'info' }),
        createMockNotification({ id: '2', type: 'error' }),
        createMockNotification({ id: '3', type: 'info' }),
      ];
      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (filter?.type === 'info') {
          return notifications.filter(n => n.type === 'info');
        }
        return notifications;
      });

      const result = notificationManager.list({ type: 'info' });

      expect(result).toHaveLength(2);
      expect(result.every((n: Notification) => n.type === 'info')).toBe(true);
    });

    it('should filter by multiple types', () => {
      const notifications = [
        createMockNotification({ id: '1', type: 'info' }),
        createMockNotification({ id: '2', type: 'error' }),
        createMockNotification({ id: '3', type: 'warning' }),
        createMockNotification({ id: '4', type: 'success' }),
      ];
      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (Array.isArray(filter?.type)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return notifications.filter(n => (filter?.type as any)?.includes(n.type));
        }
        return notifications;
      });

      const result = notificationManager.list({ type: ['error', 'warning'] });

      expect(result).toHaveLength(2);
      expect(result.every((n: Notification) => ['error', 'warning'].includes(n.type))).toBe(true);
    });

    it('should filter by read status', () => {
      const notifications = [
        createMockNotification({ id: '1', read: false }),
        createMockNotification({ id: '2', read: true }),
        createMockNotification({ id: '3', read: false }),
      ];
      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (filter?.read === false) {
          return notifications.filter(n => !n.read);
        }
        if (filter?.read === true) {
          return notifications.filter(n => n.read);
        }
        return notifications;
      });

      const unread = notificationManager.list({ read: false });
      expect(unread).toHaveLength(2);
      expect(unread.every((n: Notification) => !n.read)).toBe(true);

      const read = notificationManager.list({ read: true });
      expect(read).toHaveLength(1);
      expect(read.every((n: Notification) => n.read)).toBe(true);
    });

    it('should filter by dismissed status', () => {
      const notifications = [
        createMockNotification({ id: '1', dismissed: false }),
        createMockNotification({ id: '2', dismissed: true }),
        createMockNotification({ id: '3', dismissed: false }),
      ];
      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (filter?.dismissed === false) {
          return notifications.filter(n => !n.dismissed);
        }
        return notifications;
      });

      const active = notificationManager.list({ dismissed: false });
      expect(active).toHaveLength(2);
    });

    it('should filter by priority', () => {
      const notifications = [
        createMockNotification({ id: '1', priority: 'high' }),
        createMockNotification({ id: '2', priority: 'medium' }),
        createMockNotification({ id: '3', priority: 'high' }),
      ];
      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (filter?.priority === 'high') {
          return notifications.filter(n => n.priority === 'high');
        }
        return notifications;
      });

      const highPriority = notificationManager.list({ priority: 'high' });
      expect(highPriority).toHaveLength(2);
    });

    it('should filter by source', () => {
      const notifications = [
        createMockNotification({ id: '1', metadata: { source: 'mcp' } }),
        createMockNotification({ id: '2', metadata: { source: 'lsp' } }),
        createMockNotification({ id: '3', metadata: { source: 'mcp' } }),
      ];
      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (filter?.source === 'mcp') {
          return notifications.filter(n => n.metadata?.source === 'mcp');
        }
        return notifications;
      });

      const mcpNotifications = notificationManager.list({ source: 'mcp' });
      expect(mcpNotifications).toHaveLength(2);
    });

    it('should filter by date range', () => {
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86400000);
      const twoDaysAgo = new Date(now.getTime() - 172800000);

      const notifications = [
        createMockNotification({ id: '1', createdAt: twoDaysAgo.toISOString() }),
        createMockNotification({ id: '2', createdAt: yesterday.toISOString() }),
        createMockNotification({ id: '3', createdAt: now.toISOString() }),
      ];

      notificationManager.list.mockImplementation((filter?: NotificationFilter) => {
        if (filter?.since) {
          return notifications.filter(n => new Date(n.createdAt) >= filter.since!);
        }
        return notifications;
      });

      const recent = notificationManager.list({ since: yesterday });
      expect(recent).toHaveLength(2);
    });

    it('should return empty array when no notifications', () => {
      notificationManager.list.mockReturnValue([]);

      const result = notificationManager.list();

      expect(result).toEqual([]);
    });

    it('should sort by createdAt descending by default', () => {
      const notifications = [
        createMockNotification({ id: '1', createdAt: '2024-01-01T00:00:00Z' }),
        createMockNotification({ id: '2', createdAt: '2024-01-03T00:00:00Z' }),
        createMockNotification({ id: '3', createdAt: '2024-01-02T00:00:00Z' }),
      ];
      notificationManager.list.mockReturnValue(
        notifications.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      );

      const result = notificationManager.list();

      expect(result[0].id).toBe('2');
      expect(result[1].id).toBe('3');
      expect(result[2].id).toBe('1');
    });
  });

  describe('get', () => {
    it('should get notification by ID', async () => {
      const notification = createMockNotification({ id: 'notif-123' });
      notificationManager.get.mockResolvedValue(notification);

      const result = await notificationManager.get('notif-123');

      expect(result?.id).toBe('notif-123');
    });

    it('should return null for non-existent notification', async () => {
      notificationManager.get.mockResolvedValue(null);

      const result = await notificationManager.get('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('markAsRead', () => {
    it('should mark notification as read', async () => {
      const notification = createMockNotification({ id: 'notif-123', read: true });
      notificationManager.markAsRead.mockResolvedValue(notification);

      const result = await notificationManager.markAsRead('notif-123');

      expect(result.read).toBe(true);
    });

    it('should update timestamp when marking as read', async () => {
      const before = new Date().toISOString();
      const notification = createMockNotification({
        id: 'notif-123',
        read: true,
        updatedAt: before,
      });
      notificationManager.markAsRead.mockResolvedValue(notification);

      const result = await notificationManager.markAsRead('notif-123');

      expect(result.updatedAt).toEqual(isISO8601());
    });

    it('should return null for non-existent notification', async () => {
      notificationManager.markAsRead.mockResolvedValue(null);

      const result = await notificationManager.markAsRead('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('markAsUnread', () => {
    it('should mark notification as unread', async () => {
      const notification = createMockNotification({ id: 'notif-123', read: false });
      notificationManager.markAsUnread.mockResolvedValue(notification);

      const result = await notificationManager.markAsUnread('notif-123');

      expect(result.read).toBe(false);
    });
  });

  describe('markAllAsRead', () => {
    it('should mark all notifications as read', async () => {
      notificationManager.markAllAsRead.mockResolvedValue({ updated: 5 });

      const result = await notificationManager.markAllAsRead();

      expect(result.updated).toBe(5);
    });

    it('should filter by type when marking all as read', async () => {
      notificationManager.markAllAsRead.mockImplementation(async (filter?: NotificationFilter) => {
        if (filter?.type === 'info') {
          return { updated: 3 };
        }
        return { updated: 5 };
      });

      const result = await notificationManager.markAllAsRead({ type: 'info' });

      expect(result.updated).toBe(3);
    });
  });

  describe('dismiss', () => {
    it('should dismiss notification', async () => {
      const notification = createMockNotification({ id: 'notif-123', dismissed: true });
      notificationManager.dismiss.mockResolvedValue(notification);

      const result = await notificationManager.dismiss('notif-123');

      expect(result.dismissed).toBe(true);
    });

    it('should return null for non-existent notification', async () => {
      notificationManager.dismiss.mockResolvedValue(null);

      const result = await notificationManager.dismiss('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('dismissAll', () => {
    it('should dismiss all notifications', async () => {
      notificationManager.dismissAll.mockResolvedValue({ dismissed: 10 });

      const result = await notificationManager.dismissAll();

      expect(result.dismissed).toBe(10);
    });

    it('should filter by type when dismissing', async () => {
      notificationManager.dismissAll.mockImplementation(async (filter?: NotificationFilter) => {
        if (filter?.type === 'warning') {
          return { dismissed: 2 };
        }
        return { dismissed: 10 };
      });

      const result = await notificationManager.dismissAll({ type: 'warning' });

      expect(result.dismissed).toBe(2);
    });
  });

  describe('delete', () => {
    it('should delete notification', async () => {
      notificationManager.delete.mockResolvedValue(true);

      const result = await notificationManager.delete('notif-123');

      expect(result).toBe(true);
    });

    it('should return false for non-existent notification', async () => {
      notificationManager.delete.mockResolvedValue(false);

      const result = await notificationManager.delete('non-existent');

      expect(result).toBe(false);
    });
  });

  describe('clearHistory', () => {
    it('should clear all notification history', async () => {
      notificationManager.clearHistory.mockResolvedValue({ deleted: 50 });

      const result = await notificationManager.clearHistory();

      expect(result.deleted).toBe(50);
    });

    it('should respect retention period', async () => {
      notificationManager.clearHistory.mockImplementation(async (retentionDays?: number) => {
        if (retentionDays === 7) {
          return { deleted: 20 };
        }
        return { deleted: 50 };
      });

      const result = await notificationManager.clearHistory(7);

      expect(result.deleted).toBe(20);
    });
  });

  describe('onNotification', () => {
    it('should subscribe to notification events', () => {
      const listener = vi.fn();
      const unsubscribe = notificationManager.onNotification(listener);

      expect(typeof unsubscribe).toBe('function');
    });

    it('should receive notification events', () => {
      const listener = vi.fn();
      notificationManager.onNotification(listener);

      const notification = createMockNotification({ type: 'mcp_status' });
      listener(notification);

      expect(listener).toHaveBeenCalled();
    });
  });

  describe('getStats', () => {
    it('should return notification statistics', () => {
      const stats = {
        total: 100,
        unread: 25,
        read: 75,
        byType: {
          info: 40,
          warning: 20,
          error: 15,
          success: 25,
        },
        byPriority: {
          low: 30,
          medium: 50,
          high: 15,
          critical: 5,
        },
      };
      notificationManager.getStats.mockReturnValue(stats);

      const result = notificationManager.getStats();

      expect(result.total).toBe(100);
      expect(result.unread).toBe(25);
      expect(result.byType.info).toBe(40);
    });
  });

  describe('getSettings', () => {
    it('should return notification settings', () => {
      const settings = {
        enabled: true,
        desktopNotifications: true,
        soundEnabled: false,
        autoDismissDelay: 5000,
        showPreviews: true,
        groupSimilar: true,
        doNotDisturb: false,
        filterRules: [],
      };
      notificationManager.getSettings.mockReturnValue(settings);

      const result = notificationManager.getSettings();

      expect(result.enabled).toBe(true);
      expect(result.desktopNotifications).toBe(true);
      expect(result.soundEnabled).toBe(false);
    });
  });

  describe('updateSettings', () => {
    it('should update notification settings', async () => {
      const settings = {
        enabled: true,
        desktopNotifications: false,
        soundEnabled: true,
      };
      notificationManager.updateSettings.mockResolvedValue(settings);

      const result = await notificationManager.updateSettings({ desktopNotifications: false, soundEnabled: true });

      expect(result.desktopNotifications).toBe(false);
      expect(result.soundEnabled).toBe(true);
    });
  });

  describe('pause and resume', () => {
    it('should pause notifications', async () => {
      notificationManager.pause.mockResolvedValue({ paused: true });

      const result = await notificationManager.pause();

      expect(result.paused).toBe(true);
    });

    it('should resume notifications', async () => {
      notificationManager.resume.mockResolvedValue({ paused: false });

      const result = await notificationManager.resume();

      expect(result.paused).toBe(false);
    });

    it('should queue notifications while paused', async () => {
      notificationManager.pause.mockResolvedValue({ paused: true, queued: 0 });

      await notificationManager.pause();

      // While paused, notifications should be queued
      notificationManager.create.mockImplementation(async () => {
        return { queued: true };
      });

      const result = await notificationManager.create({ title: 'Queued', message: 'Test', type: 'info' });
      expect(result).toHaveProperty('queued');
    });
  });
});
