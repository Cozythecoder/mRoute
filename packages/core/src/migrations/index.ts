/**
 * Migration System Index
 * Central export for migration system
 */

export {
  MigrationManager,
  migrationManager,
  type Migration,
  type MigrationType,
  type MigrationResult,
  type MigrationContext,
  type MigrationStatus,
  type MigrationRecord,
} from './migration-manager.js';

export {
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
} from './migrations.js';
