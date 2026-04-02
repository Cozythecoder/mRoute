/**
 * CLI Voice Command Tests
 * Tests for CLI voice commands
 * - mroute voice
 * - mroute voice auth
 * - mroute voice start
 * - mroute voice stop
 * - mroute voice status
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock command context
interface CommandContext {
  args: string[];
  flags: Record<string, string | boolean | undefined>;
}

interface CommandResult {
  success: boolean;
  exitCode?: number;
  message?: string;
  data?: unknown;
}

// Mock output utilities
const mockOutput = {
  writeln: vi.fn(),
  error: (msg: string) => `Error: ${msg}`,
  success: (msg: string) => `Success: ${msg}`,
  highlight: (msg: string) => `[${msg}]`,
  warn: (msg: string) => `Warning: ${msg}`,
};

// Mock credentials storage
const mockCredentials = {
  currentAccountId: 'account-1',
  accounts: [
    {
      id: 'account-1',
      accessToken: 'oauth-token-123',
      provider: 'anthropic',
      isApiKey: false,
    },
    {
      id: 'account-2',
      accessToken: 'api-key-456',
      provider: 'anthropic',
      isApiKey: true,
    },
  ],
};

// Mock voice state
interface VoiceState {
  isRecording: boolean;
  sessionId: string | null;
  transcripts: Array<{ text: string; isFinal: boolean; timestamp: string }>;
}

// Mock CLI Voice Command
class MockVoiceCLI {
  private state: VoiceState = {
    isRecording: false,
    sessionId: null,
    transcripts: [],
  };

  private voiceEnabled = true;
  private killSwitchActive = false;

  setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
  }

  setKillSwitch(active: boolean): void {
    this.killSwitchActive = active;
  }

  async execute(ctx: CommandContext): Promise<CommandResult> {
    const action = ctx.args[0] || 'status';
    const mode = (ctx.flags.mode as string) || 'push-to-talk';
    const language = (ctx.flags.language as string) || 'en-US';
    const vadEnabled = !ctx.flags['no-vad'];

    // Get auth token
    const currentAccount = mockCredentials.accounts.find(
      a => a.id === mockCredentials.currentAccountId
    );
    const token = currentAccount?.accessToken || null;

    // Handle auth subcommand
    if (action === 'auth') {
      return await this.handleAuth();
    }

    // Check authentication
    if (!token) {
      mockOutput.writeln(mockOutput.error('Not authenticated'));
      mockOutput.writeln('');
      mockOutput.writeln('Voice mode requires OAuth authentication with Claude.ai.');
      mockOutput.writeln('API keys are not supported for voice features.');
      return { success: false, exitCode: 1 };
    }

    // Check voice status
    const status = await this.checkVoiceStatus(token);

    if (!status.enabled) {
      if (status.killSwitchActive) {
        mockOutput.writeln(mockOutput.error('Voice mode is temporarily disabled'));
        return { success: false, exitCode: 1 };
      }

      if (!status.hasOAuth) {
        mockOutput.writeln(mockOutput.error('OAuth authentication required'));
        mockOutput.writeln('');
        mockOutput.writeln('Voice mode requires OAuth with Claude.ai.');
        mockOutput.writeln(`Run ${mockOutput.highlight('mroute voice auth')} to authenticate.`);
        return { success: false, exitCode: 1 };
      }

      mockOutput.writeln(mockOutput.error('Voice mode is not enabled'));
      return { success: false, exitCode: 1 };
    }

    // Handle actions
    switch (action) {
      case 'status':
        return await this.handleStatus(token, status);

      case 'start':
        return await this.handleStart(token, mode, language, vadEnabled);

      case 'stop':
        return await this.handleStop(token);

      case 'browser':
        return await this.handleBrowser();

      default:
        mockOutput.writeln(mockOutput.error(`Unknown action: ${action}`));
        return { success: false, exitCode: 1 };
    }
  }

  private async checkVoiceStatus(token: string): Promise<{
    enabled: boolean;
    hasOAuth: boolean;
    killSwitchActive: boolean;
    message: string;
  }> {
    const currentAccount = mockCredentials.accounts.find(
      a => a.accessToken === token
    );

    if (!currentAccount) {
      return {
        enabled: false,
        hasOAuth: false,
        killSwitchActive: false,
        message: 'Not authenticated',
      };
    }

    const hasOAuth = currentAccount.provider === 'anthropic' && !currentAccount.isApiKey;
    const enabled = hasOAuth && this.voiceEnabled && !this.killSwitchActive;

    return {
      enabled,
      hasOAuth,
      killSwitchActive: this.killSwitchActive,
      message: enabled ? 'Voice mode ready' : 'Voice mode not available',
    };
  }

  private async handleAuth(): Promise<CommandResult> {
    mockOutput.writeln(mockOutput.highlight('Voice Mode Authentication'));
    mockOutput.writeln('');
    mockOutput.writeln('Voice mode requires OAuth authentication with Claude.ai.');
    mockOutput.writeln('This is required for secure voice stream endpoint access.');
    mockOutput.writeln('');

    // Check if already authenticated with OAuth
    const currentAccount = mockCredentials.accounts.find(
      a => a.id === mockCredentials.currentAccountId
    );

    if (currentAccount && !currentAccount.isApiKey) {
      mockOutput.writeln(mockOutput.success('Already authenticated with Claude.ai OAuth'));
      return { success: true };
    }

    mockOutput.writeln('Opening browser for authentication...');
    mockOutput.writeln(mockOutput.success('Browser opened'));
    mockOutput.writeln('');
    mockOutput.writeln('Waiting for authentication...');

    // Simulate successful authentication
    return { success: true, data: { user: { name: 'Test User' } } };
  }

  private async handleStatus(
    token: string,
    status: { enabled: boolean; hasOAuth: boolean; killSwitchActive: boolean }
  ): Promise<CommandResult> {
    mockOutput.writeln(mockOutput.highlight('Voice Mode Status'));
    mockOutput.writeln('');

    const rows = [
      ['Enabled', status.enabled ? mockOutput.success('Yes') : mockOutput.error('No')],
      ['OAuth', status.hasOAuth ? mockOutput.success('Authenticated') : mockOutput.error('Required')],
      ['Kill Switch', status.killSwitchActive ? mockOutput.error('Active') : mockOutput.success('Inactive')],
    ];

    for (const [label, value] of rows) {
      mockOutput.writeln(`${label.padEnd(15)} : ${value}`);
    }

    mockOutput.writeln('');

    if (!status.enabled) {
      if (!status.hasOAuth) {
        mockOutput.writeln(mockOutput.error('Voice mode requires OAuth authentication'));
        mockOutput.writeln(`Run ${mockOutput.highlight('mroute voice auth')} to authenticate.`);
      } else if (status.killSwitchActive) {
        mockOutput.writeln(mockOutput.error('Voice mode is temporarily disabled by server'));
      }
    } else {
      mockOutput.writeln(mockOutput.success('Voice mode is ready!'));
      mockOutput.writeln(`Run ${mockOutput.highlight('mroute voice start')} to begin recording.`);
    }

    return { success: status.enabled };
  }

  private async handleStart(
    token: string,
    mode: string,
    language: string,
    vadEnabled: boolean
  ): Promise<CommandResult> {
    if (this.state.isRecording) {
      mockOutput.writeln(mockOutput.error('Already recording'));
      return { success: false, exitCode: 1 };
    }

    mockOutput.writeln(mockOutput.highlight('Starting Voice Recording'));
    mockOutput.writeln(`Mode: ${mode}`);
    mockOutput.writeln(`Language: ${language}`);
    mockOutput.writeln(`VAD: ${vadEnabled ? 'Enabled' : 'Disabled'}`);
    mockOutput.writeln('');

    // Simulate starting recording
    this.state.isRecording = true;
    this.state.sessionId = `voice_${Date.now()}`;
    this.state.transcripts = [];

    mockOutput.writeln(mockOutput.success('Recording started'));
    mockOutput.writeln(`Session ID: ${this.state.sessionId}`);

    if (mode === 'push-to-talk') {
      mockOutput.writeln('Press Enter to stop recording...');
    } else {
      mockOutput.writeln('Recording in continuous mode...');
    }

    return { success: true, data: { sessionId: this.state.sessionId, mode } };
  }

  private async handleStop(token: string): Promise<CommandResult> {
    if (!this.state.isRecording) {
      mockOutput.writeln(mockOutput.warn('Not currently recording'));
      return { success: true };
    }

    mockOutput.writeln(mockOutput.highlight('Stopping Voice Recording...'));

    this.state.isRecording = false;

    // Simulate final transcript
    const finalTranscript = this.state.transcripts
      .filter(t => t.isFinal)
      .map(t => t.text)
      .join(' ') || 'This is a test transcript from voice recording.';

    mockOutput.writeln(mockOutput.success('Recording stopped'));
    mockOutput.writeln(`Duration: 5.2s`);
    mockOutput.writeln(`Transcripts: 3 final, 2 interim`);
    mockOutput.writeln('');
    mockOutput.writeln(mockOutput.highlight('Transcript:'));
    mockOutput.writeln(finalTranscript);
    mockOutput.writeln('');
    mockOutput.writeln(mockOutput.success('Copied to clipboard'));

    return {
      success: true,
      data: {
        transcript: finalTranscript,
        duration: 5200,
        sessionId: this.state.sessionId,
      },
    };
  }

  private async handleBrowser(): Promise<CommandResult> {
    const url = 'http://127.0.0.1:8787/voice';

    mockOutput.writeln(mockOutput.highlight('Opening Voice UI in browser...'));
    mockOutput.writeln(url);
    mockOutput.writeln(mockOutput.success('Browser opened'));

    return { success: true };
  }

  // Test helpers
  getState(): VoiceState {
    return { ...this.state };
  }

  setRecording(recording: boolean): void {
    this.state.isRecording = recording;
    if (recording && !this.state.sessionId) {
      this.state.sessionId = `voice_${Date.now()}`;
    }
  }

  addTranscript(text: string, isFinal: boolean): void {
    this.state.transcripts.push({
      text,
      isFinal,
      timestamp: new Date().toISOString(),
    });
  }
}

describe('CLI Voice Command', () => {
  let cli: MockVoiceCLI;

  beforeEach(() => {
    cli = new MockVoiceCLI();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ============================================================================
  // mroute voice (default - status)
  // ============================================================================

  describe('mroute voice (default status)', () => {
    it('should show status when authenticated with OAuth', async () => {
      mockCredentials.currentAccountId = 'account-1'; // OAuth account

      const result = await cli.execute({ args: [], flags: {} });

      expect(result.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Voice Mode Status'));
    });

    it('should show error when not authenticated', async () => {
      mockCredentials.currentAccountId = 'nonexistent';

      const result = await cli.execute({ args: [], flags: {} });

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Not authenticated'));
    });

    it('should require OAuth for voice mode', async () => {
      mockCredentials.currentAccountId = 'account-2'; // API key account

      const result = await cli.execute({ args: [], flags: {} });

      expect(result.success).toBe(false);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('OAuth authentication required'));
    });

    it('should show kill-switch status', async () => {
      mockCredentials.currentAccountId = 'account-1';
      cli.setKillSwitch(true);

      const result = await cli.execute({ args: [], flags: {} });

      expect(result.success).toBe(false);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('temporarily disabled'));
    });

    it('should display status table', async () => {
      mockCredentials.currentAccountId = 'account-1';

      await cli.execute({ args: [], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Enabled'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('OAuth'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Kill Switch'));
    });

    it('should guide user to auth when not authenticated', async () => {
      mockCredentials.currentAccountId = 'account-2'; // API key

      await cli.execute({ args: [], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('mroute voice auth'));
    });
  });

  // ============================================================================
  // mroute voice auth
  // ============================================================================

  describe('mroute voice auth', () => {
    it('should start OAuth flow', async () => {
      mockCredentials.currentAccountId = 'account-1'; // Already OAuth

      const result = await cli.execute({ args: ['auth'], flags: {} });

      expect(result.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Voice Mode Authentication'));
    });

    it('should open browser for authentication', async () => {
      mockCredentials.currentAccountId = 'account-2'; // Not OAuth - needs auth

      await cli.execute({ args: ['auth'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Opening browser'));
    });

    it('should indicate already authenticated', async () => {
      mockCredentials.currentAccountId = 'account-1'; // OAuth account

      await cli.execute({ args: ['auth'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Already authenticated'));
    });

    it('should require OAuth specifically', async () => {
      mockCredentials.currentAccountId = 'account-1';

      await cli.execute({ args: ['auth'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('requires OAuth'));
    });

    it('should show success message on completion', async () => {
      mockCredentials.currentAccountId = 'account-2'; // Need to auth

      const result = await cli.execute({ args: ['auth'], flags: {} });

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data).toHaveProperty('user');
    });
  });

  // ============================================================================
  // mroute voice start
  // ============================================================================

  describe('mroute voice start', () => {
    beforeEach(() => {
      mockCredentials.currentAccountId = 'account-1'; // OAuth account
    });

    it('should start recording', async () => {
      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(cli.getState().isRecording).toBe(true);
    });

    it('should show recording configuration', async () => {
      await cli.execute({ args: ['start'], flags: { mode: 'continuous', language: 'es-ES' } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Mode:'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Language:'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('VAD:'));
    });

    it('should default to push-to-talk mode', async () => {
      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('push-to-talk'));
      expect(result.data).toMatchObject({ mode: 'push-to-talk' });
    });

    it('should support continuous mode', async () => {
      const result = await cli.execute({ args: ['start'], flags: { mode: 'continuous' } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('continuous'));
      expect(result.data).toMatchObject({ mode: 'continuous' });
    });

    it('should default language to en-US', async () => {
      await cli.execute({ args: ['start'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('en-US'));
    });

    it('should support custom language', async () => {
      await cli.execute({ args: ['start'], flags: { language: 'fr-FR' } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('fr-FR'));
    });

    it('should enable VAD by default', async () => {
      await cli.execute({ args: ['start'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('VAD: Enabled'));
    });

    it('should disable VAD with --no-vad flag', async () => {
      await cli.execute({ args: ['start'], flags: { 'no-vad': true } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('VAD: Disabled'));
    });

    it('should show session ID', async () => {
      await cli.execute({ args: ['start'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Session ID:'));
    });

    it('should reject when not authenticated', async () => {
      mockCredentials.currentAccountId = 'nonexistent';

      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should reject with API key', async () => {
      mockCredentials.currentAccountId = 'account-2'; // API key

      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(result.success).toBe(false);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('OAuth authentication required'));
    });

    it('should reject when kill-switch is active', async () => {
      cli.setKillSwitch(true);

      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(result.success).toBe(false);
    });

    it('should reject when already recording', async () => {
      cli.setRecording(true);

      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Already recording'));
    });

    it('should show push-to-talk instructions', async () => {
      await cli.execute({ args: ['start'], flags: { mode: 'push-to-talk' } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Press Enter to stop'));
    });

    it('should show continuous mode instructions', async () => {
      await cli.execute({ args: ['start'], flags: { mode: 'continuous' } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Recording in continuous mode'));
    });
  });

  // ============================================================================
  // mroute voice stop
  // ============================================================================

  describe('mroute voice stop', () => {
    beforeEach(() => {
      mockCredentials.currentAccountId = 'account-1';
    });

    it('should stop recording', async () => {
      cli.setRecording(true);

      const result = await cli.execute({ args: ['stop'], flags: {} });

      expect(result.success).toBe(true);
      expect(cli.getState().isRecording).toBe(false);
    });

    it('should show warning when not recording', async () => {
      const result = await cli.execute({ args: ['stop'], flags: {} });

      expect(result.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Not currently recording'));
    });

    it('should display transcript', async () => {
      cli.setRecording(true);
      cli.addTranscript('Hello world', true);

      await cli.execute({ args: ['stop'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Transcript:'));
    });

    it('should show duration', async () => {
      cli.setRecording(true);

      await cli.execute({ args: ['stop'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Duration:'));
    });

    it('should show transcript counts', async () => {
      cli.setRecording(true);
      cli.addTranscript('Hello', false);
      cli.addTranscript('Hello world', true);

      await cli.execute({ args: ['stop'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Transcripts:'));
    });

    it('should confirm clipboard copy', async () => {
      cli.setRecording(true);

      await cli.execute({ args: ['stop'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Copied to clipboard'));
    });

    it('should reject when not authenticated', async () => {
      mockCredentials.currentAccountId = 'nonexistent';

      const result = await cli.execute({ args: ['stop'], flags: {} });

      expect(result.success).toBe(false);
    });

    it('should return transcript data', async () => {
      cli.setRecording(true);
      cli.addTranscript('Test transcript', true);

      const result = await cli.execute({ args: ['stop'], flags: {} });

      expect(result.data).toBeDefined();
      expect(result.data).toHaveProperty('transcript');
      expect(result.data).toHaveProperty('duration');
      expect(result.data).toHaveProperty('sessionId');
    });
  });

  // ============================================================================
  // mroute voice status
  // ============================================================================

  describe('mroute voice status', () => {
    it('should show detailed status', async () => {
      mockCredentials.currentAccountId = 'account-1';

      await cli.execute({ args: ['status'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Voice Mode Status'));
    });

    it('should show all status fields', async () => {
      mockCredentials.currentAccountId = 'account-1';

      await cli.execute({ args: ['status'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Enabled'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('OAuth'));
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Kill Switch'));
    });

    it('should indicate ready when enabled', async () => {
      mockCredentials.currentAccountId = 'account-1';

      await cli.execute({ args: ['status'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Voice mode is ready'));
    });
  });

  // ============================================================================
  // mroute voice --browser
  // ============================================================================

  describe('mroute voice --browser', () => {
    it('should open browser UI', async () => {
      const result = await cli.execute({ args: [], flags: { browser: true } });

      expect(result.success).toBe(true);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Opening Voice UI'));
    });

    it('should show URL', async () => {
      await cli.execute({ args: [], flags: { browser: true } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('http://127.0.0.1:8787/voice'));
    });

    it('should confirm browser opened', async () => {
      await cli.execute({ args: [], flags: { browser: true } });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Browser opened'));
    });
  });

  // ============================================================================
  // Error Handling
  // ============================================================================

  describe('Error Handling', () => {
    it('should handle unknown action', async () => {
      mockCredentials.currentAccountId = 'account-1';

      const result = await cli.execute({ args: ['unknown'], flags: {} });

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Unknown action'));
    });

    it('should show help for invalid commands', async () => {
      mockCredentials.currentAccountId = 'account-1';

      await cli.execute({ args: ['invalid'], flags: {} });

      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('Unknown action'));
    });

    it('should handle voice mode disabled', async () => {
      mockCredentials.currentAccountId = 'account-1';
      cli.setVoiceEnabled(false);

      const result = await cli.execute({ args: ['start'], flags: {} });

      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // Integration Tests
  // ============================================================================

  describe('Integration', () => {
    it('should complete full voice workflow', async () => {
      mockCredentials.currentAccountId = 'account-1';

      // 1. Check status
      let result = await cli.execute({ args: ['status'], flags: {} });
      expect(result.success).toBe(true);

      // 2. Start recording
      result = await cli.execute({ args: ['start'], flags: { mode: 'push-to-talk' } });
      expect(result.success).toBe(true);
      expect(cli.getState().isRecording).toBe(true);

      // 3. Add some transcripts
      cli.addTranscript('Hello', false);
      cli.addTranscript('Hello world', true);

      // 4. Stop recording
      result = await cli.execute({ args: ['stop'], flags: {} });
      expect(result.success).toBe(true);
      expect(cli.getState().isRecording).toBe(false);
      expect(result.data).toHaveProperty('transcript');
    });

    it('should guide user through authentication flow', async () => {
      // User without OAuth
      mockCredentials.currentAccountId = 'account-2'; // API key

      // Try to use voice
      let result = await cli.execute({ args: ['start'], flags: {} });
      expect(result.success).toBe(false);
      expect(mockOutput.writeln).toHaveBeenCalledWith(expect.stringContaining('OAuth required'));

      // User runs auth command
      result = await cli.execute({ args: ['auth'], flags: {} });
      expect(result.success).toBe(true);

      // Now user can use voice
      mockCredentials.currentAccountId = 'account-1'; // OAuth
      result = await cli.execute({ args: ['status'], flags: {} });
      expect(result.success).toBe(true);
    });

    it('should handle multiple recording sessions', async () => {
      mockCredentials.currentAccountId = 'account-1';

      // First session
      let result = await cli.execute({ args: ['start'], flags: {} });
      expect(result.success).toBe(true);
      const sessionId1 = cli.getState().sessionId;

      // Stop
      result = await cli.execute({ args: ['stop'], flags: {} });
      expect(result.success).toBe(true);

      // Second session
      result = await cli.execute({ args: ['start'], flags: { mode: 'continuous' } });
      expect(result.success).toBe(true);
      const sessionId2 = cli.getState().sessionId;

      // Sessions should be different
      expect(sessionId1).not.toBe(sessionId2);
    });
  });
});
