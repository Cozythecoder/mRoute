/**
 * Notification types for mRoute
 * Supports both web (browser) and terminal notifications
 */

// ===== NOTIFICATION TYPES =====

export type NotificationType =
  | "startup"
  | "mcp_status"
  | "fast_mode"
  | "rate_limit"
  | "auto_mode"
  | "lsp_init"
  | "ide_status"
  | "plugin_status"
  | "teammate_shutdown"
  | "deprecation"
  | "info"
  | "warning"
  | "error"
  | "success";

export type NotificationPriority = "low" | "normal" | "high" | "urgent";

export type NotificationStatus = "unread" | "read" | "dismissed";

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  priority: NotificationPriority;
  status: NotificationStatus;
  timestamp: Date;
  dismissedAt?: Date;
  readAt?: Date;
  metadata?: NotificationMetadata;
  actions?: NotificationAction[];
  source?: string;
}

export interface NotificationMetadata {
  // MCP-specific
  mcpServerName?: string;
  mcpConnected?: boolean;
  mcpError?: string;

  // Rate limit specific
  rateLimitReset?: Date;
  rateLimitRemaining?: number;
  provider?: string;

  // Teammate specific
  teammateId?: string;
  teammateName?: string;

  // Plugin specific
  pluginName?: string;
  pluginVersion?: string;
  pluginInstalled?: boolean;

  // LSP specific
  lspLanguage?: string;
  lspInitialized?: boolean;

  // IDE specific
  ideName?: string;
  ideVersion?: string;
  ideConnected?: boolean;

  // Deprecation specific
  deprecatedFeature?: string;
  replacementFeature?: string;
  deprecationVersion?: string;
  removalVersion?: string;

  // Fast mode specific
  fastModeAvailable?: boolean;
  fastModeReason?: string;

  // Auto mode specific
  autoModeAvailable?: boolean;
  autoModeReason?: string;

  // Generic
  [key: string]: unknown;
}

export interface NotificationAction {
  id: string;
  label: string;
  type: "link" | "button" | "dismiss" | "confirm";
  url?: string;
  command?: string;
  primary?: boolean;
}

// ===== NOTIFICATION SETTINGS =====

export interface NotificationSettings {
  // Global settings
  enabled: boolean;
  browserNotifications: boolean;
  soundEnabled: boolean;
  terminalNotifications: boolean;
  desktopNotifications: boolean;

  // Priority-based settings
  showLowPriority: boolean;
  showNormalPriority: boolean;
  showHighPriority: boolean;
  showUrgentPriority: boolean;

  // Type-specific settings
  typeSettings: Record<NotificationType, NotificationTypeSettings>;

  // Retention
  retentionDays: number;
  maxNotifications: number;

  // Terminal-specific
  terminalBell: boolean;
  terminalVisualBell: boolean;
  terminalTerminalApps: TerminalType[];
}

export interface NotificationTypeSettings {
  enabled: boolean;
  browser: boolean;
  terminal: boolean;
  sound: boolean;
  desktop: boolean;
  minPriority: NotificationPriority;
}

export type TerminalType = "iterm2" | "kitty" | "ghostty" | "tmux" | "screen" | "generic";

// ===== NOTIFICATION FILTERS =====

export interface NotificationFilter {
  types?: NotificationType[];
  priorities?: NotificationPriority[];
  statuses?: NotificationStatus[];
  startDate?: Date;
  endDate?: Date;
  source?: string;
  unreadOnly?: boolean;
}

export interface NotificationListResult {
  notifications: Notification[];
  total: number;
  unread: number;
  hasMore: boolean;
}

// ===== NOTIFICATION EVENTS =====

export type NotificationEventType =
  | "notification:created"
  | "notification:read"
  | "notification:dismissed"
  | "notification:cleared"
  | "settings:updated";

export interface NotificationEvent {
  type: NotificationEventType;
  timestamp: Date;
  notification?: Notification;
  settings?: NotificationSettings;
}

// ===== TERMINAL NOTIFICATION TYPES =====

export interface TerminalNotificationOptions {
  title: string;
  message: string;
  type?: NotificationType;
  priority?: NotificationPriority;
  terminal?: TerminalType;
}

export interface DesktopNotificationOptions {
  title: string;
  body: string;
  icon?: string;
  urgency?: "low" | "normal" | "critical";
  actions?: { id: string; label: string }[];
}

// ===== COMPOSITE NOTIFICATION OPTIONS =====

