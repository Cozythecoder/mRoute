/**
 * Bridge command for Remote Control from claude.ai
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, Spinner } from '../output.js';

export const bridgeCommand: Command = {
  name: 'bridge',
  description: 'Enable remote control from claude.ai',
  category: 'core',
  aliases: ['remote-control', 'rc'],
  options: [
    {
      name: 'machine-name',
      short: 'm',
      description: 'Machine name to display on claude.ai',
      type: 'string',
      default: 'mRoute Terminal',
    },
    {
      name: 'max-sessions',
      description: 'Maximum concurrent sessions',
      type: 'number',
      default: 4,
    },
    {
      name: 'spawn-mode',
      description: 'Session spawn mode: single-session, worktree, same-dir',
      type: 'string',
      default: 'same-dir',
    },
    {
      name: 'api-base-url',
      description: 'API base URL',
      type: 'string',
      default: 'https://api.anthropic.com',
    },
    {
      name: 'sandbox',
      description: 'Enable sandbox mode',
      type: 'boolean',
      default: false,
    },
    {
      name: 'verbose',
      short: 'v',
      description: 'Enable verbose logging',
      type: 'boolean',
      default: false,
    },
    {
      name: 'show-qr',
      description: 'Show QR code for connection',
      type: 'boolean',
      default: true,
    },
    {
      name: 'no-qr',
      description: 'Hide QR code (text-only connection URL)',
      type: 'boolean',
      default: false,
    },
  ],
  examples: [
    {
      command: 'mroute bridge',
      description: 'Start bridge with default settings',
    },
    {
      command: 'mroute bridge --max-sessions 2',
      description: 'Start bridge with 2 session limit',
    },
    {
      command: 'mroute bridge --spawn-mode worktree',
      description: 'Use worktree mode for session isolation',
    },
    {
      command: 'mroute bridge --no-qr',
      description: 'Start bridge without showing QR code',
    },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const machineName = ctx.flags['machine-name'] as string;
    const maxSessions = ctx.flags['max-sessions'] as number;
    const spawnMode = ctx.flags['spawn-mode'] as 'single-session' | 'worktree' | 'same-dir';
    const apiBaseUrl = ctx.flags['api-base-url'] as string;
    const sandbox = ctx.flags['sandbox'] as boolean;
    const verbose = ctx.flags['verbose'] as boolean;
    const showQR = !(ctx.flags['no-qr'] as boolean);

    // Check for auth token
    const accessToken = process.env.CLAUDE_CODE_OAUTH_TOKEN ||
                       process.env.ANTHROPIC_API_KEY;

    if (!accessToken) {
      output.printError('Authentication required');
      output.writeln();
      output.writeln('Set one of these environment variables:');
      output.writeln('  CLAUDE_CODE_OAUTH_TOKEN - OAuth token from claude.ai');
      output.writeln('  ANTHROPIC_API_KEY - API key for authentication');
      return {
        success: false,
        exitCode: 1,
        error: 'AUTH_REQUIRED: Authentication required for Remote Control',
      };
    }

    output.writeln();
    output.writeln(output.bold('Remote Control'));
    output.writeln(output.dim('Enable remote control from claude.ai'));
    output.writeln();

    const spinner = output.createSpinner({ text: 'Initializing bridge...' });
    spinner.start();

    try {
      // Dynamic import to avoid loading bridge module unnecessarily
      const { createBridgeEngine, generateQRCodeText, generateConnectionUrls } = await import('@mroute/core/bridge');

      const engine = await createBridgeEngine(
        {
          machineName,
          maxSessions,
          spawnMode,
          apiBaseUrl,
          sandbox,
          verbose,
        },
        {
          createApiClient: (deps: unknown) => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { createBridgeApiClient } = require('@mroute/core/bridge');
            return createBridgeApiClient(deps);
          },
          createSessionSpawner: () => {
            const { createSessionSpawner } = require('@mroute/core/bridge');
            return createSessionSpawner({
              execPath: process.execPath,
              scriptArgs: process.argv.slice(1, 2),
              env: process.env,
              verbose,
              sandbox,
              onDebug: verbose ? (msg: string) => output.printDebug(msg) : () => {},
            });
          },
          getAccessToken: () => accessToken,
          onAuth401: async () => {
            // Token refresh not implemented in basic version
            return false;
          },
          getTrustedDeviceToken: () => undefined,
          onDebug: verbose ? (msg: string) => output.printDebug(msg) : () => {},
          runnerVersion: 'mroute-cli-0.1.0',
          getGitBranch: async () => {
            try {
              const { execSync } = await import('child_process');
              return execSync('git branch --show-current', { encoding: 'utf-8' }).trim();
            } catch {
              return 'main';
            }
          },
          getGitRepoUrl: async () => {
            try {
              const { execSync } = await import('child_process');
              return execSync('git remote get-url origin', { encoding: 'utf-8' }).trim();
            } catch {
              return null;
            }
          },
        }
      );

      spinner.stop();

      // Start the bridge
      const result = await engine.start();

      if (!result.success) {
        output.printError(result.error || 'Failed to start bridge');
        return {
          success: false,
          exitCode: 1,
          error: result.error || 'Failed to start bridge',
        };
      }

      const status = engine.getStatus();
      const { connectUrl } = generateConnectionUrls(
        status.environmentId || '',
        'https://claude.ai'
      );

      // Display connection info
      output.writeln(output.bold(output.success('Bridge started successfully!')));
      output.writeln();
      output.writeln(`Bridge ID:    ${output.highlight(status.bridgeId)}`);
      output.writeln(`Environment:  ${output.highlight(status.environmentId || 'N/A')}`);
      output.writeln(`Machine:      ${output.highlight(machineName)}`);
      output.writeln(`Max Sessions: ${output.highlight(String(maxSessions))}`);
      output.writeln(`Spawn Mode:   ${output.highlight(spawnMode)}`);
      output.writeln();

      // Show QR code
      if (showQR && connectUrl) {
        output.writeln(output.bold('Connection URL:'));
        output.writeln();
        try {
          const qrText = await generateQRCodeText({ url: connectUrl });
          output.writeln(qrText);
        } catch {
          output.writeln(output.highlight(connectUrl));
        }
        output.writeln();
        output.writeln('Scan with your mobile device or visit the URL to connect.');
        output.writeln();
      } else if (connectUrl) {
        output.writeln(output.bold('Connection URL:'));
        output.writeln(output.highlight(connectUrl));
        output.writeln();
      }

      // Status monitoring
      output.writeln(output.dim('Bridge is running. Press Ctrl+C to stop.'));
      output.writeln();

      // Keep running until interrupted
      let running = true;
      const updateStatus = () => {
        if (!running) return;
        const currentStatus = engine.getStatus();
        output.writeln(
          `Active sessions: ${currentStatus.activeSessions}/${currentStatus.maxSessions} | State: ${currentStatus.state}`
        );
      };

      const statusInterval = setInterval(updateStatus, 10000); // Update every 10s
      updateStatus();

      // Handle shutdown
      const shutdown = async () => {
        running = false;
        clearInterval(statusInterval);
        output.writeln();
        output.writeln(output.dim('Shutting down bridge...'));
        await engine.stop(true);
        output.writeln(output.success('Bridge stopped.'));
        process.exit(0);
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);

      // Keep process alive
      return new Promise((resolve) => {
        const checkInterval = setInterval(() => {
          if (!engine.isActive()) {
            clearInterval(checkInterval);
            resolve({
              success: false,
              exitCode: 1,
              error: 'Bridge stopped unexpectedly',
            });
          }
        }, 1000);
      });
    } catch (error) {
      spinner.stop();
      output.printError(error instanceof Error ? error.message : String(error));
      return {
        success: false,
        exitCode: 1,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },
};

export default bridgeCommand;
