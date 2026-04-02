/**
 * mRoute CLI - Settings/Config Command
 * Comprehensive settings management with interactive editor
 */

import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { input, select, confirm, number } from '../prompt.js';
import {
  SettingsManager,
  loadSettings,
  saveSettings,
  getSettingsPath,
  getNestedValue,
  setNestedValue,
  validateSetting,
  SETTINGS_SCHEMA,
  SETTING_CATEGORIES,
  DEFAULT_SETTINGS,
  type Settings,
  type SettingCategory,
  type SettingType,
} from '../settings/index.js';

// Get settings manager instance
async function getManager(): Promise<SettingsManager> {
  const manager = new SettingsManager(getSettingsPath(), false);
  await manager.load();
  return manager;
}

// Parse value based on type
function parseValue(value: string, type: SettingType): unknown {
  switch (type) {
    case 'boolean':
      return value === 'true' || value === 'yes' || value === '1';
    case 'number':
      return Number(value);
    case 'array':
      return value.split(',').map(s => s.trim()).filter(s => s);
    case 'object':
      return JSON.parse(value);
    default:
      return value;
  }
}

// Format value for display
function formatValue(value: unknown, type: SettingType, secret = false): string {
  if (secret && value && typeof value === 'string' && value.length > 0) {
    return '********';
  }
  if (value === undefined || value === null) {
    return output.dim('(not set)');
  }
  switch (type) {
    case 'boolean':
      return value ? output.success('true') : output.error('false');
    case 'array':
      return Array.isArray(value) ? `[${value.length} items]` : String(value);
    case 'object':
      return typeof value === 'object' ? '{...}' : String(value);
    default:
      return String(value);
  }
}

// Main config action
async function configAction(ctx: CommandContext): Promise<CommandResult> {
  const manager = await getManager();
  const settings = manager.get();
  const path = manager.getPath();

  output.writeln();
  output.writeln(output.bold('Settings'));
  output.writeln(output.dim(`Location: ${path}`));
  output.writeln();

  // Display summary by category
  for (const category of SETTING_CATEGORIES) {
    const catSettings = SETTINGS_SCHEMA.filter(s => s.category === category.id);
    if (catSettings.length === 0) continue;

    output.writeln(output.bold(`${category.label}:`));
    for (const schema of catSettings.slice(0, 5)) {
      const value = getNestedValue(settings, schema.key);
      const display = formatValue(value, schema.type, schema.secret);
      output.writeln(`  ${schema.label.padEnd(25)} ${display}`);
    }
    if (catSettings.length > 5) {
      output.writeln(output.dim(`  ... and ${catSettings.length - 5} more settings`));
    }
    output.writeln();
  }

  output.writeln(output.dim('Use "mroute config get <key>" to view a specific setting'));
  output.writeln(output.dim('Use "mroute config set <key> <value>" to change a setting'));
  output.writeln(output.dim('Use "mroute config edit" for interactive editor'));

  return { success: true };
}

// Get setting value
async function getConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const key = ctx.args[0];
  const manager = await getManager();

  if (!key) {
    // Show all settings as JSON
    if (ctx.flags.json) {
      return { success: true, data: manager.get() };
    }

    output.writeln(output.bold('All Settings:'));
    const settings = manager.get();
    output.printJson(settings);
    return { success: true };
  }

  // Get specific key
  const value = manager.getByKey(key);
  const schema = SETTINGS_SCHEMA.find(s => s.key === key);

  if (value === undefined) {
    output.printError(`Setting not found: ${key}`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.json) {
    return {
      success: true,
      data: {
        key,
        value,
        schema: schema || null,
      },
    };
  }

  if (schema) {
    output.writeln(output.bold(schema.label));
    output.writeln(output.dim(schema.description));
    output.writeln();
    output.writeln(`Key: ${output.highlight(key)}`);
    output.writeln(`Value: ${formatValue(value, schema.type, schema.secret)}`);
    if (schema.default !== undefined) {
      output.writeln(`Default: ${formatValue(schema.default, schema.type)}`);
    }
    if (schema.envVar) {
      output.writeln(`Env: ${output.highlight(schema.envVar)}`);
    }
  } else {
    output.writeln(formatValue(value, 'string'));
  }

  return { success: true, data: value };
}

