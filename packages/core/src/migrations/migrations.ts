/**
 * Migration Definitions
 * All migrations for settings, model preferences, and config evolution
 */

import type { Migration, MigrationContext, MigrationResult } from './migration-manager.js';

// Helper function to safely set nested values
function setNested(obj: Record<string, unknown>, path: string[], value: unknown): void {
  let current = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (!key) continue;
    if (!current[key] || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key] as Record<string, unknown>;
  }
  const lastKey = path[path.length - 1];
  if (lastKey) {
    current[lastKey] = value;
  }
}

// Helper function to safely get nested values
function getNested(obj: Record<string, unknown>, path: string[]): unknown {
  let current: unknown = obj;
  for (const key of path) {
    if (!key) return undefined;
    if (current && typeof current === 'object') {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return current;
}

// 1. Migrate autoUpdates to settings
export const migrateAutoUpdatesToSettings: Migration = {
  id: 'migrate-auto-updates-to-settings',
  name: 'Migrate Auto Updates to Settings',
  description: 'Moves autoUpdates configuration to the new settings structure',
  type: 'settings',
  version: '1.0.0',
  timestamp: '2024-01-15T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const autoUpdates = getNested(settings, ['autoUpdates']);

    if (autoUpdates !== undefined) {
      // Move to new location
      setNested(settings, ['updates', 'auto'], autoUpdates);
      delete (settings as Record<string, unknown>).autoUpdates;

      // Add new fields if missing
      if (!getNested(settings, ['updates', 'channel'])) {
        setNested(settings, ['updates', 'channel'], 'stable');
      }
      if (!getNested(settings, ['updates', 'checkInterval'])) {
        setNested(settings, ['updates', 'checkInterval'], 24);
      }

      await context.writeSettings(settings);
    }

    return { success: true, message: 'Auto updates migrated to settings.updates' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const autoUpdates = getNested(settings, ['updates', 'auto']);

    if (autoUpdates !== undefined) {
      setNested(settings, ['autoUpdates'], autoUpdates);
      delete (settings as Record<string, unknown>).updates;
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back auto updates migration' };
  },
};

// 2. Migrate bypassPermissionsAccepted to settings
export const migrateBypassPermissionsAcceptedToSettings: Migration = {
  id: 'migrate-bypass-permissions-accepted',
  name: 'Migrate Bypass Permissions Accepted',
  description: 'Moves bypassPermissionsAccepted to settings.permissions.bypassAccepted',
  type: 'settings',
  version: '1.0.1',
  timestamp: '2024-01-16T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const accepted = getNested(settings, ['bypassPermissionsAccepted']);

    if (accepted !== undefined) {
      setNested(settings, ['permissions', 'bypassAccepted'], accepted);
      delete (settings as Record<string, unknown>).bypassPermissionsAccepted;

      // Initialize permissions structure if missing
      if (!getNested(settings, ['permissions', 'mode'])) {
        setNested(settings, ['permissions', 'mode'], 'default');
      }

      await context.writeSettings(settings);
    }

    return { success: true, message: 'Bypass permissions accepted migrated' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const accepted = getNested(settings, ['permissions', 'bypassAccepted']);

    if (accepted !== undefined) {
      setNested(settings, ['bypassPermissionsAccepted'], accepted);
      const permissions = getNested(settings, ['permissions']) as Record<string, unknown> | undefined;
      if (permissions) {
        delete permissions.bypassAccepted;
      }
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back bypass permissions migration' };
  },
};

// 3. Migrate enableAllProjectMcpServers to settings
export const migrateEnableAllProjectMcpServersToSettings: Migration = {
  id: 'migrate-enable-all-project-mcp-servers',
  name: 'Migrate Enable All Project MCP Servers',
  description: 'Moves enableAllProjectMcpServers to settings.mcp.autoEnableProjectServers',
  type: 'settings',
  version: '1.0.2',
  timestamp: '2024-01-17T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const enabled = getNested(settings, ['enableAllProjectMcpServers']);

    if (enabled !== undefined) {
      setNested(settings, ['mcp', 'autoEnableProjectServers'], enabled);
      delete (settings as Record<string, unknown>).enableAllProjectMcpServers;

      // Initialize MCP structure
      if (!getNested(settings, ['mcp', 'enabled'])) {
        setNested(settings, ['mcp', 'enabled'], true);
      }

      await context.writeSettings(settings);
    }

    return { success: true, message: 'Project MCP servers setting migrated' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const enabled = getNested(settings, ['mcp', 'autoEnableProjectServers']);

    if (enabled !== undefined) {
      setNested(settings, ['enableAllProjectMcpServers'], enabled);
      const mcp = getNested(settings, ['mcp']) as Record<string, unknown> | undefined;
      if (mcp) {
        delete mcp.autoEnableProjectServers;
      }
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back MCP servers migration' };
  },
};

// 4. Migrate Fennec to Opus (model preference migration)
export const migrateFennecToOpus: Migration = {
  id: 'migrate-fennec-to-opus',
  name: 'Migrate Fennec to Opus',
  description: 'Updates model preference from fennec to opus for better capabilities',
  type: 'model',
  version: '1.1.0',
  timestamp: '2024-02-01T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;

    if (models) {
      let migrated = false;
      for (const [key, value] of Object.entries(models)) {
        if (value === 'fennec' || (typeof value === 'string' && value.includes('fennec'))) {
          (models as Record<string, unknown>)[key] = typeof value === 'string' ? value.replace('fennec', 'opus') : 'opus';
          migrated = true;
        }
      }

      if (migrated) {
        await context.writeSettings(settings);
      }
    }

    return { success: true, message: 'Fennec model references migrated to Opus' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;

    if (models) {
      let rolledBack = false;
      for (const [key, value] of Object.entries(models)) {
        if (value === 'opus' || (typeof value === 'string' && value.includes('opus'))) {
          (models as Record<string, unknown>)[key] = typeof value === 'string' ? value.replace('opus', 'fennec') : 'fennec';
          rolledBack = true;
        }
      }

      if (rolledBack) {
        await context.writeSettings(settings);
      }
    }

    return { success: true, message: 'Rolled back Fennec migration' };
  },
};

// 5. Migrate Legacy Opus to Current
export const migrateLegacyOpusToCurrent: Migration = {
  id: 'migrate-legacy-opus-to-current',
  name: 'Migrate Legacy Opus to Current',
  description: 'Updates legacy opus model IDs to current versions',
  type: 'model',
  version: '1.2.0',
  timestamp: '2024-02-15T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const modelMapping: Record<string, string> = {
      'claude-3-opus-20240229': 'claude-3-opus-20240229-v1',
      'anthropic/opus-legacy': 'anthropic/claude-3-opus-20240229',
      'opus-legacy': 'claude-3-opus-20240229',
    };

    let migrated = false;
    const migrateValue = (value: unknown): unknown => {
      if (typeof value === 'string' && modelMapping[value]) {
        migrated = true;
        return modelMapping[value];
      }
      return value;
    };

    // Check all model-related fields
    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        const newValue = migrateValue(value);
        if (newValue !== value) {
          (models as Record<string, unknown>)[key] = newValue;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && modelMapping[defaultModel]) {
      settings.defaultModel = modelMapping[defaultModel];
      migrated = true;
    }

    if (migrated) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Legacy Opus models migrated to current versions' };
  },

  async rollback(): Promise<MigrationResult> {
    // Rollback not supported for this migration due to one-way version mapping
    return { success: false, message: 'Rollback not supported for legacy Opus migration' };
  },
};

// 6. Migrate Opus to Opus 1M (1M token context)
export const migrateOpusToOpus1m: Migration = {
  id: 'migrate-opus-to-opus-1m',
  name: 'Migrate Opus to Opus 1M',
  description: 'Updates Opus model references to use 1M token context window variant',
  type: 'model',
  version: '1.3.0',
  timestamp: '2024-03-01T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const modelMapping: Record<string, string> = {
      'claude-3-opus-20240229': 'claude-3-opus-1m-20250201',
      'anthropic/claude-3-opus-20240229': 'anthropic/claude-3-opus-1m-20250201',
    };

    let migrated = false;

    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        if (typeof value === 'string' && modelMapping[value]) {
          (models as Record<string, unknown>)[key] = modelMapping[value];
          migrated = true;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && modelMapping[defaultModel]) {
      settings.defaultModel = modelMapping[defaultModel];
      migrated = true;
    }

    if (migrated) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Opus models migrated to 1M token context variants' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const reverseMapping: Record<string, string> = {
      'claude-3-opus-1m-20250201': 'claude-3-opus-20240229',
      'anthropic/claude-3-opus-1m-20250201': 'anthropic/claude-3-opus-20240229',
    };

    let rolledBack = false;

    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        if (typeof value === 'string' && reverseMapping[value]) {
          (models as Record<string, unknown>)[key] = reverseMapping[value];
          rolledBack = true;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && reverseMapping[defaultModel]) {
      settings.defaultModel = reverseMapping[defaultModel];
      rolledBack = true;
    }

    if (rolledBack) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back Opus 1M migration' };
  },
};

