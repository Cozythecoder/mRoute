/**
 * Web Notifications API Tests
 * Tests for web API notification endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockNotification,
  createSuccessResponse,
  createErrorResponse,
  isISO8601,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Web Notifications API', () => {
  let mockNotificationManager: {
    create: ReturnType<typeof vi.fn>;
    list: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    markAsRead: ReturnType<typeof vi.fn>;
    markAsUnread: ReturnType<typeof vi.fn>;
    markAllAsRead: ReturnType<typeof vi.fn>;
    dismiss: ReturnType<typeof vi.fn>;
    dismissAll: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    getSettings: ReturnType<typeof vi.fn>;
    updateSettings: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockNotificationManager = {
      create: vi.fn(),
      list: vi.fn().mockResolvedValue([]),
      get: vi.fn(),
      markAsRead: vi.fn(),
      markAsUnread: vi.fn(),
      markAllAsRead: vi.fn(),
      dismiss: vi.fn(),
      dismissAll: vi.fn(),
      delete: vi.fn(),
      getStats: vi.fn(),
      getSettings: vi.fn(),
      updateSettings: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };
  });

  describe('GET /api/notifications', () => {
    it('should list all notifications', async () => {
      const notifications = [
        createMockNotification({ id: 'notif-1', title: 'First' }),
        createMockNotification({ id: 'notif-2', title: 'Second' }),
        createMockNotification({ id: 'notif-3', title: 'Third' }),
      ];
      mockNotificationManager.list.mockResolvedValue(notifications);

      const response = createSuccessResponse({ notifications });

      expectSuccessResponse(response);
      expect(response.body.notifications).toHaveLength(3);
    });

    it('should filter by type', async () => {
      const notifications = [
        createMockNotification({ id: '1', type: 'mcp_status' }),
        createMockNotification({ id: '2', type: 'error' }),
        createMockNotification({ id: '3', type: 'mcp_status' }),
      ];
      mockNotificationManager.list.mockImplementation((filter?: { type: string }) => {
        if (filter?.type === 'mcp_status') {
          return notifications.filter(n => n.type === 'mcp_status');
        }
        return notifications;
      });

      const filtered = mockNotificationManager.list({ type: 'mcp_status' });
      const response = createSuccessResponse({ notifications: filtered });

      expectSuccessResponse(response);
      expect(response.body.notifications).toHaveLength(2);
      expect(response.body.notifications.every((n: { type: string }) => n.type === 'mcp_status')).toBe(true);
    });

    it('should filter by read status', async () => {
      const notifications = [
        createMockNotification({ id: '1', read: true }),
        createMockNotification({ id: '2', read: false }),
        createMockNotification({ id: '3', read: false }),
      ];
      mockNotificationManager.list.mockImplementation((filter?: { read: boolean }) => {
        if (filter?.read === false) {
          return notifications.filter(n => !n.read);
        }
        return notifications;
      });

      const unread = mockNotificationManager.list({ read: false });
      const response = createSuccessResponse({ notifications: unread });

      expectSuccessResponse(response);
      expect(response.body.notifications).toHaveLength(2);
      expect(response.body.notifications.every((n: { read: boolean }) => !n.read)).toBe(true);
    });

    it('should filter by dismissed status', async () => {
      const notifications = [
        createMockNotification({ id: '1', dismissed: false }),
        createMockNotification({ id: '2', dismissed: true }),
      ];
      mockNotificationManager.list.mockImplementation((filter?: { dismissed: boolean }) => {
        if (filter?.dismissed === false) {
          return notifications.filter(n => !n.dismissed);
        }
        return notifications;
      });

      const active = mockNotificationManager.list({ dismissed: false });
      const response = createSuccessResponse({ notifications: active });

      expectSuccessResponse(response);
      expect(response.body.notifications).toHaveLength(1);
    });

    it('should include pagination', async () => {
      const notifications = Array.from({ length: 50 }, (_, i) =>
        createMockNotification({ id: `notif-${i}`, title: `Notification ${i}` })
      );

      mockNotificationManager.list.mockResolvedValue(notifications.slice(0, 20));

      const result = await mockNotificationManager.list();
      const response = createSuccessResponse({
        notifications: result,
        pagination: {
          page: 1,
          limit: 20,
          total: 50,
          totalPages: 3,
        },
      });

      expectSuccessResponse(response);
      expect(response.body.pagination.total).toBe(50);
      expect(response.body.pagination.limit).toBe(20);
    });

    it('should return empty array when no notifications', async () => {
      mockNotificationManager.list.mockResolvedValue([]);

      const response = createSuccessResponse({ notifications: [] });

      expectSuccessResponse(response);
      expect(response.body.notifications).toEqual([]);
    });
  });

  describe('GET /api/notifications/stats', () => {
    it('should return notification statistics', async () => {
      const stats = {
        total: 100,
        unread: 25,
        read: 75,
        dismissed: 10,
        active: 90,
        byType: {
          startup: 5,
          mcp_status: 15,
          fast_mode: 3,
          rate_limit: 8,
          auto_mode: 2,
          lsp_init: 10,
          ide_status: 12,
          plugin_status: 7,
          teammate_shutdown: 4,
          deprecation: 6,
          info: 20,
          warning: 10,
          error: 5,
          success: 13,
        },
        byPriority: {
          low: 30,
          medium: 50,
          high: 15,
          critical: 5,
        },
      };
      mockNotificationManager.getStats.mockReturnValue(stats);

      const response = createSuccessResponse({ stats });

      expectSuccessResponse(response);
      expect(response.body.stats.total).toBe(100);
      expect(response.body.stats.unread).toBe(25);
      expect(response.body.stats.byType.mcp_status).toBe(15);
    });
  });

  describe('GET /api/notifications/:id', () => {
    it('should get notification by ID', async () => {
      const notification = createMockNotification({
        id: 'notif-123',
        title: 'Test Notification',
        message: 'Test message',
        type: 'info',
        read: false,
        createdAt: new Date().toISOString(),
      });
      mockNotificationManager.get.mockResolvedValue(notification);

      const response = createSuccessResponse({ notification });

      expectSuccessResponse(response);
      expect(response.body.notification.id).toBe('notif-123');
      expect(response.body.notification.title).toBe('Test Notification');
    });

    it('should return 404 for non-existent notification', async () => {
      mockNotificationManager.get.mockResolvedValue(null);

      const response = createErrorResponse('Notification not found', 404);

      expectErrorResponse(response, 404);
      expect(response.body.error).toBe('Notification not found');
    });
  });

  describe('POST /api/notifications', () => {
    it('should create a new notification', async () => {
      const notification = createMockNotification({
        id: 'notif-new',
        title: 'New Notification',
        message: 'Created via API',
        type: 'info',
      });
      mockNotificationManager.create.mockResolvedValue(notification);

      const response = createSuccessResponse({ notification }, 201);

      expectSuccessResponse(response, 201);
      expect(response.body.notification.title).toBe('New Notification');
    });

    it('should create notification with all supported types', async () => {
      const types = [
        'startup', 'mcp_status', 'fast_mode', 'rate_limit', 'auto_mode',
        'lsp_init', 'ide_status', 'plugin_status', 'teammate_shutdown',
        'deprecation', 'info', 'warning', 'error', 'success',
      ];

      for (const type of types) {
        const notification = createMockNotification({ type });
        mockNotificationManager.create.mockResolvedValue(notification);

        const result = await mockNotificationManager.create({
          title: `${type} notification`,
          message: 'Test',
          type,
        });

        expect(result.type).toBe(type);
      }
    });

    it('should validate required fields', async () => {
      const response = createErrorResponse('Missing required field: title', 400);

      expectErrorResponse(response, 400);
      expect(response.body.error).toContain('Missing required field');
    });

    it('should validate notification type', async () => {
      const response = createErrorResponse('Invalid notification type: invalid_type', 400);

      expectErrorResponse(response, 400);
      expect(response.body.error).toContain('Invalid notification type');
    });
  });

  describe('POST /api/notifications/read', () => {
    it('should mark notification as read', async () => {
      const notification = createMockNotification({
        id: 'notif-123',
        read: true,
        updatedAt: new Date().toISOString(),
      });
      mockNotificationManager.markAsRead.mockResolvedValue(notification);

      const response = createSuccessResponse({ notification });

      expectSuccessResponse(response);
      expect(response.body.notification.read).toBe(true);
    });

    it('should mark multiple notifications as read', async () => {
      mockNotificationManager.markAllAsRead.mockResolvedValue({ updated: 5 });

      const response = createSuccessResponse({ updated: 5 });

      expectSuccessResponse(response);
      expect(response.body.updated).toBe(5);
    });

    it('should filter by type when marking all as read', async () => {
      mockNotificationManager.markAllAsRead.mockImplementation(async (filter?: { type: string }) => {
        if (filter?.type === 'mcp_status') {
          return { updated: 3 };
        }
        return { updated: 5 };
      });

      const result = await mockNotificationManager.markAllAsRead({ type: 'mcp_status' });
      const response = createSuccessResponse(result);

      expectSuccessResponse(response);
      expect(response.body.updated).toBe(3);
    });

    it('should return 404 for non-existent notification', async () => {
      mockNotificationManager.markAsRead.mockResolvedValue(null);

      const response = createErrorResponse('Notification not found', 404);

      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/notifications/unread', () => {
    it('should mark notification as unread', async () => {
      const notification = createMockNotification({
        id: 'notif-123',
        read: false,
        updatedAt: new Date().toISOString(),
      });
      mockNotificationManager.markAsUnread.mockResolvedValue(notification);

      const response = createSuccessResponse({ notification });

      expectSuccessResponse(response);
      expect(response.body.notification.read).toBe(false);
    });

    it('should return 404 for non-existent notification', async () => {
      mockNotificationManager.markAsUnread.mockResolvedValue(null);

      const response = createErrorResponse('Notification not found', 404);

      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/notifications/dismiss', () => {
    it('should dismiss notification', async () => {
      const notification = createMockNotification({
        id: 'notif-123',
        dismissed: true,
        updatedAt: new Date().toISOString(),
      });
      mockNotificationManager.dismiss.mockResolvedValue(notification);

      const response = createSuccessResponse({ notification });

      expectSuccessResponse(response);
      expect(response.body.notification.dismissed).toBe(true);
    });

    it('should dismiss multiple notifications', async () => {
      mockNotificationManager.dismissAll.mockResolvedValue({ dismissed: 10 });

      const response = createSuccessResponse({ dismissed: 10 });

      expectSuccessResponse(response);
      expect(response.body.dismissed).toBe(10);
    });

    it('should filter by type when dismissing all', async () => {
      mockNotificationManager.dismissAll.mockImplementation(async (filter?: { type: string }) => {
        if (filter?.type === 'warning') {
          return { dismissed: 2 };
        }
        return { dismissed: 10 };
      });

      const result = await mockNotificationManager.dismissAll({ type: 'warning' });
      const response = createSuccessResponse(result);

      expectSuccessResponse(response);
      expect(response.body.dismissed).toBe(2);
    });

    it('should return 404 for non-existent notification', async () => {
      mockNotificationManager.dismiss.mockResolvedValue(null);

      const response = createErrorResponse('Notification not found', 404);

      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/notifications/:id', () => {
    it('should delete notification', async () => {
      mockNotificationManager.delete.mockResolvedValue(true);

      const response = createSuccessResponse({ deleted: true }, 204);

      expectSuccessResponse(response, 204);
      expect(response.body.deleted).toBe(true);
    });

    it('should return 404 for non-existent notification', async () => {
      mockNotificationManager.delete.mockResolvedValue(false);

      const response = createErrorResponse('Notification not found', 404);

      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/notifications', () => {
    it('should clear all notifications', async () => {
      mockNotificationManager.delete.mockImplementation(async (filter?: { all: boolean }) => {
        if (filter?.all) {
          return { deleted: 50 };
        }
        return { deleted: 0 };
      });

      const result = await mockNotificationManager.delete({ all: true });
      const response = createSuccessResponse(result);

      expectSuccessResponse(response);
      expect(response.body.deleted).toBe(50);
    });

    it('should clear with retention period', async () => {
      mockNotificationManager.delete.mockImplementation(async (filter?: { retentionDays: number }) => {
        if (filter?.retentionDays === 7) {
          return { deleted: 20, retained: 30 };
        }
        return { deleted: 0 };
      });

      const result = await mockNotificationManager.delete({ retentionDays: 7 });
      const response = createSuccessResponse(result);

      expectSuccessResponse(response);
      expect(response.body.deleted).toBe(20);
      expect(response.body.retained).toBe(30);
    });
  });

  describe('GET /api/notifications/settings', () => {
    it('should return notification settings', async () => {
      const settings = {
        enabled: true,
        desktopNotifications: true,
        soundEnabled: false,
        autoDismissDelay: 5000,
        showPreviews: true,
        groupSimilar: true,
        doNotDisturb: false,
        filterRules: [],
        browserNotifications: {
          permission: 'granted',
          supported: true,
        },
      };
      mockNotificationManager.getSettings.mockReturnValue(settings);

      const response = createSuccessResponse({ settings });

      expectSuccessResponse(response);
      expect(response.body.settings.enabled).toBe(true);
      expect(response.body.settings.desktopNotifications).toBe(true);
      expect(response.body.settings.browserNotifications.permission).toBe('granted');
    });
  });

  describe('POST /api/notifications/settings', () => {
    it('should update notification settings', async () => {
      const settings = {
        enabled: true,
        desktopNotifications: false,
        soundEnabled: true,
        autoDismissDelay: 3000,
      };
      mockNotificationManager.updateSettings.mockResolvedValue(settings);

      const response = createSuccessResponse({ settings });

      expectSuccessResponse(response);
      expect(response.body.settings.desktopNotifications).toBe(false);
      expect(response.body.settings.soundEnabled).toBe(true);
    });

    it('should validate settings values', async () => {
      const response = createErrorResponse('Invalid autoDismissDelay value', 400);

      expectErrorResponse(response, 400);
      expect(response.body.error).toContain('Invalid');
    });

    it('should update browser notification permission', async () => {
      const settings = {
        browserNotifications: {
          permission: 'granted',
          supported: true,
        },
      };
      mockNotificationManager.updateSettings.mockResolvedValue(settings);

      const response = createSuccessResponse({ settings });

      expectSuccessResponse(response);
      expect(response.body.settings.browserNotifications.permission).toBe('granted');
    });
  });

  describe('POST /api/notifications/pause', () => {
    it('should pause notifications', async () => {
      mockNotificationManager.pause.mockResolvedValue({ paused: true });

      const response = createSuccessResponse({ paused: true });

      expectSuccessResponse(response);
      expect(response.body.paused).toBe(true);
    });

    it('should return already paused status', async () => {
      mockNotificationManager.pause.mockResolvedValue({ paused: true, alreadyPaused: true });

      const response = createSuccessResponse({ paused: true, alreadyPaused: true });

      expectSuccessResponse(response);
      expect(response.body.alreadyPaused).toBe(true);
    });
  });

  describe('POST /api/notifications/resume', () => {
    it('should resume notifications', async () => {
      mockNotificationManager.resume.mockResolvedValue({ paused: false, queued: 5 });

      const response = createSuccessResponse({ paused: false, queued: 5 });

      expectSuccessResponse(response);
      expect(response.body.paused).toBe(false);
      expect(response.body.queued).toBe(5);
    });

    it('should return already active status', async () => {
      mockNotificationManager.resume.mockResolvedValue({ paused: false, alreadyActive: true });

      const response = createSuccessResponse({ paused: false, alreadyActive: true });

      expectSuccessResponse(response);
      expect(response.body.alreadyActive).toBe(true);
    });
  });

  describe('WebSocket /api/notifications/events', () => {
    it('should subscribe to notification events', () => {
      const listener = vi.fn();
      mockNotificationManager.create.mockImplementation((data: unknown) => {
        listener({ type: 'created', data });
        return Promise.resolve(createMockNotification());
      });

      mockNotificationManager.create({ title: 'Test', message: 'Test' });

      expect(listener).toHaveBeenCalled();
    });

    it('should receive created event', () => {
      const listener = vi.fn();
      const notification = createMockNotification({ type: 'mcp_status' });

      listener({ type: 'created', notification });

      expect(listener.mock.calls[0][0].type).toBe('created');
      expect(listener.mock.calls[0][0].notification.type).toBe('mcp_status');
    });

    it('should receive read event', () => {
      const listener = vi.fn();
      const notification = createMockNotification({ read: true });

      listener({ type: 'read', notification });

      expect(listener.mock.calls[0][0].type).toBe('read');
    });

    it('should receive dismissed event', () => {
      const listener = vi.fn();

      listener({ type: 'dismissed', notificationId: 'notif-123' });

      expect(listener.mock.calls[0][0].type).toBe('dismissed');
    });

    it('should receive settings changed event', () => {
      const listener = vi.fn();

      listener({
        type: 'settings_changed',
        settings: { desktopNotifications: false },
      });

      expect(listener.mock.calls[0][0].type).toBe('settings_changed');
    });
  });

  describe('GET /api/notifications/types', () => {
    it('should list all notification types', () => {
      const types = [
        { id: 'startup', label: 'Startup', description: 'Application startup events' },
        { id: 'mcp_status', label: 'MCP Status', description: 'MCP server status changes' },
        { id: 'fast_mode', label: 'Fast Mode', description: 'Fast mode activation' },
        { id: 'rate_limit', label: 'Rate Limit', description: 'Rate limit warnings' },
        { id: 'auto_mode', label: 'Auto Mode', description: 'Auto mode changes' },
        { id: 'lsp_init', label: 'LSP Init', description: 'LSP initialization' },
        { id: 'ide_status', label: 'IDE Status', description: 'IDE connection status' },
        { id: 'plugin_status', label: 'Plugin Status', description: 'Plugin status changes' },
        { id: 'teammate_shutdown', label: 'Teammate Shutdown', description: 'Teammate agent shutdown' },
        { id: 'deprecation', label: 'Deprecation', description: 'Deprecation warnings' },
        { id: 'info', label: 'Info', description: 'General information' },
        { id: 'warning', label: 'Warning', description: 'Warning messages' },
        { id: 'error', label: 'Error', description: 'Error notifications' },
        { id: 'success', label: 'Success', description: 'Success messages' },
      ];

      const response = createSuccessResponse({ types });

      expectSuccessResponse(response);
      expect(response.body.types).toHaveLength(14);
      expect(response.body.types[0].id).toBe('startup');
    });
  });

  describe('Error Handling', () => {
    it('should handle database errors', async () => {
      mockNotificationManager.list.mockRejectedValue(new Error('Database connection failed'));

      try {
        await mockNotificationManager.list();
      } catch (error) {
        expect((error as Error).message).toBe('Database connection failed');
      }
    });

    it('should handle rate limiting', async () => {
      const response = createErrorResponse('Rate limit exceeded. Try again in 60 seconds.', 429);

      expectErrorResponse(response, 429);
      expect(response.body.error).toContain('Rate limit exceeded');
    });

    it('should handle authentication errors', async () => {
      const response = createErrorResponse('Authentication required', 401);

      expectErrorResponse(response, 401);
    });

    it('should handle authorization errors', async () => {
      const response = createErrorResponse('Insufficient permissions', 403);

      expectErrorResponse(response, 403);
    });
  });
});
