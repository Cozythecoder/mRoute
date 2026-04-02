/**
 * Auth CLI Commands
 * Terminal authentication commands for mRoute CLI
 * Supports login, logout, status, token management, and account switching
 */

import { homedir } from 'node:os';
import { join } from 'node:path';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { password } from '../prompt.js';
import { AuthManager, type AuthSession, type StoredCredentials, type StoredAccount, type AuthProvider } from '@mroute/core';

// Config paths
const MROUTE_DIR = join(homedir(), '.mroute');
const AUTH_FILE = join(MROUTE_DIR, 'auth.json');

// Auth manager singleton
let authManager: AuthManager | undefined;

async function getAuthManager(): Promise<AuthManager> {
  if (!authManager) {
    authManager = new AuthManager({
      anthropicClientId: process.env.ANTHROPIC_CLIENT_ID,
      ssoEnabled: process.env.SSO_ENABLED === 'true',
      apiKeyEnabled: true,
      deviceTokenEnabled: true,
    });
  }
  return authManager;
}

// Load stored credentials
export async function loadCredentials(): Promise<StoredCredentials> {
  try {
    const data = await readFile(AUTH_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return { accounts: [] };
  }
}

// Save credentials
export async function saveCredentials(creds: StoredCredentials): Promise<void> {
  await mkdir(MROUTE_DIR, { recursive: true });
  await writeFile(AUTH_FILE, JSON.stringify(creds, null, 2), { mode: 0o600 });
}

// Get current account
async function getCurrentAccount(): Promise<StoredAccount | undefined> {
  const creds = await loadCredentials();
  if (!creds.currentAccountId) return undefined;
  return creds.accounts.find(a => a.id === creds.currentAccountId);
}

// Store session to credentials
export async function storeSession(session: AuthSession): Promise<void> {
  const creds = await loadCredentials();

  // Check if account already exists
  const existingIndex = creds.accounts.findIndex(a => a.id === session.userId);
  const account: StoredAccount = {
    id: session.userId,
    provider: session.provider,
    email: session.user.email,
    name: session.user.name,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresAt: session.expiresAt.toISOString(),
    isPrimary: existingIndex === -1 && creds.accounts.length === 0,
  };

  if (existingIndex >= 0) {
    creds.accounts[existingIndex] = account;
  } else {
    creds.accounts.push(account);
  }

  creds.currentAccountId = account.id;
  await saveCredentials(creds);
}

// Remove account from credentials
async function removeAccount(accountId: string): Promise<void> {
  const creds = await loadCredentials();
  creds.accounts = creds.accounts.filter(a => a.id !== accountId);

  if (creds.currentAccountId === accountId) {
    creds.currentAccountId = creds.accounts[0]?.id;
  }

  await saveCredentials(creds);
}

/**
 * Login command - Authenticate with various methods
 */
export const loginCommand: Command = {
  name: 'login',
  description: 'Sign in to mRoute',
  category: 'config',
  options: [
    {
      name: 'method',
      short: 'm',
      description: 'Authentication method (oauth, apikey, device)',
      type: 'string',
      choices: ['oauth', 'apikey', 'device'],
    },
    {
      name: 'apikey',
      short: 'k',
      description: 'Anthropic API key (for apikey method)',
      type: 'string',
    },
    {
      name: 'sso',
      description: 'Use SSO login',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute login', description: 'Sign in interactively' },
    { command: 'mroute login --method apikey --apikey sk-ant-...', description: 'Sign in with API key' },
    { command: 'mroute login --sso', description: 'Sign in with SSO' },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const method = ctx.flags.method as string | undefined;
    const apiKeyFlag = ctx.flags.apikey as string | undefined;
    const useSso = ctx.flags.sso === true;

    // Check if already logged in
    const currentAccount = await getCurrentAccount();
    if (currentAccount) {
      output.writeln(output.highlight(`Already signed in as ${currentAccount.name} (${currentAccount.email})`));
      const switchAccount = await confirmPrompt('Do you want to switch accounts?');
      if (!switchAccount) {
        return { success: true, message: 'Already authenticated' };
      }
    }

    try {
      const auth = await getAuthManager();

      // Determine login method
      let loginMethod: AuthProvider = 'anthropic';
      if (useSso) loginMethod = 'sso';
      else if (method === 'apikey') loginMethod = 'api_key';
      else if (method === 'device') loginMethod = 'device_token';

      // Handle OAuth login
      if (loginMethod === 'anthropic' || loginMethod === 'sso') {
        output.writeln('Opening browser for authentication...');

        const loginResponse = await auth.initiateLogin({
          provider: loginMethod,
          redirectUri: 'http://localhost:8787/api/auth/callback',
        });

        if (loginResponse.authUrl) {
          // Open browser (would use open package in real implementation)
          output.writeln(output.highlight(`Please visit: ${loginResponse.authUrl}`));
          output.writeln('Waiting for authentication...');

          // For CLI, we'd typically poll or have a local server to handle callback
          // For now, ask user to paste the code
          const code = await password({ message: 'Paste the authorization code:' });

          const session = await auth.handleOAuthCallback(
            loginMethod,
            { code, state: loginResponse.state },
            'http://localhost:8787/api/auth/callback'
          );

          await storeSession(session);

          output.writeln(output.success(`Successfully signed in as ${session.user.name}`));
          return { success: true, data: { user: session.user } };
        }
      }

      // Handle API key login
      if (loginMethod === 'api_key') {
        let apiKey = apiKeyFlag;
        if (!apiKey) {
          apiKey = await password({ message: 'Enter your Anthropic API key:' });
        }

        if (!apiKey?.startsWith('sk-ant-')) {
          return {
            success: false,
            message: 'Invalid API key format. Must start with "sk-ant-"',
            exitCode: 1,
          };
        }

        const session = await auth.loginWithApiKey(apiKey);
        await storeSession(session);

        output.writeln(output.success(`Successfully signed in as ${session.user.name}`));
        return { success: true, data: { user: session.user } };
      }

      // Handle device token login
      if (loginMethod === 'device_token') {
        const deviceToken = await password({ message: 'Enter your device token:' });

        if (!deviceToken) {
          return {
            success: false,
            message: 'Device token is required',
            exitCode: 1,
          };
        }

        const session = await auth.loginWithDeviceToken(deviceToken);
        await storeSession(session);

        output.writeln(output.success(`Successfully signed in as ${session.user.name}`));
        return { success: true, data: { user: session.user } };
      }

      return { success: false, message: 'Unknown login method', exitCode: 1 };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Authentication failed',
        exitCode: 1,
      };
    }
  },
};

/**
 * Logout command - Sign out
 */
export const logoutCommand: Command = {
  name: 'logout',
  description: 'Sign out of mRoute',
  category: 'config',
  options: [
    {
      name: 'all',
      description: 'Sign out of all devices',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute logout', description: 'Sign out current device' },
    { command: 'mroute logout --all', description: 'Sign out all devices' },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const allDevices = ctx.flags.all === true;

    try {
      const creds = await loadCredentials();
      const currentAccount = await getCurrentAccount();

      if (!currentAccount) {
        output.writeln(output.warning('Not signed in'));
        return { success: true };
      }

      // Call API to revoke session
      try {
        await fetch('http://localhost:8787/api/auth/logout', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${currentAccount.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ allDevices }),
        });
      } catch {
        // Ignore API errors - still clear local credentials
      }

      // Remove account from local storage
      if (allDevices) {
        await removeAccount(currentAccount.id);
        output.writeln(output.success('Signed out of all devices'));
      } else {
        // Just switch to no current account
        creds.currentAccountId = undefined;
        await saveCredentials(creds);
        output.writeln(output.success('Signed out'));
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Logout failed',
        exitCode: 1,
      };
    }
  },
};

