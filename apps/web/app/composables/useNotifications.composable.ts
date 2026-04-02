/**
 * useNotifications composable for Vue components
 */

import type {
  Notification,
  NotificationSettings,
  NotificationFilter,
  NotificationType,
  NotificationPriority,
} from "@mroute/core";
import { getNotificationService, type ToastNotification } from "./useNotifications.service";

export interface UseNotificationsOptions {
  autoRefresh?: boolean;
  refreshInterval?: number;
}

export function useNotifications(options: UseNotificationsOptions = {}) {
  const service = getNotificationService();

  const notifications = ref<Notification[]>([]);
  const unreadCount = ref(0);
  const settings = ref<NotificationSettings | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const unreadNotifications = computed(() =>
    notifications.value.filter((n: Notification) => n.status === "unread")
  );

  const readNotifications = computed(() =>
    notifications.value.filter((n: Notification) => n.status === "read")
  );

  const dismissedNotifications = computed(() =>
    notifications.value.filter((n: Notification) => n.status === "dismissed")
  );

  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let toastUnsubscribe: (() => void) | null = null;

  // ===== DATA FETCHING =====

  async function fetchNotifications(filter?: NotificationFilter) {
    loading.value = true;
    error.value = null;

    try {
      const result = await service.listNotifications(filter);
      notifications.value = result.notifications.map((n) => ({
        ...n,
        timestamp: new Date(n.timestamp),
        dismissedAt: n.dismissedAt ? new Date(n.dismissedAt) : undefined,
        readAt: n.readAt ? new Date(n.readAt) : undefined,
      }));
      unreadCount.value = result.unread;
      return result;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Failed to fetch notifications";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function fetchUnreadCount() {
    try {
      const count = await service.getUnreadCount();
      unreadCount.value = count;
      return count;
    } catch (err) {
      console.error("Failed to fetch unread count:", err);
      return 0;
    }
  }

  async function fetchSettings() {
    try {
      const result = await service.getSettings();
      settings.value = result;
      return result;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Failed to fetch settings";
      throw err;
    }
  }

  // ===== ACTIONS =====

  async function markAsRead(notificationId: string) {
    const success = await service.markAsRead(notificationId);
    if (success) {
      const notification = notifications.value.find((n: Notification) => n.id === notificationId);
      if (notification) {
        notification.status = "read";
        notification.readAt = new Date();
      }
      await fetchUnreadCount();
    }
    return success;
  }

  async function markAllAsRead(filter?: NotificationFilter) {
    const count = await service.markAllAsRead(filter);
    if (count > 0) {
      await fetchNotifications();
    }
    return count;
  }

  async function dismiss(notificationId: string) {
    const success = await service.dismissNotification(notificationId);
    if (success) {
      const notification = notifications.value.find((n: Notification) => n.id === notificationId);
      if (notification) {
        notification.status = "dismissed";
        notification.dismissedAt = new Date();
      }
      await fetchUnreadCount();
    }
    return success;
  }

  async function dismissAll(filter?: NotificationFilter) {
    const count = await service.dismissAll(filter);
    if (count > 0) {
      await fetchNotifications();
    }
    return count;
  }

  async function updateSettings(newSettings: Partial<NotificationSettings>) {
    const result = await service.updateSettings(newSettings);
    settings.value = result;
    return result;
  }

  async function clearAll() {
    await service.clearAll();
    notifications.value = [];
    unreadCount.value = 0;
  }

  async function requestBrowserPermission(): Promise<boolean> {
    return service.requestBrowserPermission();
  }

  async function showBrowserNotification(
    title: string,
    options?: { body?: string; icon?: string }
  ): Promise<boolean> {
    return service.showBrowserNotification(title, options);
  }

  // ===== TOAST NOTIFICATIONS =====

  function showToast(toast: Omit<ToastNotification, "id" | "timestamp">): string {
    return service.showToast(toast);
  }

  function showSuccess(message: string, title = "Success"): string {
    return showToast({
      type: "success",
      title,
      message,
      priority: "low",
      duration: 5000,
    });
  }

  function showError(message: string, title = "Error"): string {
    return showToast({
      type: "error",
      title,
      message,
      priority: "high",
      duration: 8000,
    });
  }

  function showWarning(message: string, title = "Warning"): string {
    return showToast({
      type: "warning",
      title,
      message,
      priority: "normal",
      duration: 6000,
    });
  }

  function showInfo(message: string, title = "Info"): string {
    return showToast({
      type: "info",
      title,
      message,
      priority: "low",
      duration: 4000,
    });
  }

  // ===== UTILITY =====

  function getIcon(type: NotificationType): string {
    return service.getIconForType(type);
  }

  function getColors(type: NotificationType) {
    return service.getColorForType(type);
  }

  function getPriorityClass(priority: NotificationPriority): string {
    return service.getPriorityColor(priority);
  }

  function groupByType(notifs: Notification[]): Record<NotificationType, Notification[]> {
    return notifs.reduce((acc, notification) => {
      if (!acc[notification.type]) {
        acc[notification.type] = [];
      }
      acc[notification.type].push(notification);
      return acc;
    }, {} as Record<NotificationType, Notification[]>);
  }

  function groupByDate(notifs: Notification[]): Record<string, Notification[]> {
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    return notifs.reduce((acc, notification) => {
      const date = notification.timestamp.toDateString();
      let key: string;

      if (date === today) {
        key = "Today";
      } else if (date === yesterday) {
        key = "Yesterday";
      } else {
        key = notification.timestamp.toLocaleDateString();
      }

      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key]!.push(notification);
      return acc;
    }, {} as Record<string, Notification[]>);
  }

  // ===== LIFECYCLE =====

  onMounted(() => {
    // Fetch initial data
    fetchNotifications();
    fetchUnreadCount();
    fetchSettings();

    // Set up auto-refresh
    if (options.autoRefresh !== false) {
      const interval = options.refreshInterval || 30000; // 30 seconds default
      refreshTimer = setInterval(() => {
        fetchUnreadCount();
      }, interval);
    }
  });

  onUnmounted(() => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
    }
    if (toastUnsubscribe) {
      (toastUnsubscribe as () => void)();
    }
  });

  return {
    // State
    notifications,
    unreadCount,
    settings,
    loading,
    error,

    // Computed
    unreadNotifications,
    readNotifications,
    dismissedNotifications,

    // Actions
    fetchNotifications,
    fetchUnreadCount,
    fetchSettings,
    markAsRead,
    markAllAsRead,
    dismiss,
    dismissAll,
    updateSettings,
    clearAll,
    requestBrowserPermission,
    showBrowserNotification,

    // Toast
    showToast,
    showSuccess,
    showError,
    showWarning,
    showInfo,

    // Utility
    getIcon,
    getColors,
    getPriorityClass,
    groupByType,
    groupByDate,
  };
}

export default useNotifications;