export interface CompositeNotificationOptions {
  title: string;
  message: string;
  priority?: "low" | "normal" | "high" | "urgent";
  terminal?: boolean;
  desktop?: boolean;
  bell?: boolean;
  flash?: boolean;
}

// ===== NOTIFICATION STORE (for persistence) =====

export interface NotificationStore {
  notifications: Notification[];
  settings: NotificationSettings;
  lastUpdated: Date;
}

// ===== DEFAULT SETTINGS =====

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  browserNotifications: true,
  soundEnabled: false,
  terminalNotifications: true,
  desktopNotifications: true,

  showLowPriority: true,
  showNormalPriority: true,
  showHighPriority: true,
  showUrgentPriority: true,

  typeSettings: {
    startup: { enabled: true, browser: false, terminal: true, sound: false, desktop: false, minPriority: "normal" },
    mcp_status: { enabled: true, browser: true, terminal: true, sound: false, desktop: true, minPriority: "normal" },
    fast_mode: { enabled: true, browser: true, terminal: true, sound: false, desktop: false, minPriority: "low" },
    rate_limit: { enabled: true, browser: true, terminal: true, sound: true, desktop: true, minPriority: "high" },
    auto_mode: { enabled: true, browser: true, terminal: true, sound: false, desktop: false, minPriority: "normal" },
    lsp_init: { enabled: true, browser: false, terminal: true, sound: false, desktop: false, minPriority: "low" },
    ide_status: { enabled: true, browser: false, terminal: true, sound: false, desktop: false, minPriority: "normal" },
    plugin_status: { enabled: true, browser: true, terminal: true, sound: false, desktop: false, minPriority: "normal" },
    teammate_shutdown: { enabled: true, browser: true, terminal: true, sound: false, desktop: true, minPriority: "high" },
    deprecation: { enabled: true, browser: true, terminal: true, sound: false, desktop: true, minPriority: "high" },
    info: { enabled: true, browser: true, terminal: true, sound: false, desktop: false, minPriority: "low" },
    warning: { enabled: true, browser: true, terminal: true, sound: false, desktop: true, minPriority: "normal" },
    error: { enabled: true, browser: true, terminal: true, sound: true, desktop: true, minPriority: "high" },
    success: { enabled: true, browser: true, terminal: true, sound: false, desktop: false, minPriority: "low" },
  },

  retentionDays: 30,
  maxNotifications: 1000,

  terminalBell: true,
  terminalVisualBell: true,
  terminalTerminalApps: ["iterm2", "kitty", "ghostty", "generic"],
};

// ===== NOTIFICATION FACTORIES =====

export function createNotification(
  type: NotificationType,
  title: string,
  message: string,
  priority: NotificationPriority = "normal",
  metadata?: NotificationMetadata,
  actions?: NotificationAction[]
): Notification {
  return {
    id: generateNotificationId(),
    type,
    title,
    message,
    priority,
    status: "unread",
    timestamp: new Date(),
    metadata,
    actions,
  };
}

