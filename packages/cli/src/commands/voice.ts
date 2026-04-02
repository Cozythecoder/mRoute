/**
 * Voice CLI Command
 * Terminal voice mode command with browser integration for OAuth
 * Requires OAuth authentication (API keys not supported)
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { password } from '../prompt.js';
import { AuthManager } from '@mroute/core';

// Voice state
interface VoiceState {
  isRecording: boolean;
  sessionId: string | null;
  transcripts: Array<{
    text: string;
    isFinal: boolean;
    timestamp: string;
  }>;
}

let voiceState: VoiceState = {
  isRecording: false,
  sessionId: null,
  transcripts: [],
};

// API base URL
function getApiBaseUrl(): string {
  return process.env.MROUTE_API_URL || 'http://127.0.0.1:8787';
}

// Get auth token from stored credentials
async function getAuthToken(): Promise<string | null> {
  try {
    const { loadCredentials } = await import('./auth.js');
    const creds = await loadCredentials();
    const currentAccount = creds.accounts.find((a: { id: string; accessToken?: string }) => a.id === creds.currentAccountId);
    return currentAccount?.accessToken || null;
  } catch {
    return null;
  }
}

// Check voice status
async function checkVoiceStatus(token: string): Promise<{
  enabled: boolean;
  hasOAuth: boolean;
  killSwitchActive: boolean;
  message: string;
}> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/voice/status`, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    return {
      enabled: false,
      hasOAuth: false,
      killSwitchActive: false,
      message: error instanceof Error ? error.message : 'Failed to check voice status',
    };
  }
}

/**
 * Voice command - Voice mode control and transcription
 */
export const voiceCommand: Command = {
  name: 'voice',
  description: 'Voice mode - speech-to-text with browser SpeechRecognition',
  category: 'core',
  options: [
    {
      name: 'action',
      description: 'Action to perform (start, stop, status, auth)',
      type: 'string',
      choices: ['start', 'stop', 'status', 'auth'],
    },
    {
      name: 'mode',
      short: 'm',
      description: 'Recording mode: push-to-talk or continuous',
      type: 'string',
      choices: ['push-to-talk', 'continuous'],
      default: 'push-to-talk',
    },
    {
      name: 'language',
      short: 'l',
      description: 'Speech recognition language (e.g., en-US, es-ES)',
      type: 'string',
      default: 'en-US',
    },
    {
      name: 'no-vad',
      description: 'Disable voice activity detection',
      type: 'boolean',
    },
    {
      name: 'browser',
      short: 'b',
      description: 'Open web UI for voice recording',
      type: 'boolean',
    },
  ],
  examples: [
    { command: 'mroute voice', description: 'Check voice status' },
    { command: 'mroute voice start', description: 'Start voice recording' },
    { command: 'mroute voice start --mode continuous', description: 'Start continuous recording' },
    { command: 'mroute voice stop', description: 'Stop voice recording' },
    { command: 'mroute voice --browser', description: 'Open voice UI in browser' },
    { command: 'mroute voice auth', description: 'Authenticate with Claude.ai for voice' },
  ],
  async action(ctx: CommandContext): Promise<CommandResult> {
    const action = ctx.args[0] || (ctx.flags.browser ? 'browser' : 'status');
    const mode = (ctx.flags.mode as string) || 'push-to-talk';
    const language = (ctx.flags.language as string) || 'en-US';
    const vadEnabled = !ctx.flags['no-vad'];

    try {
      // Get auth token
      const token = await getAuthToken();

      // Handle auth subcommand
      if (action === 'auth') {
        return await handleAuth();
      }

      // Check if authenticated
      if (!token) {
        output.writeln(output.error('Not authenticated'));
        output.writeln('');
        output.writeln('Voice mode requires OAuth authentication with Claude.ai.');
        output.writeln('API keys are not supported for voice features.');
        output.writeln('');
        output.writeln('Run one of the following:');
        output.writeln(output.highlight('  mroute voice auth    - Authenticate for voice'));
        output.writeln(output.highlight('  mroute login         - Sign in with OAuth'));
        return { success: false, exitCode: 1 };
      }

      // Check voice status
      const status = await checkVoiceStatus(token);

      if (!status.enabled) {
        if (status.killSwitchActive) {
          output.writeln(output.error('Voice mode is temporarily disabled'));
          output.writeln('Please try again later.');
          return { success: false, exitCode: 1 };
        }

        if (!status.hasOAuth) {
          output.writeln(output.error('OAuth authentication required'));
          output.writeln('');
          output.writeln('Voice mode requires OAuth with Claude.ai.');
          output.writeln('Run ' + output.highlight('mroute voice auth') + ' to authenticate.');
          return { success: false, exitCode: 1 };
        }

        output.writeln(output.error('Voice mode is not enabled'));
        output.writeln(status.message);
        return { success: false, exitCode: 1 };
      }

      // Handle different actions
      switch (action) {
        case 'status':
          return await handleStatus(token, status);

        case 'start':
          return await handleStart(token, mode, language, vadEnabled);

        case 'stop':
          return await handleStop(token);

        case 'browser':
          return await handleBrowser();

        default:
          output.writeln(output.error(`Unknown action: ${action}`));
          output.writeln('Valid actions: start, stop, status, auth');
          return { success: false, exitCode: 1 };
      }
    } catch (error) {
      output.writeln(output.error(`Voice command failed: ${error instanceof Error ? error.message : String(error)}`));
      return { success: false, exitCode: 1 };
    }
  },
};

