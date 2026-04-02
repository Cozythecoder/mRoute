/**
 * NotificationManager - Core notification management
 * Handles persistence, filtering, and event emission
 */

import { EventEmitter } from "node:events";
import type {
  Notification,
  NotificationSettings,
  NotificationFilter,
  NotificationListResult,
  NotificationEvent,
  NotificationEventType,
  NotificationStore,
} from "./types.js";
import { DEFAULT_NOTIFICATION_SETTINGS } from "./types.js";

export interface NotificationManagerOptions {
  storage?: NotificationStorage;
  settings?: Partial<NotificationSettings>;
}

export interface NotificationStorage {
  load(): Promise<NotificationStore>;
  save(store: NotificationStore): Promise<void>;
  clear(): Promise<void>;
}

// In-memory storage implementation
class MemoryStorage implements NotificationStorage {
  private store: NotificationStore = {
    notifications: [],
    settings: DEFAULT_NOTIFICATION_SETTINGS,
    lastUpdated: new Date(),
  };

  async load(): Promise<NotificationStore> {
    return { ...this.store };
  }

  async save(store: NotificationStore): Promise<void> {
    this.store = { ...store, lastUpdated: new Date() };
  }

  async clear(): Promise<void> {
    this.store = {
      notifications: [],
      settings: DEFAULT_NOTIFICATION_SETTINGS,
      lastUpdated: new Date(),
    };
  }
}

export class NotificationManager extends EventEmitter {
  private storage: NotificationStorage;
  private settings: NotificationSettings;
  private notifications: Notification[] = [];
  private initialized = false;

  constructor(options: NotificationManagerOptions = {}) {
    super();
    this.storage = options.storage ?? new MemoryStorage();
    this.settings = { ...DEFAULT_NOTIFICATION_SETTINGS, ...options.settings };
  }

  /**
   * Initialize the notification manager
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      const store = await this.storage.load();
      this.notifications = store.notifications;
      this.settings = { ...this.settings, ...store.settings };
      this.initialized = true;
    } catch (error) {
      // If storage fails, use defaults
      this.initialized = true;
    }
  }

  /**
   * Add a new notification
   */
  async add(notification: Notification): Promise<Notification> {
    await this.ensureInitialized();

    // Check if we should keep this notification based on settings
    const typeSettings = this.settings.typeSettings[notification.type];
    if (!typeSettings?.enabled) {
      return notification;
    }

    // Add to list
    this.notifications.unshift(notification);

    // Enforce max notifications limit
    if (this.notifications.length > this.settings.maxNotifications) {
      this.notifications = this.notifications.slice(0, this.settings.maxNotifications);
    }

    // Clean up old notifications based on retention
    await this.cleanupOldNotifications();

    // Persist
    await this.persist();

    // Emit event
    this.emitNotificationEvent("notification:created", notification);

    return notification;
  }

  /**
   * List notifications with optional filtering
   */
  async list(filter?: NotificationFilter): Promise<NotificationListResult> {
    await this.ensureInitialized();

    let filtered: Notification[] = [...this.notifications];

    if (filter) {
      if (filter.types?.length) {
        filtered = filtered.filter((n) => filter.types?.includes(n.type));
      }

      if (filter.priorities?.length) {
        filtered = filtered.filter((n) => filter.priorities?.includes(n.priority));
      }

      if (filter.statuses?.length) {
        filtered = filtered.filter((n) => filter.statuses?.includes(n.status));
      }

      if (filter.source) {
        filtered = filtered.filter((n) => n.source === filter.source);
      }

      if (filter.startDate) {
        filtered = filtered.filter((n) => n.timestamp >= filter.startDate!);
      }

      if (filter.endDate) {
        filtered = filtered.filter((n) => n.timestamp <= filter.endDate!);
      }

      if (filter.unreadOnly) {
        filtered = filtered.filter((n) => n.status === "unread");
      }
    }

    const unread = this.notifications.filter((n) => n.status === "unread").length;

    return {
      notifications: filtered,
      total: this.notifications.length,
      unread,
      hasMore: false, // Pagination can be added later
    };
  }