function generateNotificationId(): string {
  return `notif_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}

// Predefined notification factories
export const NotificationFactories = {
  startup(message: string, metadata?: NotificationMetadata): Notification {
    return createNotification("startup", "mRoute Started", message, "normal", metadata);
  },

  mcpStatus(connected: boolean, serverName: string, error?: string): Notification {
    const title = connected ? "MCP Connected" : "MCP Disconnected";
    const message = connected
      ? `Connected to MCP server: ${serverName}`
      : `Disconnected from MCP server: ${serverName}${error ? ` (${error})` : ""}`;
    return createNotification(
      "mcp_status",
      title,
      message,
      connected ? "low" : "high",
      { mcpServerName: serverName, mcpConnected: connected, mcpError: error }
    );
  },

  fastMode(available: boolean, reason?: string): Notification {
    return createNotification(
      "fast_mode",
      available ? "Fast Mode Available" : "Fast Mode Unavailable",
      available ? "Fast mode is now available" : reason || "Fast mode is currently unavailable",
      available ? "low" : "normal",
      { fastModeAvailable: available, fastModeReason: reason }
    );
  },

  rateLimit(provider: string, resetAt: Date, remaining: number): Notification {
    return createNotification(
      "rate_limit",
      "Rate Limit Warning",
      `${provider} rate limit approaching. ${remaining} requests remaining. Resets at ${resetAt.toLocaleTimeString()}`,
      "high",
      {
        provider,
        rateLimitReset: resetAt,
        rateLimitRemaining: remaining,
      },
      [
        { id: "dismiss", label: "Dismiss", type: "dismiss" },
        { id: "view_usage", label: "View Usage", type: "link", url: "/usage" },
      ]
    );
  },

  autoMode(available: boolean, reason?: string): Notification {
    return createNotification(
      "auto_mode",
      available ? "Auto Mode Available" : "Auto Mode Unavailable",
      available ? "Auto mode is now available" : reason || "Auto mode is currently unavailable",
      available ? "low" : "normal",
      { autoModeAvailable: available, autoModeReason: reason }
    );
  },

  lspInit(language: string, initialized: boolean): Notification {
    return createNotification(
      "lsp_init",
      initialized ? "LSP Initialized" : "LSP Failed to Initialize",
      `${language} language server ${initialized ? "initialized" : "failed to initialize"}`,
      initialized ? "low" : "high",
      { lspLanguage: language, lspInitialized: initialized }
    );
  },

  ideStatus(ideName: string, connected: boolean): Notification {
    return createNotification(
      "ide_status",
      connected ? `${ideName} Connected` : `${ideName} Disconnected`,
      connected ? `${ideName} is now connected` : `${ideName} has disconnected`,
      connected ? "low" : "normal",
      { ideName, ideConnected: connected }
    );
  },

  pluginStatus(pluginName: string, installed: boolean, version?: string): Notification {
    return createNotification(
      "plugin_status",
      installed ? `${pluginName} Installed` : `${pluginName} Uninstalled`,
      installed
        ? `${pluginName}${version ? ` v${version}` : ""} has been installed`
        : `${pluginName} has been uninstalled`,
      "normal",
      { pluginName, pluginVersion: version, pluginInstalled: installed }
    );
  },

  teammateShutdown(teammateId: string, teammateName?: string): Notification {
    return createNotification(
      "teammate_shutdown",
      "Teammate Shutdown",
      teammateName
        ? `Teammate "${teammateName}" has shut down`
        : `Teammate ${teammateId} has shut down`,
      "high",
      { teammateId, teammateName }
    );
  },

  deprecation(feature: string, replacement: string, version: string): Notification {
    return createNotification(
      "deprecation",
      `Deprecation Warning: ${feature}`,
      `"${feature}" is deprecated and will be removed in version ${version}. Please use "${replacement}" instead.`,
      "high",
      {
        deprecatedFeature: feature,
        replacementFeature: replacement,
        removalVersion: version,
      },
      [
        { id: "dismiss", label: "Dismiss", type: "dismiss" },
        { id: "view_docs", label: "View Documentation", type: "link", url: `/docs/migration/${replacement}` },
      ]
    );
  },
};

// ===== UTILITY FUNCTIONS =====

export function shouldShowNotification(
  notification: Notification,
  settings: NotificationSettings
): boolean {
  if (!settings.enabled) return false;

  const typeSettings = settings.typeSettings[notification.type];
  if (!typeSettings?.enabled) return false;

  const priorityOrder = { low: 0, normal: 1, high: 2, urgent: 3 };
  const minPriority = priorityOrder[typeSettings.minPriority];
  const notifPriority = priorityOrder[notification.priority];

  return notifPriority >= minPriority;
}

export function getNotificationIcon(type: NotificationType): string {
  const icons: Record<NotificationType, string> = {
    startup: "🚀",
    mcp_status: "🔌",
    fast_mode: "⚡",
    rate_limit: "⏱️",
    auto_mode: "🤖",
    lsp_init: "📝",
    ide_status: "💻",
    plugin_status: "🔧",
    teammate_shutdown: "👋",
    deprecation: "⚠️",
    info: "ℹ️",
    warning: "⚠️",
    error: "❌",
    success: "✅",
  };
  return icons[type] || "📢";
}

export function getNotificationColor(type: NotificationType): string {
  const colors: Record<NotificationType, string> = {
    startup: "#6366f1",
    mcp_status: "#8b5cf6",
    fast_mode: "#22c55e",
    rate_limit: "#f59e0b",
    auto_mode: "#3b82f6",
    lsp_init: "#ec4899",
    ide_status: "#06b6d4",
    plugin_status: "#84cc16",
    teammate_shutdown: "#ef4444",
    deprecation: "#f97316",
    info: "#3b82f6",
    warning: "#f59e0b",
    error: "#ef4444",
    success: "#22c55e",
  };
  return colors[type] || "#6b7280";
}