// Set setting value
async function setConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const key = ctx.args[0];
  const valueStr = ctx.args[1];

  if (!key) {
    output.printError('Usage: mroute config set <key> <value>');
    output.printInfo('Example: mroute config set general.theme dark');
    return { success: false, exitCode: 1 };
  }

  const manager = await getManager();
  const schema = SETTINGS_SCHEMA.find(s => s.key === key);

  if (!schema && !ctx.flags.force) {
    output.printError(`Unknown setting: ${key}`);
    output.printInfo('Use --force to set anyway');
    return { success: false, exitCode: 1 };
  }

  // Interactive prompt if no value provided
  let value: unknown;
  if (valueStr === undefined) {
    if (!ctx.interactive) {
      output.printError('Value required in non-interactive mode');
      return { success: false, exitCode: 1 };
    }
    value = await promptForValue(schema || { key, type: 'string', category: 'general', label: key, description: '' });
  } else {
    value = parseValue(valueStr, schema?.type || 'string');
  }

  // Validate
  const validation = await manager.set(key, value);
  if (!validation.valid) {
    for (const error of validation.errors) {
      output.printError(error.message);
    }
    return { success: false, exitCode: 1 };
  }

  // Save
  await manager.save();

  output.printSuccess(`Set ${output.highlight(key)} = ${formatValue(value, schema?.type || 'string', schema?.secret)}`);
  return { success: true };
}

// Interactive value prompt
async function promptForValue(schema: { type: SettingType; label: string; description: string; options?: Array<{ value: string; label: string }>; min?: number; max?: number; default?: unknown; key?: string; category?: string }): Promise<unknown> {
  switch (schema.type) {
    case 'boolean': {
      return await confirm({
        message: schema.label,
        default: schema.default as boolean,
      });
    }
    case 'number': {
      return await number({
        message: schema.label,
        default: schema.default as number,
        min: schema.min,
        max: schema.max,
      });
    }
    case 'select': {
      const options = schema.options?.map(o => ({
        value: o.value,
        label: o.label,
      })) || [];
      return await select({
        message: schema.label,
        options,
        default: schema.default as string,
      });
    }
    case 'password': {
      return await input({
        message: schema.label,
        mask: true,
      });
    }
    default: {
      return await input({
        message: schema.label,
        default: schema.default as string,
        placeholder: schema.description,
      });
    }
  }
}

// Interactive settings editor
async function editConfigAction(ctx: CommandContext): Promise<CommandResult> {
  if (!ctx.interactive) {
    output.printError('Interactive editor requires TTY');
    return { success: false, exitCode: 1 };
  }

  const manager = await getManager();
  let settings = manager.get();

  output.writeln();
  output.writeln(output.bold('Interactive Settings Editor'));
  output.writeln(output.dim('Navigate categories to edit settings. Press Ctrl+C to exit.'));
  output.writeln();

  let editing = true;
  while (editing) {
    // Select category
    const categoryChoices: Array<{ value: SettingCategory | 'done' | 'cancel'; label: string }> = SETTING_CATEGORIES.map(c => ({
      value: c.id,
      label: `${c.label} - ${c.description}`,
    }));
    categoryChoices.push({ value: 'done', label: 'Save and exit' });
    categoryChoices.push({ value: 'cancel', label: 'Cancel changes' });

    const category: SettingCategory | 'done' | 'cancel' = await select({
      message: 'Select category',
      options: categoryChoices,
    });

    if (category === 'done') {
      const validation = await manager.update(settings);
      if (!validation.valid) {
        output.printError('Validation failed:');
        for (const error of validation.errors) {
          output.printError(`  ${error.key}: ${error.message}`);
        }
        const proceedConfirm = await confirm({
          message: 'Save anyway?',
          default: false,
        });
        if (!proceedConfirm) continue;
      }
      await manager.save();
      output.printSuccess('Settings saved');
      editing = false;
      continue;
    }

    if (category === 'cancel') {
      const cancelConfirm = await confirm({
        message: 'Discard changes?',
        default: false,
      });
      if (cancelConfirm) {
        editing = false;
      }
      continue;
    }

    // Edit settings in category
    const catSettings = SETTINGS_SCHEMA.filter(s => s.category === category);
    let categoryEditing = true;

    while (categoryEditing) {
      // Build options with current values
      const settingChoices = catSettings.map(s => {
        const value = getNestedValue(settings, s.key);
        const display = formatValue(value, s.type, s.secret);
        return {
          value: s.key,
          label: `${s.label.padEnd(25)} ${display}`,
        };
      });
      settingChoices.push({ value: 'back', label: output.dim('← Back to categories') });

      const selectedKey = await select({
        message: 'Select setting to edit',
        options: settingChoices,
      });

      if (selectedKey === 'back') {
        categoryEditing = false;
        continue;
      }

      const schema = SETTINGS_SCHEMA.find(s => s.key === selectedKey)!;
      const currentValue = getNestedValue(settings, selectedKey);

      output.writeln();
      output.writeln(output.bold(schema.label));
      output.writeln(output.dim(schema.description));
      if (schema.envVar) {
        output.writeln(output.dim(`Environment variable: ${schema.envVar}`));
      }
      output.writeln();

      const newValue = await promptForValue({
        ...schema,
        default: currentValue,
      });

      settings = setNestedValue(settings, selectedKey, newValue);
      output.printSuccess(`${schema.label} updated`);
    }
  }

  return { success: true };
}