// 7. Migrate replBridgeEnabled to remoteControlAtStartup
export const migrateReplBridgeEnabledToRemoteControlAtStartup: Migration = {
  id: 'migrate-repl-bridge-to-remote-control',
  name: 'Migrate REPL Bridge to Remote Control',
  description: 'Renames replBridgeEnabled to remoteControlAtStartup for clarity',
  type: 'settings',
  version: '1.4.0',
  timestamp: '2024-03-15T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const replBridgeEnabled = getNested(settings, ['replBridgeEnabled']);

    if (replBridgeEnabled !== undefined) {
      setNested(settings, ['remoteControl', 'enabledAtStartup'], replBridgeEnabled);
      delete (settings as Record<string, unknown>).replBridgeEnabled;

      // Initialize remote control structure
      if (!getNested(settings, ['remoteControl', 'port'])) {
        setNested(settings, ['remoteControl', 'port'], 3456);
      }

      await context.writeSettings(settings);
    }

    return { success: true, message: 'REPL bridge setting migrated to remote control' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const enabled = getNested(settings, ['remoteControl', 'enabledAtStartup']);

    if (enabled !== undefined) {
      setNested(settings, ['replBridgeEnabled'], enabled);
      const remoteControl = getNested(settings, ['remoteControl']) as Record<string, unknown> | undefined;
      if (remoteControl) {
        delete remoteControl.enabledAtStartup;
      }
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back REPL bridge migration' };
  },
};

// 8. Migrate Sonnet 1M to Sonnet 4.5
export const migrateSonnet1mToSonnet45: Migration = {
  id: 'migrate-sonnet-1m-to-sonnet-45',
  name: 'Migrate Sonnet 1M to Sonnet 4.5',
  description: 'Updates Sonnet 1M token model references to Sonnet 4.5',
  type: 'model',
  version: '1.5.0',
  timestamp: '2024-04-01T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const modelMapping: Record<string, string> = {
      'claude-3-sonnet-1m-20250201': 'claude-3-5-sonnet-20241022',
      'anthropic/claude-3-sonnet-1m-20250201': 'anthropic/claude-3-5-sonnet-20241022',
      'sonnet-1m': 'claude-3-5-sonnet-20241022',
    };

    let migrated = false;

    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        if (typeof value === 'string' && modelMapping[value]) {
          (models as Record<string, unknown>)[key] = modelMapping[value];
          migrated = true;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && modelMapping[defaultModel]) {
      settings.defaultModel = modelMapping[defaultModel];
      migrated = true;
    }

    if (migrated) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Sonnet 1M models migrated to Sonnet 4.5' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const reverseMapping: Record<string, string> = {
      'claude-3-5-sonnet-20241022': 'claude-3-sonnet-1m-20250201',
      'anthropic/claude-3-5-sonnet-20241022': 'anthropic/claude-3-sonnet-1m-20250201',
    };

    let rolledBack = false;

    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        if (typeof value === 'string' && reverseMapping[value]) {
          (models as Record<string, unknown>)[key] = reverseMapping[value];
          rolledBack = true;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && reverseMapping[defaultModel]) {
      settings.defaultModel = reverseMapping[defaultModel];
      rolledBack = true;
    }

    if (rolledBack) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back Sonnet 4.5 migration' };
  },
};