  /**
   * Mark a notification as read
   */
  async markAsRead(notificationId: string): Promise<Notification | null> {
    await this.ensureInitialized();

    const notification = this.notifications.find((n) => n.id === notificationId);
    if (!notification) return null;

    notification.status = "read";
    notification.readAt = new Date();

    await this.persist();
    this.emitNotificationEvent("notification:read", notification);

    return notification;
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(filter?: NotificationFilter): Promise<number> {
    await this.ensureInitialized();

    let toMark = this.notifications;

    if (filter) {
      if (filter.types?.length) {
        toMark = toMark.filter((n) => filter.types?.includes(n.type));
      }
      if (filter.priorities?.length) {
        toMark = toMark.filter((n) => filter.priorities?.includes(n.priority));
      }
    }

    const count = toMark.filter((n) => n.status === "unread").length;

    for (const notification of toMark) {
      if (notification.status === "unread") {
        notification.status = "read";
        notification.readAt = new Date();
      }
    }

    await this.persist();

    if (count > 0) {
      this.emit("notification:read");
    }

    return count;
  }

  /**
   * Dismiss a notification
   */
  async dismiss(notificationId: string): Promise<Notification | null> {
    await this.ensureInitialized();

    const notification = this.notifications.find((n) => n.id === notificationId);
    if (!notification) return null;

    notification.status = "dismissed";
    notification.dismissedAt = new Date();

    await this.persist();
    this.emitNotificationEvent("notification:dismissed", notification);

    return notification;
  }

  /**
   * Dismiss all notifications matching filter
   */
  async dismissAll(filter?: NotificationFilter): Promise<number> {
    await this.ensureInitialized();

    let toDismiss = this.notifications;

    if (filter) {
      if (filter.types?.length) {
        toDismiss = toDismiss.filter((n) => filter.types?.includes(n.type));
      }
      if (filter.priorities?.length) {
        toDismiss = toDismiss.filter((n) => filter.priorities?.includes(n.priority));
      }
      if (filter.statuses?.length) {
        toDismiss = toDismiss.filter((n) => filter.statuses?.includes(n.status));
      }
    }

    const count = toDismiss.length;

    for (const notification of toDismiss) {
      notification.status = "dismissed";
      notification.dismissedAt = new Date();
    }

    await this.persist();

    if (count > 0) {
      this.emit("notification:dismissed");
    }

    return count;
  }

  /**
   * Clear all notifications
   */
  async clear(): Promise<void> {
    await this.ensureInitialized();

    this.notifications = [];
    await this.persist();
    this.emit("notification:cleared");
  }

  /**
   * Get current settings
   */
  async getSettings(): Promise<NotificationSettings> {
    await this.ensureInitialized();
    return { ...this.settings };
  }

  /**
   * Update settings
   */
  async updateSettings(newSettings: Partial<NotificationSettings>): Promise<NotificationSettings> {
    await this.ensureInitialized();

    this.settings = { ...this.settings, ...newSettings };
    await this.persist();

    this.emitNotificationEvent("settings:updated", undefined, this.settings);

    return this.settings;
  }

  /**
   * Get unread count
   */
  async getUnreadCount(): Promise<number> {
    await this.ensureInitialized();
    return this.notifications.filter((n) => n.status === "unread").length;
  }

  /**
   * Get notification by ID
   */
  async get(notificationId: string): Promise<Notification | null> {
    await this.ensureInitialized();
    return this.notifications.find((n) => n.id === notificationId) || null;
  }

  /**
   * Delete a notification permanently
   */
  async delete(notificationId: string): Promise<boolean> {
    await this.ensureInitialized();

    const index = this.notifications.findIndex((n) => n.id === notificationId);
    if (index === -1) return false;

    this.notifications.splice(index, 1);
    await this.persist();

    return true;
  }

  /**
   * Clean up old notifications based on retention settings
   */
  private async cleanupOldNotifications(): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.settings.retentionDays);

    this.notifications = this.notifications.filter(
      (n) => n.timestamp >= cutoffDate || n.status === "unread"
    );
  }

  /**
   * Persist current state to storage
   */
  private async persist(): Promise<void> {
    const store: NotificationStore = {
      notifications: this.notifications,
      settings: this.settings,
      lastUpdated: new Date(),
    };
    await this.storage.save(store);
  }

  /**
   * Ensure initialized
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }

  /**
   * Emit notification event
   */
  private emitNotificationEvent(
    type: NotificationEventType,
    notification?: Notification,
    settings?: NotificationSettings
  ): void {
    const event: NotificationEvent = {
      type,
      timestamp: new Date(),
      notification,
      settings,
    };
    this.emit(type, event);
  }
}

// Singleton instance for shared use
let globalNotificationManager: NotificationManager | null = null;

export function getGlobalNotificationManager(): NotificationManager {
  if (!globalNotificationManager) {
    globalNotificationManager = new NotificationManager();
  }
  return globalNotificationManager;
}

export function setGlobalNotificationManager(manager: NotificationManager): void {
  globalNotificationManager = manager;
}