// Reset settings to defaults
async function resetConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const force = ctx.flags.force || ctx.flags.yes;

  if (!force) {
    if (ctx.interactive) {
      const confirmed = await confirm({
        message: 'Reset all settings to defaults? This cannot be undone.',
        default: false,
      });
      if (!confirmed) {
        output.printInfo('Reset cancelled');
        return { success: true };
      }
    } else {
      output.printError('Use --yes to confirm reset');
      return { success: false, exitCode: 1 };
    }
  }

  const manager = await getManager();
  await manager.reset();
  await manager.save();

  output.printSuccess('Settings reset to defaults');
  return { success: true };
}

// Show settings schema
async function schemaConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const category = ctx.args[0] as SettingCategory | undefined;

  if (ctx.flags.json) {
    const schema = category
      ? SETTINGS_SCHEMA.filter(s => s.category === category)
      : SETTINGS_SCHEMA;
    return {
      success: true,
      data: {
        categories: SETTING_CATEGORIES,
        settings: schema,
      },
    };
  }

  if (category) {
    const catSettings = SETTINGS_SCHEMA.filter(s => s.category === category);
    const catInfo = SETTING_CATEGORIES.find(c => c.id === category);

    output.writeln(output.bold(catInfo?.label || category));
    output.writeln(output.dim(catInfo?.description || ''));
    output.writeln();

    for (const schema of catSettings) {
      output.writeln(output.highlight(schema.key));
      output.writeln(`  ${schema.label}`);
      output.writeln(`  ${output.dim(schema.description)}`);
      output.writeln(`  Type: ${schema.type}${schema.required ? ' (required)' : ''}`);
      if (schema.default !== undefined) {
        output.writeln(`  Default: ${formatValue(schema.default, schema.type)}`);
      }
      if (schema.options) {
        output.writeln(`  Options: ${schema.options.map(o => o.value).join(', ')}`);
      }
      output.writeln();
    }
  } else {
    output.writeln(output.bold('Settings Schema'));
    output.writeln();

    for (const cat of SETTING_CATEGORIES) {
      const count = SETTINGS_SCHEMA.filter(s => s.category === cat.id).length;
      output.writeln(`${output.bold(cat.label)} (${count} settings)`);
      output.writeln(`  ${output.dim(cat.description)}`);
    }

    output.writeln();
    output.writeln(output.dim(`Use "mroute config schema <category>" for details`));
  }

  return { success: true };
}

// Import settings from file
async function importConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const filePath = ctx.args[0];

  if (!filePath) {
    output.printError('Usage: mroute config import <file>');
    return { success: false, exitCode: 1 };
  }

  try {
    const content = await readFile(filePath, 'utf8');
    const imported = JSON.parse(content) as Partial<Settings>;

    const manager = await getManager();
    const validation = await manager.update(imported);

    if (!validation.valid) {
      output.printError('Validation failed:');
      for (const error of validation.errors) {
        output.printError(`  ${error.key}: ${error.message}`);
      }
      return { success: false, exitCode: 1 };
    }

    await manager.save();
    output.printSuccess(`Settings imported from ${filePath}`);
    return { success: true };
  } catch (error) {
    output.printError(`Failed to import: ${(error as Error).message}`);
    return { success: false, exitCode: 1 };
  }
}

// Export settings to file
async function exportConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const filePath = ctx.args[0];

  if (!filePath) {
    output.printError('Usage: mroute config export <file>');
    return { success: false, exitCode: 1 };
  }

  try {
    const manager = await getManager();
    const settings = manager.get();

    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(settings, null, 2) + '\n', 'utf8');

    output.printSuccess(`Settings exported to ${filePath}`);
    return { success: true };
  } catch (error) {
    output.printError(`Failed to export: ${(error as Error).message}`);
    return { success: false, exitCode: 1 };
  }
}

// Show config path
async function pathConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const path = getSettingsPath();

  if (ctx.flags.json) {
    return { success: true, data: { path } };
  }

  output.writeln(path);
  return { success: true, data: path };
}

