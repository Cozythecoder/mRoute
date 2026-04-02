/**
 * Terminal Notifications - Desktop/Terminal integration for notifications
 * Supports: iTerm2, Kitty, Ghostty, Tmux, and generic terminals
 */

import { spawn } from "node:child_process";
import type { TerminalNotificationOptions, DesktopNotificationOptions, TerminalType, CompositeNotificationOptions } from "./types.js";

// ===== TERMINAL DETECTION =====

export interface TerminalInfo {
  type: TerminalType;
  supportedFeatures: {
    notifications: boolean;
    bell: boolean;
    visualBell: boolean;
    desktopIntegration: boolean;
  };
}

export function detectTerminal(): TerminalInfo {
  const term = process.env.TERM || "";
  const termProgram = process.env.TERM_PROGRAM || "";
  const kittyWindowId = process.env.KITTY_WINDOW_ID;
  const ghosttyVersion = process.env.GHOSTTY_VERSION;
  const tmux = process.env.TMUX;
  const tmuxPane = process.env.TMUX_PANE;

  // Check for Kitty
  if (kittyWindowId || termProgram === "iTerm.app" || term === "xterm-kitty") {
    return {
      type: "kitty",
      supportedFeatures: {
        notifications: true,
        bell: true,
        visualBell: true,
        desktopIntegration: true,
      },
    };
  }

  // Check for Ghostty
  if (ghosttyVersion || termProgram === "ghostty") {
    return {
      type: "ghostty",
      supportedFeatures: {
        notifications: true,
        bell: true,
        visualBell: true,
        desktopIntegration: true,
      },
    };
  }

  // Check for iTerm2
  if (termProgram === "iTerm.app" || process.env.ITERM_SESSION_ID) {
    return {
      type: "iterm2",
      supportedFeatures: {
        notifications: true,
        bell: true,
        visualBell: true,
        desktopIntegration: true,
      },
    };
  }

  // Check for tmux
  if (tmux || tmuxPane) {
    return {
      type: "tmux",
      supportedFeatures: {
        notifications: false, // tmux doesn't directly support notifications
        bell: true,
        visualBell: true,
        desktopIntegration: false,
      },
    };
  }

  // Check for screen
  if (term === "screen" || process.env.STY) {
    return {
      type: "screen",
      supportedFeatures: {
        notifications: false,
        bell: true,
        visualBell: false,
        desktopIntegration: false,
      },
    };
  }

  // Generic terminal
  return {
    type: "generic",
    supportedFeatures: {
      notifications: false,
      bell: true,
      visualBell: true,
      desktopIntegration: false,
    },
  };
}

// ===== ESCAPE SEQUENCES =====

const ESC = "\x1B";
const BEL = "\x07";
const OSC = `${ESC}]`;
const ST = `${ESC}\\`;

/**
 * iTerm2 escape sequences
 * See: https://iterm2.com/documentation-escape-codes.html
 */
export const iTerm2 = {
  /**
   * Show desktop notification
   */
  notification(title: string, message: string): string {
    return `${OSC}9;${title}\n${message}${ST}`;
  },

  /**
   * Set badge text (dock icon badge on macOS)
   */
  setBadge(text: string): string {
    return `${OSC}1337;SetBadgeFormat=${Buffer.from(text).toString("base64")}${ST}`;
  },

  /**
   * Clear badge
   */
  clearBadge(): string {
    return `${OSC}1337;SetBadgeFormat=${Buffer.from("").toString("base64")}${ST}`;
  },

  /**
   * Flash screen (visual bell)
   */
  flash(): string {
    return `${OSC}1337;Flash${ST}`;
  },

  /**
   * Request attention (bounce dock icon)
   */
  requestAttention(urgent = false): string {
    return `${OSC}1337;RequestAttention=${urgent ? "fire" : "yes"}${ST}`;
  },

  /**
   * Play sound
   */
  playSound(name?: string): string {
    if (name) {
      return `${OSC}1337;PlaySound=name=${name}${ST}`;
    }
    return BEL;
  },

  /**
   * Current directory (helps with new tabs)
   */
  currentDir(dir: string): string {
    return `${OSC}9;9;"${dir}"${ST}`;
  },
};

/**
 * Kitty escape sequences
 * See: https://sw.kovidgoyal.net/kitty/desktop-notifications/
 */
