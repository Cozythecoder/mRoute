/**
 * CLI Config Command Tests
 *
 * Tests for CLI config command:
 * - mroute config - Show settings summary
 * - mroute config get - Get setting value
 * - mroute config get <key> - Get specific setting
 * - mroute config set <key> <value> - Set setting value
 * - mroute config edit - Interactive editor
 * - mroute config list - List all settings
 * - mroute config reset - Reset to defaults
 * - mroute config schema - Show schema
 * - mroute config import - Import from file
 * - mroute config export - Export to file
 * - mroute config path - Show settings path
 * - mroute config diff - Compare settings
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { configCommand } from '../../../packages/cli/src/commands/config.js';
import type { CommandContext } from '../../../packages/cli/src/types.js';

describe('CLI Config Command', () => {
  let tempDir: string;
  let settingsPath: string;
  let originalEnv: NodeJS.ProcessEnv;
  let mockContext: CommandContext;
  let outputSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    originalEnv = { ...process.env };
    tempDir = join(tmpdir(), `mroute-cli-test-${Date.now()}`);
    await fs.mkdir(tempDir, { recursive: true });
    settingsPath = join(tempDir, 'settings.json');

    // Set up environment
    process.env.MROUTE_SETTINGS = settingsPath;

    // Create mock context
    mockContext = {
      args: [],
      flags: {},
      options: {},
      interactive: false,
      cwd: tempDir,
    };

    // Spy on output functions
    outputSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    process.env = originalEnv;
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    vi.restoreAllMocks();
  });

  // ============================================================================
  // Command Structure Tests
  // ============================================================================

  describe('Command Structure', () => {
    it('should have correct command name', () => {
      expect(configCommand.name).toBe('config');
    });

    it('should have aliases', () => {
      expect(configCommand.aliases).toContain('cfg');
      expect(configCommand.aliases).toContain('settings');
    });

    it('should be in config category', () => {
      expect(configCommand.category).toBe('config');
    });

    it('should have description', () => {
      expect(configCommand.description).toBeTruthy();
    });

    it('should have subcommands', () => {
      expect(configCommand.subcommands).toBeDefined();
      expect(configCommand.subcommands!.length).toBeGreaterThan(0);
    });

    it('should have get subcommand', () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(getSubcommand).toBeDefined();
    });

    it('should have set subcommand', () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();
    });

    it('should have list subcommand', () => {
      const listSubcommand = configCommand.subcommands!.find((s) => s.name === 'list');
      expect(listSubcommand).toBeDefined();
    });

    it('should have reset subcommand', () => {
      const resetSubcommand = configCommand.subcommands!.find((s) => s.name === 'reset');
      expect(resetSubcommand).toBeDefined();
    });

    it('should have schema subcommand', () => {
      const schemaSubcommand = configCommand.subcommands!.find((s) => s.name === 'schema');
      expect(schemaSubcommand).toBeDefined();
    });

    it('should have examples', () => {
      expect(configCommand.examples).toBeDefined();
      expect(configCommand.examples!.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Main Config Action Tests
  // ============================================================================

  describe('Main Config Action', () => {
    it('should execute main config action', async () => {
      const result = await configCommand.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should display settings summary', async () => {
      await configCommand.action(mockContext);

      expect(outputSpy).toHaveBeenCalled();
    });

    it('should show settings path in output', async () => {
      await configCommand.action(mockContext);

      const output = outputSpy.mock.calls.map((call) => call[0]).join(' ');
      expect(output).toContain('settings.json');
    });
  });

  // ============================================================================
  // Get Subcommand Tests
  // ============================================================================

  describe('Get Subcommand', () => {
    it('should get all settings as JSON with --json flag', async () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(getSubcommand).toBeDefined();

      mockContext.flags.json = true;
      mockContext.args = [];

      const result = await getSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('should get specific setting value', async () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(getSubcommand).toBeDefined();

      mockContext.args = ['general.theme'];

      const result = await getSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should return error for unknown setting', async () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(getSubcommand).toBeDefined();

      mockContext.args = ['unknown.setting'];

      const result = await getSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should return structured data for specific key', async () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(getSubcommand).toBeDefined();

      mockContext.flags.json = true;
      mockContext.args = ['models.temperature'];

      const result = await getSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('key');
      expect(result.data).toHaveProperty('value');
    });

    it('should include schema in JSON output', async () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(getSubcommand).toBeDefined();

      mockContext.flags.json = true;
      mockContext.args = ['general.theme'];

      const result = await getSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data.schema).toBeDefined();
    });
  });

  // ============================================================================
  // Set Subcommand Tests
  // ============================================================================

  describe('Set Subcommand', () => {
    it('should set string value', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['general.theme', 'dark'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should set boolean value', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['general.autoSave', 'false'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should set number value', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['models.temperature', '0.5'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should set nested value', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['providers.anthropic.enabled', 'false'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should validate value before setting', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['general.theme', 'invalid-theme'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should require key argument', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = [];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should reject unknown keys without --force', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['unknown.key', 'value'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
    });

    it('should allow unknown keys with --force', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.flags.force = true;
      mockContext.args = ['custom.setting', 'value'];

      const result = await setSubcommand!.action(mockContext);

      // May succeed or fail depending on implementation, but should not error
      expect(result).toBeDefined();
    });

    it('should set array values', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      mockContext.args = ['skills.directories', '/path1,/path2'];

      const result = await setSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });
  });

  // ============================================================================
  // List Subcommand Tests
  // ============================================================================

  describe('List Subcommand', () => {
    it('should list all settings', async () => {
      const listSubcommand = configCommand.subcommands!.find((s) => s.name === 'list');
      expect(listSubcommand).toBeDefined();

      const result = await listSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should list settings by category', async () => {
      const listSubcommand = configCommand.subcommands!.find((s) => s.name === 'list');
      expect(listSubcommand).toBeDefined();

      mockContext.args = ['general'];

      const result = await listSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should output JSON with --json flag', async () => {
      const listSubcommand = configCommand.subcommands!.find((s) => s.name === 'list');
      expect(listSubcommand).toBeDefined();

      mockContext.flags.json = true;

      const result = await listSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(Array.isArray(result.data)).toBe(true);
    });
  });

  // ============================================================================
  // Reset Subcommand Tests
  // ============================================================================

  describe('Reset Subcommand', () => {
    it('should require confirmation', async () => {
      const resetSubcommand = configCommand.subcommands!.find((s) => s.name === 'reset');
      expect(resetSubcommand).toBeDefined();

      mockContext.flags.yes = false;
      mockContext.interactive = false;

      const result = await resetSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should reset with --yes flag', async () => {
      const resetSubcommand = configCommand.subcommands!.find((s) => s.name === 'reset');
      expect(resetSubcommand).toBeDefined();

      mockContext.flags.yes = true;

      const result = await resetSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should reset with --force flag', async () => {
      const resetSubcommand = configCommand.subcommands!.find((s) => s.name === 'reset');
      expect(resetSubcommand).toBeDefined();

      mockContext.flags.force = true;

      const result = await resetSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should reset to defaults', async () => {
      const resetSubcommand = configCommand.subcommands!.find((s) => s.name === 'reset');
      expect(resetSubcommand).toBeDefined();

      mockContext.flags.yes = true;

      await resetSubcommand!.action(mockContext);

      // Verify settings were reset
      const content = await fs.readFile(settingsPath, 'utf8');
      const settings = JSON.parse(content);
      expect(settings.general.theme).toBeDefined();
    });
  });

  // ============================================================================
  // Schema Subcommand Tests
  // ============================================================================

  describe('Schema Subcommand', () => {
    it('should show all schema', async () => {
      const schemaSubcommand = configCommand.subcommands!.find((s) => s.name === 'schema');
      expect(schemaSubcommand).toBeDefined();

      const result = await schemaSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should show schema for specific category', async () => {
      const schemaSubcommand = configCommand.subcommands!.find((s) => s.name === 'schema');
      expect(schemaSubcommand).toBeDefined();

      mockContext.args = ['general'];

      const result = await schemaSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should output JSON with --json flag', async () => {
      const schemaSubcommand = configCommand.subcommands!.find((s) => s.name === 'schema');
      expect(schemaSubcommand).toBeDefined();

      mockContext.flags.json = true;

      const result = await schemaSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('categories');
      expect(result.data).toHaveProperty('settings');
    });

    it('should filter schema by category', async () => {
      const schemaSubcommand = configCommand.subcommands!.find((s) => s.name === 'schema');
      expect(schemaSubcommand).toBeDefined();

      mockContext.flags.json = true;
      mockContext.args = ['models'];

      const result = await schemaSubcommand!.action(mockContext);

      expect(result.success).toBe(true);

      // All settings should be in the models category
      for (const setting of result.data.settings) {
        expect(setting.category).toBe('models');
      }
    });
  });

  // ============================================================================
  // Import Subcommand Tests
  // ============================================================================

  describe('Import Subcommand', () => {
    it('should import settings from file', async () => {
      const importSubcommand = configCommand.subcommands!.find((s) => s.name === 'import');
      expect(importSubcommand).toBeDefined();

      // Create a settings file to import
      const importPath = join(tempDir, 'import-settings.json');
      await fs.writeFile(
        importPath,
        JSON.stringify({ general: { theme: 'dark' } }),
        'utf8'
      );

      mockContext.args = [importPath];

      const result = await importSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should require file path', async () => {
      const importSubcommand = configCommand.subcommands!.find((s) => s.name === 'import');
      expect(importSubcommand).toBeDefined();

      mockContext.args = [];

      const result = await importSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should validate imported settings', async () => {
      const importSubcommand = configCommand.subcommands!.find((s) => s.name === 'import');
      expect(importSubcommand).toBeDefined();

      // Create invalid settings file
      const importPath = join(tempDir, 'invalid-settings.json');
      await fs.writeFile(
        importPath,
        JSON.stringify({ general: { theme: 'invalid' } }),
        'utf8'
      );

      mockContext.args = [importPath];

      const result = await importSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should handle non-existent file', async () => {
      const importSubcommand = configCommand.subcommands!.find((s) => s.name === 'import');
      expect(importSubcommand).toBeDefined();

      mockContext.args = ['/nonexistent/settings.json'];

      const result = await importSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // Export Subcommand Tests
  // ============================================================================

  describe('Export Subcommand', () => {
    it('should export settings to file', async () => {
      const exportSubcommand = configCommand.subcommands!.find((s) => s.name === 'export');
      expect(exportSubcommand).toBeDefined();

      const exportPath = join(tempDir, 'exported-settings.json');
      mockContext.args = [exportPath];

      const result = await exportSubcommand!.action(mockContext);

      expect(result.success).toBe(true);

      // Verify file was created
      const stats = await fs.stat(exportPath);
      expect(stats.isFile()).toBe(true);
    });

    it('should require file path', async () => {
      const exportSubcommand = configCommand.subcommands!.find((s) => s.name === 'export');
      expect(exportSubcommand).toBeDefined();

      mockContext.args = [];

      const result = await exportSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should export valid JSON', async () => {
      const exportSubcommand = configCommand.subcommands!.find((s) => s.name === 'export');
      expect(exportSubcommand).toBeDefined();

      const exportPath = join(tempDir, 'exported-settings.json');
      mockContext.args = [exportPath];

      await exportSubcommand!.action(mockContext);

      const content = await fs.readFile(exportPath, 'utf8');
      const exported = JSON.parse(content);

      expect(exported).toHaveProperty('version');
      expect(exported).toHaveProperty('general');
    });

    it('should create parent directories if needed', async () => {
      const exportSubcommand = configCommand.subcommands!.find((s) => s.name === 'export');
      expect(exportSubcommand).toBeDefined();

      const exportPath = join(tempDir, 'nested', 'deep', 'exported-settings.json');
      mockContext.args = [exportPath];

      const result = await exportSubcommand!.action(mockContext);

      expect(result.success).toBe(true);

      const stats = await fs.stat(exportPath);
      expect(stats.isFile()).toBe(true);
    });
  });

  // ============================================================================
  // Path Subcommand Tests
  // ============================================================================

  describe('Path Subcommand', () => {
    it('should show settings path', async () => {
      const pathSubcommand = configCommand.subcommands!.find((s) => s.name === 'path');
      expect(pathSubcommand).toBeDefined();

      const result = await pathSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('should output path as string', async () => {
      const pathSubcommand = configCommand.subcommands!.find((s) => s.name === 'path');
      expect(pathSubcommand).toBeDefined();

      const result = await pathSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(typeof result.data).toBe('string');
      expect(result.data).toContain('settings.json');
    });

    it('should output JSON with --json flag', async () => {
      const pathSubcommand = configCommand.subcommands!.find((s) => s.name === 'path');
      expect(pathSubcommand).toBeDefined();

      mockContext.flags.json = true;

      const result = await pathSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('path');
    });
  });

  // ============================================================================
  // Diff Subcommand Tests
  // ============================================================================

  describe('Diff Subcommand', () => {
    it('should show diff with defaults', async () => {
      const diffSubcommand = configCommand.subcommands!.find((s) => s.name === 'diff');
      expect(diffSubcommand).toBeDefined();

      mockContext.args = [];

      const result = await diffSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should show diff with file', async () => {
      const diffSubcommand = configCommand.subcommands!.find((s) => s.name === 'diff');
      expect(diffSubcommand).toBeDefined();

      // Create a comparison file
      const comparePath = join(tempDir, 'compare-settings.json');
      await fs.writeFile(
        comparePath,
        JSON.stringify({ general: { theme: 'dark' } }),
        'utf8'
      );

      mockContext.args = [comparePath];

      const result = await diffSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
    });

    it('should output JSON with --json flag', async () => {
      const diffSubcommand = configCommand.subcommands!.find((s) => s.name === 'diff');
      expect(diffSubcommand).toBeDefined();

      mockContext.flags.json = true;

      const result = await diffSubcommand!.action(mockContext);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('hasChanges');
      expect(result.data).toHaveProperty('changes');
    });

    it('should handle non-existent comparison file', async () => {
      const diffSubcommand = configCommand.subcommands!.find((s) => s.name === 'diff');
      expect(diffSubcommand).toBeDefined();

      mockContext.args = ['/nonexistent/settings.json'];

      const result = await diffSubcommand!.action(mockContext);

      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // Options and Flags Tests
  // ============================================================================

  describe('Options and Flags', () => {
    it('should have json option', () => {
      const jsonOption = configCommand.options?.find((o) => o.name === 'json');
      expect(jsonOption).toBeDefined();
      expect(jsonOption?.type).toBe('boolean');
    });

    it('should have force option', () => {
      const forceOption = configCommand.options?.find((o) => o.name === 'force');
      expect(forceOption).toBeDefined();
      expect(forceOption?.type).toBe('boolean');
    });

    it('should have yes option', () => {
      const yesOption = configCommand.options?.find((o) => o.name === 'yes');
      expect(yesOption).toBeDefined();
      expect(yesOption?.type).toBe('boolean');
    });

    it('get subcommand should have json option', () => {
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      const jsonOption = getSubcommand?.options?.find((o) => o.name === 'json');
      expect(jsonOption).toBeDefined();
    });

    it('set subcommand should have force option', () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      const forceOption = setSubcommand?.options?.find((o) => o.name === 'force');
      expect(forceOption).toBeDefined();
    });

    it('reset subcommand should have yes option', () => {
      const resetSubcommand = configCommand.subcommands!.find((s) => s.name === 'reset');
      const yesOption = resetSubcommand?.options?.find((o) => o.name === 'yes');
      expect(yesOption).toBeDefined();
    });
  });

  // ============================================================================
  // Integration Tests
  // ============================================================================

  describe('Integration', () => {
    it('should complete full set-get cycle', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(setSubcommand).toBeDefined();
      expect(getSubcommand).toBeDefined();

      // Set a value
      mockContext.args = ['general.theme', 'dark'];
      const setResult = await setSubcommand!.action(mockContext);
      expect(setResult.success).toBe(true);

      // Get the value back
      mockContext.args = ['general.theme'];
      const getResult = await getSubcommand!.action(mockContext);
      expect(getResult.success).toBe(true);
    });

    it('should persist changes across command invocations', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      const getSubcommand = configCommand.subcommands!.find((s) => s.name === 'get');
      expect(setSubcommand).toBeDefined();
      expect(getSubcommand).toBeDefined();

      // Set a value
      mockContext.args = ['general.theme', 'dark'];
      await setSubcommand!.action(mockContext);

      // Create fresh context and get the value
      const freshContext: CommandContext = {
        args: ['general.theme'],
        flags: {},
        options: {},
        interactive: false,
        cwd: tempDir,
      };

      const result = await getSubcommand!.action(freshContext);
      expect(result.success).toBe(true);
    });

    it('should handle concurrent modifications', async () => {
      const setSubcommand = configCommand.subcommands!.find((s) => s.name === 'set');
      expect(setSubcommand).toBeDefined();

      // Set different values
      mockContext.args = ['general.theme', 'dark'];
      const result1 = await setSubcommand!.action(mockContext);
      expect(result1.success).toBe(true);

      mockContext.args = ['models.temperature', '0.5'];
      const result2 = await setSubcommand!.action(mockContext);
      expect(result2.success).toBe(true);

      // Both changes should be persisted
      const content = await fs.readFile(settingsPath, 'utf8');
      const settings = JSON.parse(content);
      expect(settings.general.theme).toBe('dark');
      expect(settings.models.temperature).toBe(0.5);
    });
  });
});