/**
 * Handle auth subcommand - Authenticate with Claude.ai
 */
async function handleAuth(): Promise<CommandResult> {
  output.writeln(output.highlight('Voice Mode Authentication'));
  output.writeln('');
  output.writeln('Voice mode requires OAuth authentication with Claude.ai.');
  output.writeln('This is required for secure voice stream endpoint access.');
  output.writeln('');

  // Check if already authenticated with OAuth
  const token = await getAuthToken();

  if (token) {
    const status = await checkVoiceStatus(token);
    if (status.hasOAuth) {
      output.writeln(output.success('Already authenticated with Claude.ai OAuth'));
      return { success: true };
    }
  }

  // Initiate OAuth flow
  output.writeln('Opening browser for authentication...');

  try {
    const auth = new AuthManager({
      anthropicClientId: process.env.ANTHROPIC_CLIENT_ID,
      anthropicAuthorizeUrl: 'https://claude.ai/oauth/authorize',
      anthropicTokenUrl: 'https://claude.ai/oauth/token',
      apiKeyEnabled: false, // OAuth only for voice
      deviceTokenEnabled: false,
    });

    const loginResponse = await auth.initiateLogin({
      provider: 'anthropic',
      redirectUri: 'http://localhost:8787/api/auth/callback',
    });

    if (loginResponse.authUrl) {
      // Try to open browser
      try {
        const { default: open } = await import('open');
        await open(loginResponse.authUrl);
        output.writeln(output.success('Browser opened'));
      } catch {
        output.writeln(output.highlight(`Please visit: ${loginResponse.authUrl}`));
      }

      output.writeln('');
      output.writeln('Waiting for authentication...');

      // Wait for user to complete auth and paste code
      const code = await password({ message: 'Paste the authorization code:' });

      if (!code) {
        return { success: false, message: 'Authentication cancelled' };
      }

      const session = await auth.handleOAuthCallback(
        'anthropic',
        { code, state: loginResponse.state },
        'http://localhost:8787/api/auth/callback'
      );

      // Store the session
      const { storeSession } = await import('./auth.js');
      await storeSession(session);

      output.writeln('');
      output.writeln(output.success(`Authenticated as ${session.user.name}`));
      output.writeln('Voice mode is now available!');

      return { success: true, data: { user: session.user } };
    }

    return { success: false, message: 'Failed to initiate authentication' };
  } catch (error) {
    output.writeln(output.error(`Authentication failed: ${error instanceof Error ? error.message : String(error)}`));
    return { success: false, exitCode: 1 };
  }
}

/**
 * Handle status subcommand
 */