export const kitty = {
  /**
   * Show desktop notification
   */
  notification(title: string, message: string, options?: { urgency?: "low" | "normal" | "critical" }): string {
    const urgency = options?.urgency || "normal";
    return `${OSC}99;i=1:d=1:u=${urgency}:${title}\n${message}${ST}`;
  },

  /**
   * Close notification
   */
  closeNotification(id: string): string {
    return `${OSC}99;i=${id}:c=1${ST}`;
  },

  /**
   * Focus window
   */
  focusWindow(): string {
    return `${OSC}99;i=1:f=1${ST}`;
  },

  /**
   * Set urgent hint
   */
  setUrgent(): string {
    return `${OSC}99;i=1:a=1${ST}`;
  },
};

/**
 * Ghostty escape sequences
 * Ghostty supports some iTerm2 and kitty sequences
 */
export const ghostty = {
  /**
   * Show desktop notification
   * Uses iTerm2-compatible sequence
   */
  notification(title: string, message: string): string {
    return iTerm2.notification(title, message);
  },

  /**
   * Visual bell
   */
  flash(): string {
    return `${ESC}[?5h${ESC}[?5l`; // Reverse video flash
  },

  /**
   * Window title change (can trigger some notification behaviors)
   */
  setWindowTitle(title: string): string {
    return `${OSC}2;${title}${ST}`;
  },

  /**
   * Set urgent hint
   */
  setUrgent(): string {
    return `${ESC}[5t`; // Window urgent hint
  },
};

/**
 * Generic terminal escape sequences
 */
export const generic = {
  /**
   * Standard bell character
   */
  bell(): string {
    return BEL;
  },

  /**
   * Visual bell - flash screen
   */
  visualBell(): string {
    return `${ESC}[?5h${ESC}[?5l`;
  },

  /**
   * Set window title
   */
  setTitle(title: string): string {
    return `${OSC}2;${title}${ST}`;
  },

  /**
   * Set icon title
   */
  setIconTitle(title: string): string {
    return `${OSC}1;${title}${ST}`;
  },
};

// ===== NOTIFICATION FUNCTIONS =====

/**
 * Send notification to terminal
 */