/**
 * Status command - Check authentication status
 */
export const authStatusCommand: Command = {
  name: 'status',
  description: 'Check authentication status',
  category: 'config',
  subcommands: [
    {
      name: 'auth',
      description: 'Show detailed auth information',
      async action(): Promise<CommandResult> {
        try {
          const creds = await loadCredentials();
          const currentAccount = await getCurrentAccount();

          if (!currentAccount) {
            output.writeln(output.warning('Not signed in'));
            output.writeln();
            output.writeln('Sign in with:');
            output.writeln('  mroute login');
            return { success: true };
          }

          output.writeln(output.bold('Authentication Status'));
          output.writeln();

          // User info
          output.writeln(output.highlight('User:'));
          output.writeln(`  Name:  ${currentAccount.name}`);
          output.writeln(`  Email: ${currentAccount.email}`);
          output.writeln(`  Provider: ${currentAccount.provider}`);
          output.writeln();

          // Session info
          output.writeln(output.highlight('Session:'));
          const expiresAt = new Date(currentAccount.expiresAt);
          const isExpired = expiresAt < new Date();
          output.writeln(`  Expires: ${expiresAt.toLocaleString()} ${isExpired ? '(EXPIRED)' : ''}`);
          output.writeln(`  Token: ${currentAccount.accessToken.slice(0, 12)}...`);
          output.writeln();

          // All accounts
          if (creds.accounts.length > 1) {
            output.writeln(output.highlight('All Accounts:'));
            for (const account of creds.accounts) {
              const isCurrent = account.id === creds.currentAccountId;
              const marker = isCurrent ? '* ' : '  ';
              output.writeln(`${marker}${account.name} (${account.provider})${account.isPrimary ? ' [primary]' : ''}`);
            }
            output.writeln();
            output.writeln('* = current account');
          }

          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to get status',
            exitCode: 1,
          };
        }
      },
    },
  ],
  async action(): Promise<CommandResult> {
    try {
      const currentAccount = await getCurrentAccount();

      if (!currentAccount) {
        output.writeln(output.warning('Not signed in'));
        return { success: true };
      }

      const expiresAt = new Date(currentAccount.expiresAt);
      const isExpired = expiresAt < new Date();

      output.writeln(`Signed in as ${output.highlight(currentAccount.name)} (${currentAccount.email})`);
      output.writeln(`Provider: ${currentAccount.provider}`);
      output.writeln(`Session expires: ${expiresAt.toLocaleString()} ${isExpired ? output.error('(EXPIRED)') : ''}`);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to get status',
        exitCode: 1,
      };
    }
  },
};

