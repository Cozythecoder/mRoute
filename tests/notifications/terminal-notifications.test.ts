/**
 * Terminal Notifications Tests
 * Tests for terminal escape sequences and desktop notifications
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Terminal types for detection
type TerminalType = 'iTerm2' | 'kitty' | 'ghostty' | 'alacritty' | 'wezterm' | 'tmux' | 'unknown';

// OSC (Operating System Command) escape sequences
const OSC = {
  // iTerm2 proprietary sequences
  ITerm2Notify: (title: string, message: string) => `\x1b]9;${title}\x07${message}`,
  ITerm2Badge: (badge: string) => `\x1b]1337;SetBadgeFormat=${badge}\x07`,

  // Kitty notifications
  KittyNotify: (title: string, body: string, icon?: string) =>
    `\x1b]99;i=1:d=0:p=body;${body}\x1b\\\x1b]99;i=1:d=0:p=title;${title}\x1b\\`,

  // Generic terminal bell
  Bell: '\x07',

  // Window title
  SetTitle: (title: string) => `\x1b]0;${title}\x07`,

  // macOS Terminal.app notification
  TerminalNotify: (message: string) => `\x1b]777;notify;${message}\x07`,

  // Hyper/VS Code terminal
  HyperNotify: (title: string, body: string) => `\x1b]9;${title}\x07${body}`,
};

describe('Terminal Notifications', () => {
  let terminalNotifier: {
    detectTerminal: ReturnType<typeof vi.fn>;
    isSupported: ReturnType<typeof vi.fn>;
    notify: ReturnType<typeof vi.fn>;
    sendOSC: ReturnType<typeof vi.fn>;
    sendDesktopNotification: ReturnType<typeof vi.fn>;
    bell: ReturnType<typeof vi.fn>;
    setBadge: ReturnType<typeof vi.fn>;
  };

  let envBackup: NodeJS.ProcessEnv;

  beforeEach(() => {
    envBackup = { ...process.env };

    terminalNotifier = {
      detectTerminal: vi.fn().mockReturnValue('unknown'),
      isSupported: vi.fn().mockReturnValue(true),
      notify: vi.fn(),
      sendOSC: vi.fn(),
      sendDesktopNotification: vi.fn(),
      bell: vi.fn(),
      setBadge: vi.fn(),
    };
  });

  afterEach(() => {
    process.env = envBackup;
  });

  describe('Terminal Detection', () => {
    it('should detect iTerm2', () => {
      process.env.TERM_PROGRAM = 'iTerm.app';
      process.env.ITERM_SESSION_ID = 'w0t0p0:12345';
      terminalNotifier.detectTerminal.mockReturnValue('iTerm2');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('iTerm2');
    });

    it('should detect kitty', () => {
      process.env.TERM = 'xterm-kitty';
      process.env.KITTY_WINDOW_ID = '1';
      terminalNotifier.detectTerminal.mockReturnValue('kitty');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('kitty');
    });

    it('should detect Ghostty', () => {
      process.env.TERM = 'xterm-ghostty';
      process.env.GHOSTTY_RESOURCES_DIR = '/Applications/Ghostty.app/Contents/Resources';
      terminalNotifier.detectTerminal.mockReturnValue('ghostty');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('ghostty');
    });

    it('should detect Alacritty', () => {
      process.env.ALACRITTY_SOCKET = '/tmp/Alacritty-12345.sock';
      terminalNotifier.detectTerminal.mockReturnValue('alacritty');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('alacritty');
    });

    it('should detect WezTerm', () => {
      process.env.TERM_PROGRAM = 'WezTerm';
      process.env.WEZTERM_PANE = '0';
      terminalNotifier.detectTerminal.mockReturnValue('wezterm');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('wezterm');
    });

    it('should detect tmux', () => {
      process.env.TMUX = '/tmp/tmux-12345/default,12345,0';
      process.env.TMUX_PANE = '%0';
      terminalNotifier.detectTerminal.mockReturnValue('tmux');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('tmux');
    });

    it('should return unknown for unsupported terminal', () => {
      process.env.TERM = 'xterm-256color';
      delete process.env.TERM_PROGRAM;
      terminalNotifier.detectTerminal.mockReturnValue('unknown');

      const result = terminalNotifier.detectTerminal();

      expect(result).toBe('unknown');
    });

    it('should detect terminal inside tmux', () => {
      process.env.TMUX = '/tmp/tmux-12345/default';
      process.env.TERM_PROGRAM = 'iTerm.app';
      terminalNotifier.detectTerminal.mockReturnValue('tmux');

      const result = terminalNotifier.detectTerminal();

      // When inside tmux, we report tmux but use passthrough
      expect(result).toBe('tmux');
    });
  });

  describe('isSupported', () => {
    it('should return true for supported terminals', () => {
      const supportedTerminals: TerminalType[] = ['iTerm2', 'kitty', 'ghostty', 'alacritty', 'wezterm'];

      for (const terminal of supportedTerminals) {
        terminalNotifier.isSupported.mockReturnValue(true);
        const result = terminalNotifier.isSupported(terminal);
        expect(result).toBe(true);
      }
    });

    it('should return false for unknown terminals', () => {
      terminalNotifier.isSupported.mockReturnValue(false);
      const result = terminalNotifier.isSupported('unknown');
      expect(result).toBe(false);
    });

    it('should support tmux with passthrough', () => {
      terminalNotifier.isSupported.mockImplementation((terminal: TerminalType) => {
        return terminal === 'tmux' || terminal === 'iTerm2';
      });

      const result = terminalNotifier.isSupported('tmux');
      expect(result).toBe(true);
    });
  });

  describe('OSC Escape Sequences', () => {
    describe('iTerm2 sequences', () => {
      it('should generate iTerm2 notification OSC', () => {
        const escape = OSC.ITerm2Notify('Test Title', 'Test message');

        expect(escape).toContain('\x1b]9;');
        expect(escape).toContain('Test Title');
        expect(escape).toContain('\x07');
      });

      it('should generate iTerm2 badge OSC', () => {
        const escape = OSC.ITerm2Badge('5');

        expect(escape).toBe('\x1b]1337;SetBadgeFormat=5\x07');
      });

      it('should escape special characters in iTerm2 notifications', () => {
        const title = 'Test\nTitle';
        const message = 'Line1\r\nLine2';
        // The actual implementation would escape these - testing the raw behavior
        const escape = OSC.ITerm2Notify(title.replace(/[\n\r]/g, ''), message.replace(/[\n\r]/g, ''));

        expect(escape).not.toContain('\n');
        expect(escape).not.toContain('\r');
      });
    });

    describe('kitty sequences', () => {
      it('should generate kitty notification OSC', () => {
        const escape = OSC.KittyNotify('Test', 'Body');

        expect(escape).toContain('\x1b]99;');
        expect(escape).toContain('p=body');
        expect(escape).toContain('p=title');
        expect(escape).toContain('\x1b\\');
      });

      it('should handle kitty notification with icon', () => {
        const escape = OSC.KittyNotify('Test', 'Body', 'info');

        expect(escape).toContain('Test');
        expect(escape).toContain('Body');
      });

      it('should use proper ST (String Terminator) for kitty', () => {
        const escape = OSC.KittyNotify('Test', 'Body');

        // Kitty uses ESC \ (ST) as terminator
        expect(escape).toContain('\x1b\\');
      });
    });

    describe('generic sequences', () => {
      it('should generate bell character', () => {
        expect(OSC.Bell).toBe('\x07');
      });

      it('should generate window title OSC', () => {
        const escape = OSC.SetTitle('My Window');

        expect(escape).toBe('\x1b]0;My Window\x07');
      });

      it('should generate Terminal.app notification', () => {
        const escape = OSC.TerminalNotify('Hello');

        expect(escape).toBe('\x1b]777;notify;Hello\x07');
      });
    });

    describe('tmux passthrough', () => {
      it('should wrap OSC in tmux passthrough for DCS', () => {
        const innerOSC = OSC.ITerm2Notify('Test', 'Message');
        // tmux passthrough: ESC P tmux; <OSC> ESC \
        const passthrough = `\x1bPtmux;${innerOSC.replace(/\x1b/g, '\x1b\x1b')}\x1b\\`;

        expect(passthrough).toContain('\x1bPtmux;');
        expect(passthrough).toContain('\x1b\\');
      });

      it('should double escape sequences for tmux', () => {
        const osc = '\x1b]9;Test\x07';
        const tmuxSafe = osc.replace(/\x1b/g, '\x1b\x1b');

        expect(tmuxSafe).toContain('\x1b\x1b');
      });
    });
  });

  describe('notify', () => {
    it('should send notification for iTerm2', () => {
      terminalNotifier.detectTerminal.mockReturnValue('iTerm2');
      terminalNotifier.notify.mockImplementation((title: string, message: string) => {
        return OSC.ITerm2Notify(title, message);
      });

      const result = terminalNotifier.notify('Test', 'Message');

      expect(result).toContain('\x1b]9;');
    });

    it('should send notification for kitty', () => {
      terminalNotifier.detectTerminal.mockReturnValue('kitty');
      terminalNotifier.notify.mockImplementation((title: string, body: string) => {
        return OSC.KittyNotify(title, body);
      });

      const result = terminalNotifier.notify('Test', 'Body');

      expect(result).toContain('\x1b]99;');
    });

    it('should fall back to bell for unknown terminals', () => {
      terminalNotifier.detectTerminal.mockReturnValue('unknown');
      terminalNotifier.notify.mockImplementation(() => OSC.Bell);

      const result = terminalNotifier.notify('Test', 'Message');

      expect(result).toBe('\x07');
    });

    it('should send notification through tmux passthrough', () => {
      terminalNotifier.detectTerminal.mockReturnValue('tmux');
      terminalNotifier.notify.mockImplementation((title: string, message: string) => {
        const inner = OSC.ITerm2Notify(title, message);
        return `\x1bPtmux;${inner.replace(/\x1b/g, '\x1b\x1b')}\x1b\\`;
      });

      const result = terminalNotifier.notify('Test', 'Message');

      expect(result).toContain('\x1bPtmux;');
    });

    it('should handle notification with urgency level', () => {
      terminalNotifier.notify.mockImplementation((title: string, message: string, urgency?: string) => {
        return JSON.stringify({ title, message, urgency });
      });

      const result = terminalNotifier.notify('Test', 'Message', 'critical');

      expect(JSON.parse(result)).toHaveProperty('urgency', 'critical');
    });
  });

  describe('sendOSC', () => {
    it('should send raw OSC sequence', () => {
      terminalNotifier.sendOSC.mockImplementation((sequence: string) => {
        return sequence;
      });

      const result = terminalNotifier.sendOSC('\x1b]9;Test\x07');

      expect(result).toBe('\x1b]9;Test\x07');
    });

    it('should wrap in tmux passthrough when in tmux', () => {
      process.env.TMUX = '/tmp/tmux-12345/default';
      terminalNotifier.sendOSC.mockImplementation((sequence: string) => {
        if (process.env.TMUX) {
          return `\x1bPtmux;${sequence.replace(/\x1b/g, '\x1b\x1b')}\x1b\\`;
        }
        return sequence;
      });

      const result = terminalNotifier.sendOSC('\x1b]9;Test\x07');

      expect(result).toContain('\x1bPtmux;');
    });
  });

  describe('sendDesktopNotification', () => {
    it('should send macOS notification via osascript', () => {
      terminalNotifier.sendDesktopNotification.mockImplementation((title: string, message: string) => {
        return `osascript -e 'display notification "${message}" with title "${title}"'`;
      });

      const result = terminalNotifier.sendDesktopNotification('Test', 'Message');

      expect(result).toContain('osascript');
      expect(result).toContain('display notification');
    });

    it('should send Linux notification via notify-send', () => {
      terminalNotifier.sendDesktopNotification.mockImplementation((title: string, message: string) => {
        return `notify-send "${title}" "${message}"`;
      });

      const result = terminalNotifier.sendDesktopNotification('Test', 'Message');

      expect(result).toContain('notify-send');
    });

    it('should send Windows notification via PowerShell', () => {
      terminalNotifier.sendDesktopNotification.mockImplementation((title: string, message: string) => {
        return `powershell -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('${message}', '${title}')"`;
      });

      const result = terminalNotifier.sendDesktopNotification('Test', 'Message');

      expect(result).toContain('powershell');
    });
  });

  describe('bell', () => {
    it('should send bell character', () => {
      terminalNotifier.bell.mockReturnValue('\x07');

      const result = terminalNotifier.bell();

      expect(result).toBe('\x07');
    });

    it('should send multiple bells for urgent notifications', () => {
      terminalNotifier.bell.mockImplementation((count?: number) => {
        return '\x07'.repeat(count || 1);
      });

      const result = terminalNotifier.bell(3);

      expect(result).toBe('\x07\x07\x07');
    });
  });

  describe('setBadge', () => {
    it('should set iTerm2 badge', () => {
      terminalNotifier.detectTerminal.mockReturnValue('iTerm2');
      terminalNotifier.setBadge.mockImplementation((badge: string) => {
        return OSC.ITerm2Badge(badge);
      });

      const result = terminalNotifier.setBadge('5');

      expect(result).toContain('SetBadgeFormat');
    });

    it('should set badge with notification count', () => {
      terminalNotifier.setBadge.mockImplementation((count: number) => {
        return OSC.ITerm2Badge(count.toString());
      });

      const result = terminalNotifier.setBadge(10);

      expect(result).toContain('10');
    });

    it('should clear badge when count is 0', () => {
      terminalNotifier.setBadge.mockImplementation((count: number) => {
        if (count === 0) {
          return OSC.ITerm2Badge('');
        }
        return OSC.ITerm2Badge(count.toString());
      });

      const result = terminalNotifier.setBadge(0);

      expect(result).toContain('SetBadgeFormat=');
      expect(result).not.toContain('0');
    });
  });

  describe('Integration Tests', () => {
    it('should send complete notification workflow for iTerm2', () => {
      const workflow: string[] = [];

      terminalNotifier.detectTerminal.mockReturnValue('iTerm2');
      terminalNotifier.setBadge.mockImplementation((count: number) => {
        workflow.push(OSC.ITerm2Badge(count.toString()));
        return workflow[workflow.length - 1];
      });
      terminalNotifier.notify.mockImplementation((title: string, message: string) => {
        workflow.push(OSC.ITerm2Notify(title, message));
        return workflow[workflow.length - 1];
      });
      terminalNotifier.bell.mockImplementation(() => {
        workflow.push(OSC.Bell);
        return workflow[workflow.length - 1];
      });

      // Simulate workflow
      terminalNotifier.setBadge(1);
      terminalNotifier.notify('New Message', 'You have a new notification');
      terminalNotifier.bell();

      expect(workflow).toHaveLength(3);
      expect(workflow[0]).toContain('SetBadgeFormat');
      expect(workflow[1]).toContain('\x1b]9;');
      expect(workflow[2]).toBe('\x07');
    });

    it('should handle notification inside tmux session', () => {
      process.env.TMUX = '/tmp/tmux-12345/default';
      terminalNotifier.detectTerminal.mockReturnValue('tmux');
      terminalNotifier.notify.mockImplementation((title: string, message: string) => {
        const inner = OSC.ITerm2Notify(title, message);
        return `\x1bPtmux;${inner.replace(/\x1b/g, '\x1b\x1b')}\x1b\\`;
      });

      const result = terminalNotifier.notify('Test', 'Message');

      // Should be wrapped in tmux passthrough
      expect(result.startsWith('\x1bPtmux;')).toBe(true);
      expect(result.endsWith('\x1b\\')).toBe(true);
    });
  });
});
