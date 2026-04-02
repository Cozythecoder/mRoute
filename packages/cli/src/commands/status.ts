/**
 * mRoute CLI - Status Command
 * Show system status
 */

import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';

async function statusAction(ctx: CommandContext): Promise<CommandResult> {
  const status = {
    initialized: false,
    version: '0.1.0',
    nodeVersion: process.version,
    platform: process.platform,
    providers: [] as string[],
    hooks: false,
    intelligence: false,
    memory: false,
    workflows: 0,
    authenticated: false,
    user: null as { name: string; email: string } | null,
  };

  // Check initialization
  try {
    await readdir(join(ctx.cwd, '.mroute'));
    status.initialized = true;
  } catch {
    // Not initialized
  }

  // Check hooks
  try {
    await readdir(join(ctx.cwd, '.mroute', 'hooks'));
    status.hooks = true;
  } catch {
    // No hooks
  }

  // Check memory
  try {
    await readdir(join(ctx.cwd, '.mroute', 'memory'));
    status.memory = true;
  } catch {
    // No memory
  }

  // Count workflows
  try {
    const files = await readdir(join(ctx.cwd, '.mroute', 'workflows'));
    status.workflows = files.filter(f => f.endsWith('.json')).length;
  } catch {
    // No workflows
  }

  // Check intelligence
  if (status.hooks) {
    try {
      const config = await import(join(ctx.cwd, '.mroute', 'hooks', 'config.json'), { assert: { type: 'json' } });
      status.intelligence = config.default?.intelligence?.enabled ?? false;
    } catch {
      // Can't load config
    }
  }

  // Check authentication
  try {
    const authFile = join(homedir(), '.mroute', 'auth.json');
    const authData = await readFile(authFile, 'utf-8');
    const auth = JSON.parse(authData);
    if (auth.currentAccountId && auth.accounts.length > 0) {
      const currentAccount = auth.accounts.find((a: { id: string }) => a.id === auth.currentAccountId);
      if (currentAccount) {
        status.authenticated = true;
        status.user = {
          name: currentAccount.name,
          email: currentAccount.email,
        };
      }
    }
  } catch {
    // Not authenticated
  }

  if (ctx.flags.json) {
    return { success: true, data: status };
  }

  output.writeln(output.bold('mRoute Status'));
  output.writeln();

  const statusLines = [
    `Version: ${output.highlight(status.version)}`,
    `Initialized: ${status.initialized ? output.success('yes') : output.warning('no')}`,
    `Node.js: ${output.dim(status.nodeVersion)}`,
    `Platform: ${output.dim(status.platform)}`,
  ];

  output.printBox(statusLines.join('\n'), 'System');
  output.writeln();

  const featureLines = [
    `Hooks: ${status.hooks ? output.success('enabled') : output.dim('disabled')}`,
    `Intelligence: ${status.intelligence ? output.success('enabled') : output.dim('disabled')}`,
    `Memory: ${status.memory ? output.success('enabled') : output.dim('disabled')}`,
    `Workflows: ${output.highlight(String(status.workflows))}`,
    `Authenticated: ${status.authenticated ? output.success(status.user?.name || 'yes') : output.warning('no')}`,
  ];

  output.printBox(featureLines.join('\n'), 'Features');
  output.writeln();

  if (!status.initialized) {
    output.printWarning('Not initialized');
    output.printInfo('Run mroute init --wizard to get started');
  }

  if (!status.authenticated) {
    output.printWarning('Not authenticated');
    output.printInfo('Run mroute login to sign in');
  }

  return { success: true, data: status };
}

// Auth status subcommand
async function authStatusAction(): Promise<CommandResult> {
  const authFile = join(homedir(), '.mroute', 'auth.json');

  try {
    const authData = await readFile(authFile, 'utf-8');
    const auth = JSON.parse(authData);

    if (!auth.currentAccountId || auth.accounts.length === 0) {
      output.writeln(output.warning('Not signed in'));
      output.writeln();
      output.writeln('Sign in with:');
      output.writeln('  mroute login');
      return { success: true };
    }

    const currentAccount = auth.accounts.find((a: { id: string }) => a.id === auth.currentAccountId);
    if (!currentAccount) {
      output.writeln(output.warning('Current account not found'));
      return { success: true };
    }

    const expiresAt = new Date(currentAccount.expiresAt);
    const isExpired = expiresAt < new Date();

    output.writeln(output.bold('Authentication Status'));
    output.writeln();
    output.writeln(`User: ${output.highlight(currentAccount.name)} (${currentAccount.email})`);
    output.writeln(`Provider: ${currentAccount.provider}`);
    output.writeln(`Session expires: ${expiresAt.toLocaleString()} ${isExpired ? output.error('(EXPIRED)') : ''}`);
    output.writeln(`Token: ${currentAccount.accessToken.slice(0, 12)}...`);

    if (auth.accounts.length > 1) {
      output.writeln();
      output.writeln(output.bold('All Accounts:'));
      for (const account of auth.accounts) {
        const isCurrent = account.id === auth.currentAccountId;
        const marker = isCurrent ? '> ' : '  ';
        output.writeln(`${marker}${account.name} (${account.provider})${account.isPrimary ? ' [primary]' : ''}`);
      }
    }

    return { success: true };
  } catch (error) {
    output.writeln(output.warning('Not signed in'));
    output.writeln();
    output.writeln('Sign in with:');
    output.writeln('  mroute login');
    return { success: true };
  }
}

export const statusCommand: Command = {
  name: 'status',
  description: 'Show system status',
  category: 'utility',
  aliases: ['st'],
  options: [
    { name: 'json', description: 'Output in JSON', type: 'boolean' },
    { name: 'watch', short: 'w', description: 'Watch mode', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'auth',
      description: 'Show authentication status',
      action: authStatusAction,
    },
  ],
  examples: [
    { command: 'mroute status', description: 'Show status' },
    { command: 'mroute status --json', description: 'JSON output' },
    { command: 'mroute status auth', description: 'Show auth status' },
  ],
  action: statusAction,
};
