/**
 * Notification Service - Web UI notifications
 * Provides browser notification API integration and in-app toast system
 */

import type {
  Notification,
  NotificationSettings,
  NotificationFilter,
  NotificationType,
  NotificationPriority,
} from "@mroute/core";

const API_BASE = "/api";

export interface ToastNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  priority: NotificationPriority;
  timestamp: Date;
  duration?: number;
  actions?: { id: string; label: string; action: () => void }[];
}

export class NotificationService {
  private browserPermission: NotificationPermission = "default";
  private toastListeners: Set<(toast: ToastNotification) => void> = new Set();
  private settings: NotificationSettings | null = null;

  constructor() {
    this.initBrowserNotifications();
  }

  // ===== BROWSER NOTIFICATIONS =====

  private async initBrowserNotifications(): Promise<void> {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }

    this.browserPermission = Notification.permission;

    if (this.browserPermission === "default") {
      // Don't request automatically - let user enable via settings
    }
  }

  async requestBrowserPermission(): Promise<boolean> {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return false;
    }

    if (this.browserPermission === "granted") {
      return true;
    }

    const permission = await Notification.requestPermission();
    this.browserPermission = permission;
    return permission === "granted";
  }

  async showBrowserNotification(
    title: string,
    options?: {
      body?: string;
      icon?: string;
      tag?: string;
      requireInteraction?: boolean;
    }
  ): Promise<boolean> {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return false;
    }

    if (this.browserPermission !== "granted") {
      const granted = await this.requestBrowserPermission();
      if (!granted) return false;
    }

    try {
      const notification = new Notification(title, {
        body: options?.body,
        icon: options?.icon || "/favicon.ico",
        tag: options?.tag,
        requireInteraction: options?.requireInteraction,
      });

      notification.onclick = () => {
        window.focus();
        notification.close();
      };

      return true;
    } catch {
      return false;
    }
  }

  // ===== TOAST NOTIFICATIONS =====

  showToast(toast: Omit<ToastNotification, "id" | "timestamp">): string {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    const fullToast: ToastNotification = {
      ...toast,
      id,
      timestamp: new Date(),
    };

    this.toastListeners.forEach((listener) => listener(fullToast));
    return id;
  }

  onToast(listener: (toast: ToastNotification) => void): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }

  // ===== API METHODS =====

  async listNotifications(filter?: NotificationFilter): Promise<{
    notifications: Notification[];
    total: number;
    unread: number;
    hasMore: boolean;
  }> {
    const params = new URLSearchParams();

    if (filter?.types) {
      params.set("types", filter.types.join(","));
    }
    if (filter?.priorities) {
      params.set("priorities", filter.priorities.join(","));
    }
    if (filter?.statuses) {
      params.set("statuses", filter.statuses.join(","));
    }
    if (filter?.source) {
      params.set("source", filter.source);
    }
    if (filter?.unreadOnly) {
      params.set("unreadOnly", "true");
    }
    if (filter?.startDate) {
      params.set("startDate", filter.startDate.toISOString());
    }
    if (filter?.endDate) {
      params.set("endDate", filter.endDate.toISOString());
    }

    const response = await fetch(`${API_BASE}/notifications?${params.toString()}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch notifications: ${response.statusText}`);
    }

    return response.json();
  }

  async getUnreadCount(): Promise<number> {
    const response = await fetch(`${API_BASE}/notifications/unread-count`);
    if (!response.ok) {
      throw new Error(`Failed to fetch unread count: ${response.statusText}`);
    }

    const data = await response.json();
    return data.count;
  }

  async markAsRead(notificationId: string): Promise<boolean> {
    const response = await fetch(`${API_BASE}/notifications/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: notificationId }),
    });

    if (!response.ok) {
      throw new Error(`Failed to mark notification as read: ${response.statusText}`);
    }

    const data = await response.json();
    return data.success;
  }

  async markAllAsRead(filter?: NotificationFilter): Promise<number> {
    const body: Record<string, unknown> = { all: true };

    if (filter?.types) {
      body.types = filter.types;
    }
    if (filter?.priorities) {
      body.priorities = filter.priorities;
    }

    const response = await fetch(`${API_BASE}/notifications/read`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`Failed to mark all as read: ${response.statusText}`);
    }

    const data = await response.json();
    return data.markedCount;
  }

  async dismissNotification(notificationId: string): Promise<boolean> {
    const response = await fetch(`${API_BASE}/notifications/dismiss`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: notificationId }),
    });

    if (!response.ok) {
      throw new Error(`Failed to dismiss notification: ${response.statusText}`);
    }

    const data = await response.json();
    return data.success;
  }

  async dismissAll(filter?: NotificationFilter): Promise<number> {
    const body: Record<string, unknown> = { all: true };

    if (filter?.types) {
      body.types = filter.types;
    }
    if (filter?.priorities) {
      body.priorities = filter.priorities;
    }

    const response = await fetch(`${API_BASE}/notifications/dismiss`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`Failed to dismiss all: ${response.statusText}`);
    }

    const data = await response.json();
    return data.dismissedCount;
  }

  async getSettings(): Promise<NotificationSettings> {
    if (this.settings) {
      return this.settings;
    }

    const response = await fetch(`${API_BASE}/notifications/settings`);
    if (!response.ok) {
      throw new Error(`Failed to fetch settings: ${response.statusText}`);
    }

    this.settings = await response.json();
    return this.settings!;
  }

  async updateSettings(settings: Partial<NotificationSettings>): Promise<NotificationSettings> {
    const response = await fetch(`${API_BASE}/notifications/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });

    if (!response.ok) {
      throw new Error(`Failed to update settings: ${response.statusText}`);
    }

    const data = await response.json();
    this.settings = data.settings;
    return data.settings;
  }

  async clearAll(): Promise<void> {
    const response = await fetch(`${API_BASE}/notifications/clear`, {
      method: "POST",
    });

    if (!response.ok) {
      throw new Error(`Failed to clear notifications: ${response.statusText}`);
    }
  }

  async testNotification(
    type: NotificationType,
    overrides?: Partial<Notification>
  ): Promise<Notification> {
    const response = await fetch(`${API_BASE}/notifications/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...overrides }),
    });

    if (!response.ok) {
      throw new Error(`Failed to create test notification: ${response.statusText}`);
    }

    const data = await response.json();
    return data.notification;
  }

  // ===== UTILITY METHODS =====

  getIconForType(type: NotificationType): string {
    const icons: Record<NotificationType, string> = {
      startup: "rocket",
      mcp_status: "plug",
      fast_mode: "zap",
      rate_limit: "clock",
      auto_mode: "bot",
      lsp_init: "file-code",
      ide_status: "monitor",
      plugin_status: "puzzle",
      teammate_shutdown: "user-x",
      deprecation: "alert-triangle",
      info: "info",
      warning: "alert-triangle",
      error: "x-circle",
      success: "check-circle",
    };
    return icons[type] || "bell";
  }

  getColorForType(type: NotificationType): { bg: string; text: string; border: string } {
    const colors: Record<NotificationType, { bg: string; text: string; border: string }> = {
      startup: { bg: "bg-indigo-50", text: "text-indigo-700", border: "border-indigo-200" },
      mcp_status: { bg: "bg-violet-50", text: "text-violet-700", border: "border-violet-200" },
      fast_mode: { bg: "bg-green-50", text: "text-green-700", border: "border-green-200" },
      rate_limit: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
      auto_mode: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
      lsp_init: { bg: "bg-pink-50", text: "text-pink-700", border: "border-pink-200" },
      ide_status: { bg: "bg-cyan-50", text: "text-cyan-700", border: "border-cyan-200" },
      plugin_status: { bg: "bg-lime-50", text: "text-lime-700", border: "border-lime-200" },
      teammate_shutdown: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" },
      deprecation: { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" },
      info: { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
      warning: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
      error: { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" },
      success: { bg: "bg-green-50", text: "text-green-700", border: "border-green-200" },
    };
    return colors[type] || { bg: "bg-gray-50", text: "text-gray-700", border: "border-gray-200" };
  }

  getPriorityColor(priority: NotificationPriority): string {
    const colors: Record<NotificationPriority, string> = {
      low: "bg-gray-100 text-gray-600",
      normal: "bg-blue-100 text-blue-600",
      high: "bg-amber-100 text-amber-600",
      urgent: "bg-red-100 text-red-600",
    };
    return colors[priority];
  }
}

// Singleton instance
let globalNotificationService: NotificationService | null = null;

export function getNotificationService(): NotificationService {
  if (!globalNotificationService) {
    globalNotificationService = new NotificationService();
  }
  return globalNotificationService;
}