/**
 * Account command - Manage accounts
 */
export const accountCommand: Command = {
  name: 'account',
  description: 'Manage authentication accounts',
  category: 'config',
  options: [
    {
      name: 'switch',
      description: 'Switch to account ID',
      type: 'string',
    },
    {
      name: 'list',
      description: 'List all accounts',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute account --list', description: 'List all accounts' },
    { command: 'mroute account --switch <account-id>', description: 'Switch to account' },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const switchId = ctx.flags.switch as string | undefined;
    const listFlag = ctx.flags.list === true;

    try {
      const creds = await loadCredentials();

      if (listFlag || ctx.args.length === 0) {
        // List accounts
        if (creds.accounts.length === 0) {
          output.writeln(output.warning('No accounts configured'));
          return { success: true };
        }

        output.writeln(output.bold('Accounts:'));
        output.writeln();

        for (const account of creds.accounts) {
          const isCurrent = account.id === creds.currentAccountId;
          const marker = isCurrent ? '>' : ' ';
          output.writeln(`${marker} ${account.name}`);
          output.writeln(`  ID: ${account.id}`);
          output.writeln(`  Email: ${account.email}`);
          output.writeln(`  Provider: ${account.provider}`);
          output.writeln(`  Primary: ${account.isPrimary ? 'Yes' : 'No'}`);
          output.writeln();
        }

        return { success: true };
      }

      if (switchId) {
        // Switch account
        const account = creds.accounts.find(a => a.id === switchId);
        if (!account) {
          return {
            success: false,
            message: `Account not found: ${switchId}`,
            exitCode: 1,
          };
        }

        creds.currentAccountId = switchId;
        await saveCredentials(creds);

        output.writeln(output.success(`Switched to account: ${account.name}`));
        return { success: true };
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Account operation failed',
        exitCode: 1,
      };
    }
  },
};

/**
 * API key command - Manage API keys
 */
export const apiKeyCommand: Command = {
  name: 'apikey',
  description: 'Manage API keys',
  category: 'config',
  subcommands: [
    {
      name: 'list',
      description: 'List API keys',
      async action(): Promise<CommandResult> {
        const currentAccount = await getCurrentAccount();
        if (!currentAccount) {
          return { success: false, message: 'Not signed in', exitCode: 1 };
        }

        try {
          const response = await fetch('http://localhost:8787/api/auth/apikeys', {
            headers: { 'Authorization': `Bearer ${currentAccount.accessToken}` },
          });

          if (!response.ok) throw new Error('Failed to fetch API keys');

          const data = await response.json();

          if (data.keys.length === 0) {
            output.writeln('No API keys found');
            return { success: true };
          }

          output.writeln(output.bold('API Keys:'));
          output.writeln();

          for (const key of data.keys) {
            output.writeln(`${key.name}`);
            output.writeln(`  Prefix: ${key.prefix}`);
            output.writeln(`  Created: ${new Date(key.createdAt).toLocaleDateString()}`);
            if (key.lastUsedAt) {
              output.writeln(`  Last used: ${new Date(key.lastUsedAt).toLocaleDateString()}`);
            }
            output.writeln();
          }

          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to list API keys',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'create',
      description: 'Create a new API key',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const currentAccount = await getCurrentAccount();
        if (!currentAccount) {
          return { success: false, message: 'Not signed in', exitCode: 1 };
        }

        const name = ctx.args[0];
        if (!name) {
          return { success: false, message: 'API key name required', exitCode: 1 };
        }

        try {
          const response = await fetch('http://localhost:8787/api/auth/apikey', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${currentAccount.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name, permissions: ['chat', 'models:read'] }),
          });

          if (!response.ok) throw new Error('Failed to create API key');

          const data = await response.json();

          output.writeln(output.success('API key created:'));
          output.writeln();
          output.writeln(output.highlight(data.key));
          output.writeln();
          output.writeln(output.warning('Copy this key now - it will not be shown again!'));

          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to create API key',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'revoke',
      description: 'Revoke an API key',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const currentAccount = await getCurrentAccount();
        if (!currentAccount) {
          return { success: false, message: 'Not signed in', exitCode: 1 };
        }

        const keyId = ctx.args[0];
        if (!keyId) {
          return { success: false, message: 'API key ID required', exitCode: 1 };
        }

        try {
          const response = await fetch(`http://localhost:8787/api/auth/apikeys/${keyId}/revoke`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${currentAccount.accessToken}` },
          });

          if (!response.ok) throw new Error('Failed to revoke API key');

          output.writeln(output.success('API key revoked'));
          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to revoke API key',
            exitCode: 1,
          };
        }
      },
    },
  ],
  async action(): Promise<CommandResult> {
    output.writeln('Usage: mroute apikey <command>');
    output.writeln();
    output.writeln('Commands:');
    output.writeln('  list    List all API keys');
    output.writeln('  create  Create a new API key');
    output.writeln('  revoke  Revoke an API key');
    return { success: true };
  },
};

/**
 * Device command - Manage trusted devices
 */
export const deviceCommand: Command = {
  name: 'device',
  description: 'Manage trusted devices',
  category: 'config',
  subcommands: [
    {
      name: 'list',
      description: 'List trusted devices',
      async action(): Promise<CommandResult> {
        const currentAccount = await getCurrentAccount();
        if (!currentAccount) {
          return { success: false, message: 'Not signed in', exitCode: 1 };
        }

        try {
          const response = await fetch('http://localhost:8787/api/auth/devices', {
            headers: { 'Authorization': `Bearer ${currentAccount.accessToken}` },
          });

          if (!response.ok) throw new Error('Failed to fetch devices');

          const data = await response.json();

          if (data.devices.length === 0) {
            output.writeln('No trusted devices');
            return { success: true };
          }

          output.writeln(output.bold('Trusted Devices:'));
          output.writeln();

          for (const device of data.devices) {
            output.writeln(`${device.name}`);
            output.writeln(`  ID: ${device.deviceId}`);
            output.writeln(`  Added: ${new Date(device.createdAt).toLocaleDateString()}`);
            if (device.lastUsedAt) {
              output.writeln(`  Last active: ${new Date(device.lastUsedAt).toLocaleDateString()}`);
            }
            if (device.expiresAt) {
              output.writeln(`  Expires: ${new Date(device.expiresAt).toLocaleDateString()}`);
            }
            output.writeln();
          }

          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to list devices',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'add',
      description: 'Add a trusted device',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const currentAccount = await getCurrentAccount();
        if (!currentAccount) {
          return { success: false, message: 'Not signed in', exitCode: 1 };
        }

        const name = ctx.args[0] || 'CLI Device';

        try {
          const response = await fetch('http://localhost:8787/api/auth/device', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${currentAccount.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name }),
          });

          if (!response.ok) throw new Error('Failed to create device token');

          const data = await response.json();

          output.writeln(output.success('Device token created:'));
          output.writeln();
          output.writeln(output.highlight(data.token));
          output.writeln();
          output.writeln(output.warning('Copy this token now - it will not be shown again!'));

          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to create device token',
            exitCode: 1,
          };
        }
      },
    },
    {
      name: 'remove',
      description: 'Remove a trusted device',
      async action(ctx: CommandContext): Promise<CommandResult> {
        const currentAccount = await getCurrentAccount();
        if (!currentAccount) {
          return { success: false, message: 'Not signed in', exitCode: 1 };
        }

        const deviceId = ctx.args[0];
        if (!deviceId) {
          return { success: false, message: 'Device ID required', exitCode: 1 };
        }

        try {
          const response = await fetch(`http://localhost:8787/api/auth/devices/${deviceId}/revoke`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${currentAccount.accessToken}` },
          });

          if (!response.ok) throw new Error('Failed to remove device');

          output.writeln(output.success('Device removed'));
          return { success: true };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to remove device',
            exitCode: 1,
          };
        }
      },
    },
  ],
  async action(): Promise<CommandResult> {
    output.writeln('Usage: mroute device <command>');
    output.writeln();
    output.writeln('Commands:');
    output.writeln('  list    List all trusted devices');
    output.writeln('  add     Add a new trusted device');
    output.writeln('  remove  Remove a trusted device');
    return { success: true };
  },
};

// Helper function for confirmation prompts
async function confirmPrompt(message: string): Promise<boolean> {
  // Simple implementation - in real CLI would use proper prompt
  // For now, assume true for non-interactive environments
  return true;
}
