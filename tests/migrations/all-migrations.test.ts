/**
 * All Migrations Test Suite
 *
 * Tests all 11 migrations:
 * 1. migrateAutoUpdatesToSettings
 * 2. migrateBypassPermissionsAcceptedToSettings
 * 3. migrateEnableAllProjectMcpServersToSettings
 * 4. migrateFennecToOpus
 * 5. migrateLegacyOpusToCurrent
 * 6. migrateOpusToOpus1m
 * 7. migrateReplBridgeEnabledToRemoteControlAtStartup
 * 8. migrateSonnet1mToSonnet45
 * 9. migrateSonnet45ToSonnet46
 * 10. resetAutoModeOptInForDefaultOffer
 * 11. resetProToOpusDefault
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  MigrationManager,
  allMigrations,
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
} from '@mroute/core';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function createTempConfigDir(): Promise<string> {
  return await mkdtemp(join(tmpdir(), 'mroute-migrations-'));
}

async function setupSettings(configDir: string, settings: Record<string, unknown>): Promise<void> {
  const settingsPath = join(configDir, 'settings.json');
  await writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
}

async function readSettings(configDir: string): Promise<Record<string, unknown>> {
  const settingsPath = join(configDir, 'settings.json');
  try {
    const content = await readFile(settingsPath, 'utf8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

describe('All Migrations', () => {
  let configDir: string;

  beforeEach(async () => {
    configDir = await createTempConfigDir();
  });

  afterEach(async () => {
    await rm(configDir, { recursive: true, force: true });
  });

  // ============================================================================
  // Test 1: migrateAutoUpdatesToSettings
  // ============================================================================

  describe('Migration 1: migrateAutoUpdatesToSettings', () => {
    it('should migrate autoUpdates to settings.updates', async () => {
      await setupSettings(configDir, {
        autoUpdates: true,
        otherSetting: 'value',
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateAutoUpdatesToSettings);

      const result = await manager.runMigration(migrateAutoUpdatesToSettings.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.updates).toEqual({
        auto: true,
        channel: 'stable',
        checkInterval: 24,
      });
      expect(settings.autoUpdates).toBeUndefined();
      expect(settings.otherSetting).toBe('value');
    });

    it('should handle missing autoUpdates', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateAutoUpdatesToSettings);

      const result = await manager.runMigration(migrateAutoUpdatesToSettings.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.updates).toBeUndefined();
    });

    it('should preserve existing updates settings', async () => {
      await setupSettings(configDir, {
        autoUpdates: false,
        updates: { channel: 'beta' },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateAutoUpdatesToSettings);

      await manager.runMigration(migrateAutoUpdatesToSettings.id);

      const settings = await readSettings(configDir);
      expect(settings.updates).toEqual({
        auto: false,
        channel: 'beta',
        checkInterval: 24,
      });
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, { autoUpdates: true });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateAutoUpdatesToSettings);

      await manager.runMigration(migrateAutoUpdatesToSettings.id);
      const rollbackResult = await manager.rollback(migrateAutoUpdatesToSettings.id);

      expect(rollbackResult.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.autoUpdates).toBe(true);
      expect(settings.updates).toBeUndefined();
    });
  });

  // ============================================================================
  // Test 2: migrateBypassPermissionsAcceptedToSettings
  // ============================================================================

  describe('Migration 2: migrateBypassPermissionsAcceptedToSettings', () => {
    it('should migrate bypassPermissionsAccepted to settings.permissions', async () => {
      await setupSettings(configDir, {
        bypassPermissionsAccepted: true,
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateBypassPermissionsAcceptedToSettings);

      const result = await manager.runMigration(migrateBypassPermissionsAcceptedToSettings.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.permissions).toEqual({
        bypassAccepted: true,
        mode: 'default',
      });
      expect(settings.bypassPermissionsAccepted).toBeUndefined();
    });

    it('should handle missing bypassPermissionsAccepted', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateBypassPermissionsAcceptedToSettings);

      const result = await manager.runMigration(migrateBypassPermissionsAcceptedToSettings.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, { bypassPermissionsAccepted: false });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateBypassPermissionsAcceptedToSettings);

      await manager.runMigration(migrateBypassPermissionsAcceptedToSettings.id);
      await manager.rollback(migrateBypassPermissionsAcceptedToSettings.id);

      const settings = await readSettings(configDir);
      expect(settings.bypassPermissionsAccepted).toBe(false);
    });
  });

  // ============================================================================
  // Test 3: migrateEnableAllProjectMcpServersToSettings
  // ============================================================================

  describe('Migration 3: migrateEnableAllProjectMcpServersToSettings', () => {
    it('should migrate enableAllProjectMcpServers to settings.mcp', async () => {
      await setupSettings(configDir, {
        enableAllProjectMcpServers: true,
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateEnableAllProjectMcpServersToSettings);

      const result = await manager.runMigration(migrateEnableAllProjectMcpServersToSettings.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.mcp).toEqual({
        autoEnableProjectServers: true,
        enabled: true,
      });
      expect(settings.enableAllProjectMcpServers).toBeUndefined();
    });

    it('should handle missing enableAllProjectMcpServers', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateEnableAllProjectMcpServersToSettings);

      const result = await manager.runMigration(migrateEnableAllProjectMcpServersToSettings.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, { enableAllProjectMcpServers: true });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateEnableAllProjectMcpServersToSettings);

      await manager.runMigration(migrateEnableAllProjectMcpServersToSettings.id);
      await manager.rollback(migrateEnableAllProjectMcpServersToSettings.id);

      const settings = await readSettings(configDir);
      expect(settings.enableAllProjectMcpServers).toBe(true);
    });
  });

  // ============================================================================
  // Test 4: migrateFennecToOpus
  // ============================================================================

  describe('Migration 4: migrateFennecToOpus', () => {
    it('should migrate fennec model references to opus', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'fennec',
          chat: 'fennec-v2',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateFennecToOpus);

      const result = await manager.runMigration(migrateFennecToOpus.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'opus',
        chat: 'opus-v2',
      });
    });

    it('should handle string values containing fennec', async () => {
      await setupSettings(configDir, {
        models: {
          code: 'anthropic/fennec-legacy',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateFennecToOpus);

      await manager.runMigration(migrateFennecToOpus.id);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        code: 'anthropic/opus-legacy',
      });
    });

    it('should handle missing models', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateFennecToOpus);

      const result = await manager.runMigration(migrateFennecToOpus.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'fennec',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateFennecToOpus);

      await manager.runMigration(migrateFennecToOpus.id);
      await manager.rollback(migrateFennecToOpus.id);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'fennec',
      });
    });
  });

  // ============================================================================
  // Test 5: migrateLegacyOpusToCurrent
  // ============================================================================

  describe('Migration 5: migrateLegacyOpusToCurrent', () => {
    it('should migrate legacy opus model IDs', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-opus-20240229',
          legacy: 'opus-legacy',
        },
        defaultModel: 'anthropic/opus-legacy',
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateLegacyOpusToCurrent);

      const result = await manager.runMigration(migrateLegacyOpusToCurrent.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-opus-20240229-v1',
        legacy: 'claude-3-opus-20240229',
      });
      expect(settings.defaultModel).toBe('anthropic/claude-3-opus-20240229');
    });

    it('should not change non-legacy models', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-sonnet-20240229',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateLegacyOpusToCurrent);

      await manager.runMigration(migrateLegacyOpusToCurrent.id);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-sonnet-20240229',
      });
    });

    it('should handle missing models', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateLegacyOpusToCurrent);

      const result = await manager.runMigration(migrateLegacyOpusToCurrent.id);

      expect(result.success).toBe(true);
    });

    it('should indicate rollback is not supported', async () => {
      await setupSettings(configDir, { models: { default: 'claude-3-opus-20240229' } });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateLegacyOpusToCurrent);

      await manager.runMigration(migrateLegacyOpusToCurrent.id);
      const rollbackResult = await manager.rollback(migrateLegacyOpusToCurrent.id);

      // This migration explicitly does not support rollback
      expect(rollbackResult.success).toBe(false);
      expect(rollbackResult.message).toContain('not supported');
    });
  });

  // ============================================================================
  // Test 6: migrateOpusToOpus1m
  // ============================================================================

  describe('Migration 6: migrateOpusToOpus1m', () => {
    it('should migrate opus to opus 1M context variant', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-opus-20240229',
        },
        defaultModel: 'anthropic/claude-3-opus-20240229',
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateOpusToOpus1m);

      const result = await manager.runMigration(migrateOpusToOpus1m.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-opus-1m-20250201',
      });
      expect(settings.defaultModel).toBe('anthropic/claude-3-opus-1m-20250201');
    });

    it('should handle missing models gracefully', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateOpusToOpus1m);

      const result = await manager.runMigration(migrateOpusToOpus1m.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-opus-20240229',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateOpusToOpus1m);

      await manager.runMigration(migrateOpusToOpus1m.id);
      await manager.rollback(migrateOpusToOpus1m.id);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-opus-20240229',
      });
    });
  });

  // ============================================================================
  // Test 7: migrateReplBridgeEnabledToRemoteControlAtStartup
  // ============================================================================

  describe('Migration 7: migrateReplBridgeEnabledToRemoteControlAtStartup', () => {
    it('should migrate replBridgeEnabled to remoteControl.enabledAtStartup', async () => {
      await setupSettings(configDir, {
        replBridgeEnabled: true,
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateReplBridgeEnabledToRemoteControlAtStartup);

      const result = await manager.runMigration(migrateReplBridgeEnabledToRemoteControlAtStartup.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.remoteControl).toEqual({
        enabledAtStartup: true,
        port: 3456,
      });
      expect(settings.replBridgeEnabled).toBeUndefined();
    });

    it('should preserve existing remoteControl settings', async () => {
      await setupSettings(configDir, {
        replBridgeEnabled: false,
        remoteControl: { port: 8080 },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateReplBridgeEnabledToRemoteControlAtStartup);

      await manager.runMigration(migrateReplBridgeEnabledToRemoteControlAtStartup.id);

      const settings = await readSettings(configDir);
      expect(settings.remoteControl).toEqual({
        enabledAtStartup: false,
        port: 8080,
      });
    });

    it('should handle missing replBridgeEnabled', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateReplBridgeEnabledToRemoteControlAtStartup);

      const result = await manager.runMigration(migrateReplBridgeEnabledToRemoteControlAtStartup.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, { replBridgeEnabled: true });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateReplBridgeEnabledToRemoteControlAtStartup);

      await manager.runMigration(migrateReplBridgeEnabledToRemoteControlAtStartup.id);
      await manager.rollback(migrateReplBridgeEnabledToRemoteControlAtStartup.id);

      const settings = await readSettings(configDir);
      expect(settings.replBridgeEnabled).toBe(true);
      // After rollback, remoteControl might still exist but enabledAtStartup should be gone
      if (settings.remoteControl) {
        expect((settings.remoteControl as Record<string, unknown>).enabledAtStartup).toBeUndefined();
      }
    });
  });

  // ============================================================================
  // Test 8: migrateSonnet1mToSonnet45
  // ============================================================================

  describe('Migration 8: migrateSonnet1mToSonnet45', () => {
    it('should migrate Sonnet 1M to Sonnet 4.5', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-sonnet-1m-20250201',
          backup: 'sonnet-1m',
        },
        defaultModel: 'anthropic/claude-3-sonnet-1m-20250201',
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateSonnet1mToSonnet45);

      const result = await manager.runMigration(migrateSonnet1mToSonnet45.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-5-sonnet-20241022',
        backup: 'claude-3-5-sonnet-20241022',
      });
      expect(settings.defaultModel).toBe('anthropic/claude-3-5-sonnet-20241022');
    });

    it('should handle missing models gracefully', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateSonnet1mToSonnet45);

      const result = await manager.runMigration(migrateSonnet1mToSonnet45.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-sonnet-1m-20250201',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateSonnet1mToSonnet45);

      await manager.runMigration(migrateSonnet1mToSonnet45.id);
      await manager.rollback(migrateSonnet1mToSonnet45.id);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-sonnet-1m-20250201',
      });
    });
  });

  // ============================================================================
  // Test 9: migrateSonnet45ToSonnet46
  // ============================================================================

  describe('Migration 9: migrateSonnet45ToSonnet46', () => {
    it('should migrate Sonnet 4.5 to Sonnet 4.6', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-5-sonnet-20241022',
        },
        defaultModel: 'anthropic/claude-3-5-sonnet-20241022',
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateSonnet45ToSonnet46);

      const result = await manager.runMigration(migrateSonnet45ToSonnet46.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-5-sonnet-20250201',
      });
      expect(settings.defaultModel).toBe('anthropic/claude-3-5-sonnet-20250201');
    });

    it('should handle missing models gracefully', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateSonnet45ToSonnet46);

      const result = await manager.runMigration(migrateSonnet45ToSonnet46.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, {
        models: {
          default: 'claude-3-5-sonnet-20241022',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(migrateSonnet45ToSonnet46);

      await manager.runMigration(migrateSonnet45ToSonnet46.id);
      await manager.rollback(migrateSonnet45ToSonnet46.id);

      const settings = await readSettings(configDir);
      expect(settings.models).toEqual({
        default: 'claude-3-5-sonnet-20241022',
      });
    });
  });

  // ============================================================================
  // Test 10: resetAutoModeOptInForDefaultOffer
  // ============================================================================

  describe('Migration 10: resetAutoModeOptInForDefaultOffer', () => {
    it('should reset auto mode opt-in status', async () => {
      await setupSettings(configDir, {
        autoMode: {
          optedIn: true,
          enabled: true,
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetAutoModeOptInForDefaultOffer);

      const result = await manager.runMigration(resetAutoModeOptInForDefaultOffer.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.autoMode).toMatchObject({
        optedIn: false,
        enabled: true,
        resetReason: 'default_offer_update',
      });
      expect(settings.autoMode.resetAt).toBeDefined();
      expect(settings.autoMode.previousOptIn).toBe(true);
    });

    it('should handle missing autoMode', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetAutoModeOptInForDefaultOffer);

      const result = await manager.runMigration(resetAutoModeOptInForDefaultOffer.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, {
        autoMode: {
          optedIn: true,
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetAutoModeOptInForDefaultOffer);

      await manager.runMigration(resetAutoModeOptInForDefaultOffer.id);
      await manager.rollback(resetAutoModeOptInForDefaultOffer.id);

      const settings = await readSettings(configDir);
      expect(settings.autoMode.optedIn).toBe(true);
      expect(settings.autoMode.resetAt).toBeUndefined();
      expect(settings.autoMode.resetReason).toBeUndefined();
      expect(settings.autoMode.previousOptIn).toBeUndefined();
    });
  });

  // ============================================================================
  // Test 11: resetProToOpusDefault
  // ============================================================================

  describe('Migration 11: resetProToOpusDefault', () => {
    it('should reset Pro tier default model to Opus', async () => {
      await setupSettings(configDir, {
        subscription: {
          tier: 'pro',
          defaultModel: 'sonnet',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetProToOpusDefault);

      const result = await manager.runMigration(resetProToOpusDefault.id);

      expect(result.success).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.subscription).toMatchObject({
        tier: 'pro',
        defaultModel: 'opus',
        resetReason: 'pro_opus_default',
      });
      expect(settings.subscription.resetAt).toBeDefined();
      expect(settings.subscription.previousDefaultModel).toBe('sonnet');
    });

    it('should not change non-pro tiers', async () => {
      await setupSettings(configDir, {
        subscription: {
          tier: 'free',
          defaultModel: 'haiku',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetProToOpusDefault);

      await manager.runMigration(resetProToOpusDefault.id);

      const settings = await readSettings(configDir);
      expect(settings.subscription).toEqual({
        tier: 'free',
        defaultModel: 'haiku',
      });
    });

    it('should not change if already opus', async () => {
      await setupSettings(configDir, {
        subscription: {
          tier: 'pro',
          defaultModel: 'opus',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetProToOpusDefault);

      await manager.runMigration(resetProToOpusDefault.id);

      const settings = await readSettings(configDir);
      expect(settings.subscription).toEqual({
        tier: 'pro',
        defaultModel: 'opus',
      });
      expect(settings.subscription.resetAt).toBeUndefined();
    });

    it('should handle missing subscription', async () => {
      await setupSettings(configDir, { otherSetting: 'value' });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetProToOpusDefault);

      const result = await manager.runMigration(resetProToOpusDefault.id);

      expect(result.success).toBe(true);
    });

    it('should rollback correctly', async () => {
      await setupSettings(configDir, {
        subscription: {
          tier: 'pro',
          defaultModel: 'sonnet',
        },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();
      manager.register(resetProToOpusDefault);

      await manager.runMigration(resetProToOpusDefault.id);
      await manager.rollback(resetProToOpusDefault.id);

      const settings = await readSettings(configDir);
      expect(settings.subscription).toEqual({
        tier: 'pro',
        defaultModel: 'sonnet',
      });
    });
  });

  // ============================================================================
  // All Migrations Integration
  // ============================================================================

  describe('All Migrations Integration', () => {
    it('should register all migrations', async () => {
      const manager = new MigrationManager(configDir);
      await manager.initialize();

      for (const migration of allMigrations) {
        manager.register(migration);
      }

      const status = await manager.getStatus();
      expect(status).toHaveLength(11);
    });

    it('should run all migrations in order', async () => {
      await setupSettings(configDir, {
        autoUpdates: true,
        bypassPermissionsAccepted: true,
        enableAllProjectMcpServers: true,
        models: { default: 'fennec' },
        replBridgeEnabled: true,
        autoMode: { optedIn: true },
        subscription: { tier: 'pro', defaultModel: 'sonnet' },
      });

      const manager = new MigrationManager(configDir);
      await manager.initialize();

      for (const migration of allMigrations) {
        manager.register(migration);
      }

      const results = await manager.runPending();

      expect(results).toHaveLength(11);
      expect(results.every(r => r.success)).toBe(true);

      const settings = await readSettings(configDir);
      expect(settings.updates).toBeDefined();
      expect(settings.permissions).toBeDefined();
      expect(settings.mcp).toBeDefined();
      expect(settings.remoteControl).toBeDefined();
    });

    it('should track migration status correctly', async () => {
      const manager = new MigrationManager(configDir);
      await manager.initialize();

      for (const migration of allMigrations) {
        manager.register(migration);
      }

      // All should be pending initially
      let status = await manager.getStatus();
      expect(status.every(s => s.status === 'pending')).toBe(true);

      // Run first migration
      await manager.runMigration(allMigrations[0].id);

      status = await manager.getStatus();
      expect(status[0].status).toBe('completed');
      expect(status.slice(1).every(s => s.status === 'pending')).toBe(true);
    });
  });
});