// 9. Migrate Sonnet 4.5 to Sonnet 4.6
export const migrateSonnet45ToSonnet46: Migration = {
  id: 'migrate-sonnet-45-to-sonnet-46',
  name: 'Migrate Sonnet 4.5 to Sonnet 4.6',
  description: 'Updates Sonnet 4.5 model references to Sonnet 4.6',
  type: 'model',
  version: '1.6.0',
  timestamp: '2024-04-15T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const modelMapping: Record<string, string> = {
      'claude-3-5-sonnet-20241022': 'claude-3-5-sonnet-20250201',
      'anthropic/claude-3-5-sonnet-20241022': 'anthropic/claude-3-5-sonnet-20250201',
    };

    let migrated = false;

    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        if (typeof value === 'string' && modelMapping[value]) {
          (models as Record<string, unknown>)[key] = modelMapping[value];
          migrated = true;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && modelMapping[defaultModel]) {
      settings.defaultModel = modelMapping[defaultModel];
      migrated = true;
    }

    if (migrated) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Sonnet 4.5 models migrated to Sonnet 4.6' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const reverseMapping: Record<string, string> = {
      'claude-3-5-sonnet-20250201': 'claude-3-5-sonnet-20241022',
      'anthropic/claude-3-5-sonnet-20250201': 'anthropic/claude-3-5-sonnet-20241022',
    };

    let rolledBack = false;

    const models = getNested(settings, ['models']) as Record<string, unknown> | undefined;
    if (models) {
      for (const [key, value] of Object.entries(models)) {
        if (typeof value === 'string' && reverseMapping[value]) {
          (models as Record<string, unknown>)[key] = reverseMapping[value];
          rolledBack = true;
        }
      }
    }

    const defaultModel = getNested(settings, ['defaultModel']);
    if (defaultModel && typeof defaultModel === 'string' && reverseMapping[defaultModel]) {
      settings.defaultModel = reverseMapping[defaultModel];
      rolledBack = true;
    }

    if (rolledBack) {
      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back Sonnet 4.6 migration' };
  },
};