async function handleStatus(
  token: string,
  status: { enabled: boolean; hasOAuth: boolean; killSwitchActive: boolean; message: string }
): Promise<CommandResult> {
  output.writeln(output.highlight('Voice Mode Status'));
  output.writeln('');

  // Status table
  const rows: [string, string][] = [
    ['Enabled', status.enabled ? output.success('Yes') : output.error('No')],
    ['OAuth', status.hasOAuth ? output.success('Authenticated') : output.error('Required')],
    ['Kill Switch', status.killSwitchActive ? output.error('Active') : output.success('Inactive')],
  ];

  // Get detailed status from API
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/voice/status`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });

    if (response.ok) {
      const details = await response.json();

      rows.push(['Supported Modes', (details.supportedModes || ['push-to-talk', 'continuous']).join(', ')]);
      rows.push(['VAD', details.features?.vad ? 'Available' : 'Unavailable']);
      rows.push(['Streaming', details.features?.streaming ? 'Available' : 'Unavailable']);
      rows.push(['Waveform', details.features?.waveform ? 'Available' : 'Unavailable']);

      if (details.session) {
        rows.push(['Active Session', details.session.id]);
        rows.push(['Session Status', details.session.status]);
      }
    }
  } catch {
    // Use basic status
  }

  // Print status table
  const maxLabelWidth = Math.max(...rows.map(r => r[0].length));
  for (const [label, value] of rows) {
    output.writeln(`${label.padEnd(maxLabelWidth)} : ${value}`);
  }

  output.writeln('');

  if (!status.enabled) {
    if (!status.hasOAuth) {
      output.writeln(output.error('Voice mode requires OAuth authentication'));
      output.writeln('Run ' + output.highlight('mroute voice auth') + ' to authenticate.');
    } else if (status.killSwitchActive) {
      output.writeln(output.error('Voice mode is temporarily disabled by server'));
    }
  } else {
    output.writeln(output.success('Voice mode is ready!'));
    output.writeln('Run ' + output.highlight('mroute voice start') + ' to begin recording.');
  }

  return { success: status.enabled };
}

/**
 * Handle start subcommand
 */
async function handleStart(
  token: string,
  mode: string,
  language: string,
  vadEnabled: boolean
): Promise<CommandResult> {
  if (voiceState.isRecording) {
    output.writeln(output.error('Already recording'));
    output.writeln('Run ' + output.highlight('mroute voice stop') + ' to stop first.');
    return { success: false, exitCode: 1 };
  }

  output.writeln(output.highlight('Starting Voice Recording'));
  output.writeln(`Mode: ${mode}`);
  output.writeln(`Language: ${language}`);
  output.writeln(`VAD: ${vadEnabled ? 'Enabled' : 'Disabled'}`);
  output.writeln('');

  try {
    // Start recording via API
    const response = await fetch(`${getApiBaseUrl()}/api/voice/start`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mode,
        language,
        vadEnabled,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    const result = await response.json();

    voiceState.isRecording = true;
    voiceState.sessionId = result.sessionId;
    voiceState.transcripts = [];

    output.writeln(output.success('Recording started'));
    output.writeln(`Session ID: ${result.sessionId}`);
    output.writeln('');

    if (mode === 'push-to-talk') {
      output.writeln('Press Enter to stop recording...');
      await waitForEnter();
      return await handleStop(token);
    } else {
      output.writeln('Recording in continuous mode...');
      output.writeln('Press Enter to stop');
      await waitForEnter();
      return await handleStop(token);
    }
  } catch (error) {
    output.writeln(output.error(`Failed to start recording: ${error instanceof Error ? error.message : String(error)}`));
    return { success: false, exitCode: 1 };
  }
}

/**
 * Handle stop subcommand
 */
async function handleStop(token: string): Promise<CommandResult> {
  if (!voiceState.isRecording) {
    output.writeln(output.warning('Not currently recording'));
    return { success: true };
  }

  output.writeln(output.highlight('Stopping Voice Recording...'));

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/voice/stop`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    const result = await response.json();

    voiceState.isRecording = false;

    output.writeln(output.success('Recording stopped'));
    output.writeln(`Duration: ${(result.duration / 1000).toFixed(1)}s`);
    output.writeln(`Transcripts: ${result.finalCount} final, ${result.interimCount} interim`);
    output.writeln('');

    if (result.transcript) {
      output.writeln(output.highlight('Transcript:'));
      output.writeln(result.transcript);
      output.writeln('');

      // Copy to clipboard if available
      try {
        const { exec } = await import('node:child_process');
        const platform = process.platform;

        if (platform === 'darwin') {
          exec(`echo "${result.transcript.replace(/"/g, '\\"')}" | pbcopy`);
          output.writeln(output.success('Copied to clipboard'));
        } else if (platform === 'linux') {
          exec(`echo "${result.transcript.replace(/"/g, '\\"')}" | xclip -selection clipboard`);
          output.writeln(output.success('Copied to clipboard'));
        } else if (platform === 'win32') {
          exec(`echo ${result.transcript.replace(/"/g, '\\"')} | clip`);
          output.writeln(output.success('Copied to clipboard'));
        }
      } catch {
        // Clipboard copy failed, ignore
      }
    }

    return {
      success: true,
      data: {
        transcript: result.transcript,
        duration: result.duration,
        sessionId: result.sessionId,
      },
    };
  } catch (error) {
    output.writeln(output.error(`Failed to stop recording: ${error instanceof Error ? error.message : String(error)}`));
    return { success: false, exitCode: 1 };
  }
}

/**
 * Handle browser subcommand - Open web UI
 */
async function handleBrowser(): Promise<CommandResult> {
  const url = `${getApiBaseUrl()}/voice`;

  output.writeln(output.highlight('Opening Voice UI in browser...'));
  output.writeln(url);

  try {
    const { default: open } = await import('open');
    await open(url);
    output.writeln(output.success('Browser opened'));
  } catch {
    output.writeln(output.highlight(`Please visit: ${url}`));
  }

  return { success: true };
}

/**
 * Wait for user to press Enter
 */
function waitForEnter(): Promise<void> {
  return new Promise((resolve) => {
    process.stdin.once('data', () => resolve());
  });
}

/**
 * Prompt for confirmation
 */
async function confirmPrompt(message: string): Promise<boolean> {
  const readline = await import('node:readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(`${message} (y/n) `, (answer) => {
      rl.close();
      resolve(answer.toLowerCase().startsWith('y'));
    });
  });
}