export function sendTerminalNotification(options: TerminalNotificationOptions): boolean {
  const terminal = options.terminal || detectTerminal().type;
  const { stdout, stderr } = process;

  if (!stdout.isTTY) {
    return false;
  }

  try {
    switch (terminal) {
      case "iterm2": {
        const itermNotif = iTerm2.notification(options.title, options.message);
        stdout.write(itermNotif);

        if (options.priority === "high" || options.priority === "urgent") {
          stdout.write(iTerm2.requestAttention(true));
          stdout.write(iTerm2.flash());
        }
        break;
      }

      case "kitty": {
        const urgency = options.priority === "urgent" ? "critical" : options.priority === "high" ? "normal" : "low";
        const kittyNotif = kitty.notification(options.title, options.message, { urgency });
        stdout.write(kittyNotif);

        if (options.priority === "urgent") {
          stdout.write(kitty.setUrgent());
        }
        break;
      }

      case "ghostty": {
        const ghosttyNotif = ghostty.notification(options.title, options.message);
        stdout.write(ghosttyNotif);

        if (options.priority === "high" || options.priority === "urgent") {
          stdout.write(ghostty.setUrgent());
          stdout.write(ghostty.flash());
        }
        break;
      }

      case "tmux":
      case "screen":
      case "generic":
      default: {
        // Fall back to generic methods
        if (options.priority === "high" || options.priority === "urgent") {
          stdout.write(generic.bell());
          stdout.write(generic.visualBell());
        }
        break;
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Send desktop notification using system tools
 * Falls back to terminal notification if no system notifier available
 */
export async function sendDesktopNotification(options: DesktopNotificationOptions): Promise<boolean> {
  const platform = process.platform;

  try {
    switch (platform) {
      case "darwin": {
        // macOS - use osascript
        const script = `
          display notification "${options.body.replace(/"/g, '\\"')}" \
            with title "${options.title.replace(/"/g, '\\"')}" \
            sound name "default"
        `;

        return await runCommand("osascript", ["-e", script]);
      }

      case "linux": {
        // Linux - try notify-send first, then fallback to terminal
        const urgency = options.urgency || "normal";
        const success = await runCommand("notify-send", [
          "-u", urgency,
          "-a", "mRoute",
          options.title,
          options.body,
        ]);

        if (!success) {
          // Fallback to terminal notification
          const terminal = detectTerminal();
          if (terminal.supportedFeatures.notifications) {
            return sendTerminalNotification({
              title: options.title,
              message: options.body,
              terminal: terminal.type,
              priority: options.urgency === "critical" ? "urgent" : options.urgency === "low" ? "low" : "normal",
            });
          }
        }

        return success;
      }

      case "win32": {
        // Windows - use PowerShell
        const psScript = `
          [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType=WindowsRuntime] | Out-Null
          $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
          $template.SelectSingleNode("//text[@id='1']").AppendChild($template.CreateTextNode("${options.title.replace(/"/g, '`"')}")) | Out-Null
          $template.SelectSingleNode("//text[@id='2']").AppendChild($template.CreateTextNode("${options.body.replace(/"/g, '`"')}")) | Out-Null
          $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
          [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("mRoute").Show($toast)
        `;

        return await runCommand("powershell.exe", ["-Command", psScript]);
      }

      default: {
        // Unknown platform - try terminal notification
        const terminal = detectTerminal();
        if (terminal.supportedFeatures.notifications) {
          return sendTerminalNotification({
            title: options.title,
            message: options.body,
            terminal: terminal.type,
          });
        }
        return false;
      }
    }
  } catch {
    // Fallback to terminal notification
    const terminal = detectTerminal();
    return sendTerminalNotification({
      title: options.title,
      message: options.body,
      terminal: terminal.type,
    });
  }
}

/**
 * Send bell/alert
 */
export function sendBell(visual = true): void {
  const { stdout } = process;

  if (stdout.isTTY) {
    stdout.write(generic.bell());
    if (visual) {
      stdout.write(generic.visualBell());
    }
  }
}

/**
 * Set terminal window title
 */
export function setTerminalTitle(title: string): boolean {
  const { stdout } = process;

  if (!stdout.isTTY) {
    return false;
  }

  try {
    stdout.write(generic.setTitle(title));
    return true;
  } catch {
    return false;
  }
}

/**
 * Set urgent hint on terminal window
 */
export function setUrgentHint(): boolean {
  const { stdout } = process;
  const terminal = detectTerminal();

  if (!stdout.isTTY) {
    return false;
  }

  try {
    switch (terminal.type) {
      case "iterm2":
        stdout.write(iTerm2.requestAttention(true));
        break;
      case "kitty":
        stdout.write(kitty.setUrgent());
        break;
      case "ghostty":
        stdout.write(ghostty.setUrgent());
        break;
      default:
        // For generic terminals, try the escape sequence
        stdout.write(`${ESC}[5t`);
        break;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Flash the terminal screen
 */
export function flashTerminal(): boolean {
  const { stdout } = process;

  if (!stdout.isTTY) {
    return false;
  }

  try {
    const terminal = detectTerminal();

    switch (terminal.type) {
      case "iterm2":
        stdout.write(iTerm2.flash());
        break;
      case "ghostty":
        stdout.write(ghostty.flash());
        break;
      default:
        stdout.write(generic.visualBell());
        break;
    }

    return true;
  } catch {
    return false;
  }
}

// ===== UTILITY FUNCTIONS =====

function runCommand(command: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: "ignore",
      detached: true,
    });

    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));

    // Timeout after 5 seconds
    setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Ignore
      }
      resolve(false);
    }, 5000);
  });
}

/**
 * Check if terminal notifications are supported
 */
export function isTerminalNotificationSupported(): boolean {
  const terminal = detectTerminal();
  const { stdout } = process;

  return stdout.isTTY && terminal.supportedFeatures.notifications;
}

/**
 * Check if desktop notifications are supported
 */
export async function isDesktopNotificationSupported(): Promise<boolean> {
  const platform = process.platform;

  if (platform === "darwin") {
    // macOS always supports osascript
    return true;
  }

  if (platform === "linux") {
    // Check for notify-send
    return await runCommand("which", ["notify-send"]);
  }

  if (platform === "win32") {
    // Windows 10+ supports toast notifications
    return true;
  }

  return false;
}

// ===== COMPOSITE NOTIFICATION =====

/**
 * Send notification through all available channels
 */
export async function notify(options: CompositeNotificationOptions): Promise<{
  terminal: boolean;
  desktop: boolean;
  bell: boolean;
  flash: boolean;
}> {
  const results = {
    terminal: false,
    desktop: false,
    bell: false,
    flash: false,
  };

  // Terminal notification
  if (options.terminal !== false) {
    results.terminal = sendTerminalNotification({
      title: options.title,
      message: options.message,
      priority: options.priority,
    });
  }

  // Desktop notification
  if (options.desktop !== false) {
    const urgency = options.priority === "urgent" ? "critical" : options.priority === "high" ? "normal" : "low";
    results.desktop = await sendDesktopNotification({
      title: options.title,
      body: options.message,
      urgency,
    });
  }

  // Bell
  if (options.bell || options.priority === "high" || options.priority === "urgent") {
    sendBell(true);
    results.bell = true;
  }

  // Flash
  if (options.flash || options.priority === "urgent") {
    results.flash = flashTerminal();
  }

  return results;
}