// 10. Reset Auto Mode Opt-in for Default Offer
export const resetAutoModeOptInForDefaultOffer: Migration = {
  id: 'reset-auto-mode-opt-in',
  name: 'Reset Auto Mode Opt-in for Default Offer',
  description: 'Resets auto mode opt-in status when default offer is made',
  type: 'config',
  version: '1.7.0',
  timestamp: '2024-05-01T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const autoMode = getNested(settings, ['autoMode']);

    if (autoMode && typeof autoMode === 'object') {
      // Store previous opt-in status for potential rollback
      const previousOptIn = (autoMode as Record<string, unknown>).optedIn;

      (autoMode as Record<string, unknown>).optedIn = false;
      (autoMode as Record<string, unknown>).resetAt = new Date().toISOString();
      (autoMode as Record<string, unknown>).resetReason = 'default_offer_update';

      // Store previous value for rollback
      (autoMode as Record<string, unknown>).previousOptIn = previousOptIn;

      await context.writeSettings(settings);
    }

    return { success: true, message: 'Auto mode opt-in reset for default offer' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const autoMode = getNested(settings, ['autoMode']);

    if (autoMode && typeof autoMode === 'object') {
      const previousOptIn = (autoMode as Record<string, unknown>).previousOptIn;

      if (previousOptIn !== undefined) {
        (autoMode as Record<string, unknown>).optedIn = previousOptIn;
      }

      delete (autoMode as Record<string, unknown>).resetAt;
      delete (autoMode as Record<string, unknown>).resetReason;
      delete (autoMode as Record<string, unknown>).previousOptIn;

      await context.writeSettings(settings);
    }

    return { success: true, message: 'Rolled back auto mode opt-in reset' };
  },
};

// 11. Reset Pro to Opus Default
export const resetProToOpusDefault: Migration = {
  id: 'reset-pro-to-opus-default',
  name: 'Reset Pro to Opus Default',
  description: 'Resets Pro tier default model to Opus',
  type: 'config',
  version: '1.8.0',
  timestamp: '2024-05-15T00:00:00Z',

  async run(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const subscription = getNested(settings, ['subscription']);

    if (subscription && typeof subscription === 'object') {
      const sub = subscription as Record<string, unknown>;
      const previousTier = sub.tier;
      const previousDefaultModel = sub.defaultModel;

      if (sub.tier === 'pro' && sub.defaultModel !== 'opus') {
        sub.previousDefaultModel = previousDefaultModel;
        sub.defaultModel = 'opus';
        sub.resetAt = new Date().toISOString();
        sub.resetReason = 'pro_opus_default';

        await context.writeSettings(settings);
      }
    }

    return { success: true, message: 'Pro tier default model reset to Opus' };
  },

  async rollback(context: MigrationContext): Promise<MigrationResult> {
    const settings = await context.readSettings();
    const subscription = getNested(settings, ['subscription']);

    if (subscription && typeof subscription === 'object') {
      const sub = subscription as Record<string, unknown>;
      const previousDefaultModel = sub.previousDefaultModel;

      if (previousDefaultModel !== undefined && sub.tier === 'pro') {
        sub.defaultModel = previousDefaultModel;
        delete sub.previousDefaultModel;
        delete sub.resetAt;
        delete sub.resetReason;

        await context.writeSettings(settings);
      }
    }

    return { success: true, message: 'Rolled back Pro to Opus default' };
  },
};

// Export all migrations
export const allMigrations: Migration[] = [
  migrateAutoUpdatesToSettings,
  migrateBypassPermissionsAcceptedToSettings,
  migrateEnableAllProjectMcpServersToSettings,
  migrateFennecToOpus,
  migrateLegacyOpusToCurrent,
  migrateOpusToOpus1m,
  migrateReplBridgeEnabledToRemoteControlAtStartup,
  migrateSonnet1mToSonnet45,
  migrateSonnet45ToSonnet46,
  resetAutoModeOptInForDefaultOffer,
  resetProToOpusDefault,
];