// List all settings with filtering
async function listConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const category = ctx.args[0] as SettingCategory | undefined;
  const manager = await getManager();
  const settings = manager.get();

  const schema = category
    ? SETTINGS_SCHEMA.filter(s => s.category === category)
    : SETTINGS_SCHEMA;

  if (ctx.flags.json) {
    const data = schema.map(s => ({
      key: s.key,
      value: getNestedValue(settings, s.key),
      schema: s,
    }));
    return { success: true, data };
  }

  if (category) {
    const catInfo = SETTING_CATEGORIES.find(c => c.id === category);
    output.writeln(output.bold(catInfo?.label || category));
    output.writeln();
  } else {
    output.writeln(output.bold('All Settings'));
    output.writeln();
  }

  let lastCategory = '';
  for (const s of schema) {
    if (!category && s.category !== lastCategory) {
      const catInfo = SETTING_CATEGORIES.find(c => c.id === s.category);
      if (lastCategory) output.writeln();
      output.writeln(output.bold(catInfo?.label || s.category));
      lastCategory = s.category;
    }

    const value = getNestedValue(settings, s.key);
    const display = formatValue(value, s.type, s.secret);
    output.writeln(`  ${output.highlight(s.key.padEnd(35))} ${display}`);
  }

  return { success: true };
}

// Diff current vs proposed settings
async function diffConfigAction(ctx: CommandContext): Promise<CommandResult> {
  const filePath = ctx.args[0];
  const manager = await getManager();
  const current = manager.get();

  let proposed: Partial<Settings>;
  if (filePath) {
    const content = await readFile(filePath, 'utf8');
    proposed = JSON.parse(content) as Partial<Settings>;
  } else {
    // Compare with defaults
    proposed = DEFAULT_SETTINGS;
  }

  const diff = manager.diff(proposed);

  if (ctx.flags.json) {
    return { success: true, data: diff };
  }

  if (!diff.hasChanges) {
    output.printInfo('No differences found');
    return { success: true };
  }

  output.writeln(output.bold('Configuration Differences'));
  output.writeln();

  for (const change of diff.changes) {
    const schema = SETTINGS_SCHEMA.find(s => s.key === change.key);
    output.writeln(output.highlight(change.key));
    output.writeln(`  ${schema?.label || 'Unknown'}`);
    output.writeln(`  ${output.error('-')} ${formatValue(change.oldValue, schema?.type || 'string', schema?.secret)}`);
    output.writeln(`  ${output.success('+')} ${formatValue(change.newValue, schema?.type || 'string', schema?.secret)}`);
    output.writeln();
  }

  output.writeln(`${diff.changes.length} difference(s) found`);

  return { success: true, data: diff };
}

// Export command definition
export const configCommand: Command = {
  name: 'config',
  description: 'Manage settings and configuration',
  category: 'config',
  aliases: ['cfg', 'settings'],
  options: [
    { name: 'json', description: 'Output in JSON format', type: 'boolean' },
    { name: 'force', description: 'Force operation without validation', type: 'boolean' },
    { name: 'yes', short: 'y', description: 'Confirm without prompting', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'get',
      description: 'Get setting value',
      aliases: ['show', 'view'],
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: getConfigAction,
    },
    {
      name: 'set',
      description: 'Set setting value',
      options: [
        { name: 'force', description: 'Set unknown keys', type: 'boolean' },
      ],
      action: setConfigAction,
    },
    {
      name: 'edit',
      description: 'Interactive settings editor',
      aliases: ['wizard', 'interactive'],
      action: editConfigAction,
    },
    {
      name: 'list',
      description: 'List all settings',
      aliases: ['ls'],
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: listConfigAction,
    },
    {
      name: 'reset',
      description: 'Reset to default settings',
      options: [
        { name: 'yes', short: 'y', description: 'Confirm without prompting', type: 'boolean' },
      ],
      action: resetConfigAction,
    },
    {
      name: 'schema',
      description: 'Show settings schema',
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: schemaConfigAction,
    },
    {
      name: 'import',
      description: 'Import settings from file',
      action: importConfigAction,
    },
    {
      name: 'export',
      description: 'Export settings to file',
      action: exportConfigAction,
    },
    {
      name: 'path',
      description: 'Show settings file path',
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: pathConfigAction,
    },
    {
      name: 'diff',
      description: 'Compare settings with defaults or file',
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      action: diffConfigAction,
    },
  ],
  examples: [
    { command: 'mroute config', description: 'Show settings summary' },
    { command: 'mroute config get general.theme', description: 'Get theme setting' },
    { command: 'mroute config set general.theme dark', description: 'Set theme to dark' },
    { command: 'mroute config edit', description: 'Interactive settings editor' },
    { command: 'mroute config list models', description: 'List model settings' },
    { command: 'mroute config reset --yes', description: 'Reset to defaults' },
    { command: 'mroute config schema', description: 'Show all setting definitions' },
    { command: 'mroute config export settings-backup.json', description: 'Export settings' },
    { command: 'mroute config diff', description: 'Compare with defaults' },
  ],
  action: configAction,
};
