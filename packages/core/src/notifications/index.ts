/**
 * Notifications module for mRoute
 * Supports browser, terminal, and desktop notifications
 */

// Types
export * from "./types.js";

// Manager
export { NotificationManager, getGlobalNotificationManager, setGlobalNotificationManager } from "./manager.js";

// Terminal notifications
export {
  detectTerminal,
  sendTerminalNotification,
  sendDesktopNotification,
  sendBell,
  setTerminalTitle,
  setUrgentHint,
  flashTerminal,
  isTerminalNotificationSupported,
  isDesktopNotificationSupported,
  notify,
  iTerm2,
  kitty,
  ghostty,
  generic,
} from "./terminal.js";
