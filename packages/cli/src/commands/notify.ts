/**
 * Notification command for mRoute CLI
 * Terminal notifications with support for iTerm2, Kitty, Ghostty
 */

import type { Command, CommandContext, CommandResult } from "../types.js";
import { output } from "../output.js";
import {
  notify,
  detectTerminal,
  sendBell,
  flashTerminal,
  setTerminalTitle,
  sendDesktopNotification,
  isDesktopNotificationSupported,
  NotificationFactories,
  getGlobalNotificationManager,
} from "@mroute/core";

const notificationCommand: Command = {
  name: "notify",
  description: "Send notifications to terminal and desktop",
  category: "utility",

  options: [
    {
      name: "type",
      short: "t",
      description: "Notification type (success, error, warning, info)",
      type: "string",
      default: "info",
    },
    {
      name: "priority",
      short: "p",
      description: "Priority level (low, normal, high, urgent)",
      type: "string",
      default: "normal",
    },
    {
      name: "desktop",
      short: "d",
      description: "Send desktop notification",
      type: "boolean",
      default: false,
    },
    {
      name: "bell",
      short: "b",
      description: "Play terminal bell",
      type: "boolean",
      default: false,
    },
    {
      name: "flash",
      short: "f",
      description: "Flash terminal screen",
      type: "boolean",
      default: false,
    },
    {
      name: "title",
      short: "T",
      description: "Set terminal window title",
      type: "string",
    },
    {
      name: "test",
      description: "Test predefined notification type",
      type: "string",
    },
  ],

  examples: [
    {
      command: "mroute notify \"Build completed successfully\"",
      description: "Send a simple notification",
    },
    {
      command: "mroute notify -t error -p urgent \"Deployment failed\"",
      description: "Send urgent error notification with all alerts",
    },
    {
      command: "mroute notify -d \"Task finished\"",
      description: "Send desktop notification",
    },
    {
      command: "mroute notify --test rate_limit",
      description: "Test rate limit notification",
    },
  ],

  async action(ctx: CommandContext): Promise<CommandResult> {
    const { args, flags } = ctx;

    // Detect terminal info
    const terminal = detectTerminal();

    // Show terminal info if no arguments
    if (args.length === 0 && !flags.test) {
      output.writeln();
      output.writeln(output.bold("Terminal Detection:"));
      output.writeln(`  Type: ${output.highlight(terminal.type)}`);
      output.writeln(`  Notifications: ${terminal.supportedFeatures.notifications ? output.success("supported") : output.error("not supported")}`);
      output.writeln(`  Bell: ${terminal.supportedFeatures.bell ? output.success("supported") : output.error("not supported")}`);
      output.writeln(`  Visual bell: ${terminal.supportedFeatures.visualBell ? output.success("supported") : output.error("not supported")}`);
      output.writeln(`  Desktop integration: ${terminal.supportedFeatures.desktopIntegration ? output.success("supported") : output.error("not supported")}`);

      // Check desktop notifications
      const desktopSupported = await isDesktopNotificationSupported();
      output.writeln(`  Desktop notifications: ${desktopSupported ? output.success("available") : output.error("not available")}`);

      output.writeln();
      output.writeln(output.dim("Run with --help for usage information"));
      return { success: true };
    }

    // Handle test notifications
    if (flags.test) {
      const manager = getGlobalNotificationManager();
      await manager.initialize();

      const testType = flags.test as string;
      let notification;

      switch (testType) {
        case "startup":
          notification = NotificationFactories.startup("mRoute CLI initialized successfully");
          break;
        case "mcp_status":
          notification = NotificationFactories.mcpStatus(true, "filesystem-server");
          break;
        case "fast_mode":
          notification = NotificationFactories.fastMode(true);
          break;
        case "rate_limit":
          notification = NotificationFactories.rateLimit("anthropic", new Date(Date.now() + 3600000), 10);
          break;
        case "auto_mode":
          notification = NotificationFactories.autoMode(true);
          break;
        case "teammate_shutdown":
          notification = NotificationFactories.teammateShutdown("agent-123", "Research Agent");
          break;
        case "deprecation":
          notification = NotificationFactories.deprecation("oldCommand", "newCommand", "2.0.0");
          break;
        default:
          output.printError(`Unknown test type: ${testType}`);
          output.writeln(output.dim("Available types: startup, mcp_status, fast_mode, rate_limit, auto_mode, teammate_shutdown, deprecation"));
          return { success: false, exitCode: 1 };
      }

      // Add to manager
      await manager.add(notification);

      // Display notification
      await notify({
        title: notification.title,
        message: notification.message,
        priority: notification.priority,
        terminal: true,
        desktop: true,
        bell: notification.priority === "high" || notification.priority === "urgent",
        flash: notification.priority === "urgent",
      });

      output.writeln(output.success(`Sent test notification: ${testType}`));
      return { success: true };
    }

    // Get message from args
    const message = args.join(" ");
    if (!message) {
      output.printError("Message is required");
      return { success: false, exitCode: 1 };
    }

    // Build title based on type
    const type = (flags.type as string) || "info";
    const titles: Record<string, string> = {
      success: "Success",
      error: "Error",
      warning: "Warning",
      info: "Information",
    };
    const title = titles[type] || "Notification";

    // Set terminal title if requested
    if (flags.title) {
      setTerminalTitle(flags.title as string);
    }

    // Send notification
    const results = await notify({
      title,
      message,
      priority: (flags.priority as "low" | "normal" | "high" | "urgent") || "normal",
      terminal: true,
      desktop: flags.desktop === true,
      bell: flags.bell === true || flags.priority === "urgent",
      flash: flags.flash === true || flags.priority === "urgent",
    });

    // Store in notification manager
    const manager = getGlobalNotificationManager();
    await manager.initialize();

    const notification = {
      id: `notif_${Date.now()}`,
      type: type as any,
      title,
      message,
      priority: (flags.priority as any) || "normal",
      status: "unread" as const,
      timestamp: new Date(),
    };
    await manager.add(notification);

    // Output results
    if (output.isDebug()) {
      output.writeln();
      output.writeln(output.bold("Notification Results:"));
      output.writeln(`  Terminal: ${results.terminal ? output.success("sent") : output.error("failed")}`);
      output.writeln(`  Desktop: ${results.desktop ? output.success("sent") : output.error("failed")}`);
      output.writeln(`  Bell: ${results.bell ? output.success("rung") : output.dim("skipped")}`);
      output.writeln(`  Flash: ${results.flash ? output.success("flashed") : output.dim("skipped")}`);
    }

    return { success: true };
  },
};

export default notificationCommand;
