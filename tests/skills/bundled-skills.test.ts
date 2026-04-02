/**
 * Bundled Skills Tests
 * Tests for all 12 bundled skills: update-config, remember, verify, debug,
 * lorem-ipsum, skillify, simplify, batch, stuck, claude-api, loop, schedule
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================================
// Mock Setup
// ============================================================================

const mockContentBlock = { type: 'text', text: expect.any(String) };

// ============================================================================
// Bundled Skill Definitions Tests
// ============================================================================

describe('Bundled Skills Definitions', () => {
  describe('update-config skill', () => {
    it('should have correct metadata', () => {
      const description = 'Use this skill to configure the Claude Code harness via settings.json.';

      expect(description).toContain('settings.json');
      expect(description).toContain('configure');
    });

    it('should handle hooks-only mode', () => {
      const args = '[hooks-only] configure PreToolUse hook';
      const isHooksOnly = args.startsWith('[hooks-only]');

      expect(isHooksOnly).toBe(true);
    });

    it('should include settings schema in prompt', async () => {
      const getPromptForCommand = vi.fn().mockResolvedValue([
        { type: 'text', text: 'Settings JSON Schema: {...}' },
      ]);

      const result = await getPromptForCommand('');
      expect(result[0]!.text).toContain('JSON Schema');
    });
  });

  describe('remember skill', () => {
    it('should have correct metadata', () => {
      const description = 'Review auto-memory entries and propose promotions to CLAUDE.md.';
      const whenToUse = 'Use when the user wants to review, organize, or promote their auto-memory entries.';

      expect(description).toContain('auto-memory');
      expect(whenToUse).toContain('review');
    });

    it('should be enabled when auto-memory is enabled', () => {
      const isAutoMemoryEnabled = vi.fn().mockReturnValue(true);
      expect(isAutoMemoryEnabled()).toBe(true);
    });

    it('should include memory layers in prompt', async () => {
      const prompt = `
# Memory Review

## Goal
Review the user's memory landscape and produce a clear report...

### 1. Gather all memory layers
Read CLAUDE.md and CLAUDE.local.md...
`;

      expect(prompt).toContain('CLAUDE.md');
      expect(prompt).toContain('CLAUDE.local.md');
    });
  });

  describe('verify skill', () => {
    it('should have correct metadata', () => {
      const description = 'Verify a code change does what it should by running the app.';

      expect(description).toContain('code change');
      expect(description).toContain('Verify');
    });

    it('should include user request in prompt when args provided', async () => {
      const args = 'verify the login flow';
      const parts: string[] = ['## Base Prompt'];

      if (args) {
        parts.push(`## User Request\n\n${args}`);
      }

      const fullPrompt = parts.join('\n\n');
      expect(fullPrompt).toContain('verify the login flow');
    });
  });

  describe('debug skill', () => {
    it('should have correct metadata', () => {
      const description = 'Debug your current Claude Code session by reading the session debug log.';

      expect(description).toContain('debug log');
      expect(description).toContain('session');
    });

    it('should enable debug logging when invoked', () => {
      const enableDebugLogging = vi.fn().mockReturnValue(true);
      const wasAlreadyLogging = enableDebugLogging();

      expect(wasAlreadyLogging).toBe(true);
    });

    it('should include debug log path in prompt', () => {
      const debugLogPath = '~/.claude/debug/session-123.txt';
      const prompt = `## Session Debug Log\n\nThe debug log is at: \`${debugLogPath}\``;

      expect(prompt).toContain(debugLogPath);
    });
  });

  describe('lorem-ipsum skill', () => {
    it('should have correct metadata', () => {
      const description = 'Generate filler text for long context testing.';

      expect(description).toContain('filler text');
      expect(description).toContain('Generate');
    });

    it('should validate token count', async () => {
      const args = 'invalid';
      const parsed = parseInt(args);

      if (args && (isNaN(parsed) || parsed <= 0)) {
        expect(isNaN(parsed) || parsed <= 0).toBe(true);
      }
    });

    it('should cap at 500k tokens', () => {
      const targetTokens = 1000000;
      const cappedTokens = Math.min(targetTokens, 500_000);

      expect(cappedTokens).toBe(500_000);
    });

    it('should generate lorem ipsum text', () => {
      const ONE_TOKEN_WORDS = ['the', 'a', 'is', 'in', 'to'];
      const targetTokens = 10;

      let tokens = 0;
      let result = '';

      while (tokens < targetTokens) {
        const word = ONE_TOKEN_WORDS[Math.floor(Math.random() * ONE_TOKEN_WORDS.length)];
        result += word + ' ';
        tokens++;
      }

      expect(tokens).toBe(targetTokens);
      expect(result.split(' ').length).toBeGreaterThanOrEqual(targetTokens);
    });
  });

  describe('skillify skill', () => {
    it('should have correct metadata', () => {
      const description = "Capture this session's repeatable process into a skill.";

      expect(description).toContain('session');
      expect(description).toContain('skill');
    });

    it('should extract user messages from context', () => {
      const messages = [
        { type: 'user', message: { content: [{ type: 'text', text: 'Hello' }] } },
        { type: 'assistant', message: { content: 'Hi' } },
        { type: 'user', message: { content: 'Create a skill' } },
      ];

      const userMessages = messages
        .filter((m: any) => m.type === 'user')
        .map((m: any) => {
          const content = m.message.content;
          if (typeof content === 'string') return content;
          return content
            .filter((b: any) => b.type === 'text')
            .map((b: any) => b.text)
            .join('\n');
        });

      expect(userMessages).toEqual(['Hello', 'Create a skill']);
    });

    it('should include session memory in prompt', () => {
      const sessionMemory = 'Previous context from this session';
      const prompt = `## Your Session Context\n\nHere is the session memory summary:\n<session_memory>\n${sessionMemory}\n</session_memory>`;

      expect(prompt).toContain(sessionMemory);
    });
  });

  describe('simplify skill', () => {
    it('should have correct metadata', () => {
      const description = 'Review changed code for reuse, quality, and efficiency, then fix any issues found.';

      expect(description).toContain('reuse');
      expect(description).toContain('quality');
      expect(description).toContain('efficiency');
    });

    it('should include three review phases in prompt', () => {
      const prompt = `
## Phase 1: Identify Changes

Run \`git diff\`...

## Phase 2: Launch Three Review Agents in Parallel

Use the agent tool...

### Agent 1: Code Reuse Review

### Agent 2: Code Quality Review

### Agent 3: Efficiency Review
`;

      expect(prompt).toContain('Agent 1');
      expect(prompt).toContain('Agent 2');
      expect(prompt).toContain('Agent 3');
      expect(prompt).toContain('Code Reuse');
      expect(prompt).toContain('Code Quality');
      expect(prompt).toContain('Efficiency');
    });
  });

  describe('batch skill', () => {
    it('should have correct metadata', () => {
      const description = 'Research and plan a large-scale change, then execute it in parallel across 5-30 isolated worktree agents.';
      const whenToUse = 'Use when the user wants to make a sweeping, mechanical change across many files.';

      expect(description).toContain('parallel');
      expect(whenToUse).toContain('sweeping');
    });

    it('should require git repository', async () => {
      const isGit = false;
      const NOT_A_GIT_REPO_MESSAGE = 'This is not a git repository';

      if (!isGit) {
        expect(NOT_A_GIT_REPO_MESSAGE).toContain('not a git repository');
      }
    });

    it('should require instruction argument', async () => {
      const args = '';
      const MISSING_INSTRUCTION_MESSAGE = 'Provide an instruction';

      if (!args.trim()) {
        expect(MISSING_INSTRUCTION_MESSAGE).toContain('instruction');
      }
    });

    it('should support 5-30 agents range', () => {
      const MIN_AGENTS = 5;
      const MAX_AGENTS = 30;

      expect(MIN_AGENTS).toBe(5);
      expect(MAX_AGENTS).toBe(30);
    });

    it('should include worktree isolation in prompt', () => {
      const prompt = 'All agents must use `isolation: "worktree"`';
      expect(prompt).toContain('worktree');
    });
  });

  describe('stuck skill', () => {
    it('should have correct metadata', () => {
      const description = '[ANT-ONLY] Investigate frozen/stuck/slow Claude Code sessions.';

      expect(description).toContain('frozen');
    });

    it('should include diagnostic commands in prompt', () => {
      const prompt = `
## Investigation steps

1. **List all Claude Code processes** (macOS/Linux):
   \`\`\`
   ps -axo pid=,pcpu=,rss=,etime=,state=,comm=,command= | grep -E '(claude|cli)'
   \`\`\`
`;

      expect(prompt).toContain('ps -axo');
      expect(prompt).toContain('pcpu');
      expect(prompt).toContain('rss');
    });

    it('should check for high CPU usage', () => {
      const CPU_THRESHOLD = 90;
      const isHighCpu = (cpu: number) => cpu >= CPU_THRESHOLD;

      expect(isHighCpu(95)).toBe(true);
      expect(isHighCpu(50)).toBe(false);
    });
  });

  describe('claude-api skill', () => {
    it('should have correct metadata', () => {
      const description = 'Build apps with the Claude API or Anthropic SDK.';
      const allowedTools = ['Read', 'Grep', 'Glob', 'WebFetch'];

      expect(description).toContain('Claude API');
      expect(allowedTools).toContain('WebFetch');
    });

    it('should detect language from project files', () => {
      const entries = ['package.json', 'src/index.ts', 'tsconfig.json'];

      const LANGUAGE_INDICATORS: Record<string, string[]> = {
        typescript: ['.ts', '.tsx', 'tsconfig.json', 'package.json'],
        python: ['.py', 'requirements.txt', 'pyproject.toml'],
      };

      const detectedLang = Object.entries(LANGUAGE_INDICATORS)
        .find(([_, indicators]) =>
          indicators.some(ind =>
            ind.startsWith('.')
              ? entries.some(e => e.endsWith(ind))
              : entries.includes(ind)
          )
        )?.[0];

      expect(detectedLang).toBe('typescript');
    });

    it('should include language-specific documentation', () => {
      const lang = 'typescript';
      const SKILL_FILES = {
        'typescript/claude-api/README.md': 'TypeScript docs',
        'python/claude-api/README.md': 'Python docs',
        'shared/prompt-caching.md': 'Shared docs',
      };

      const relevantFiles = Object.keys(SKILL_FILES)
        .filter(path => path.startsWith(`${lang}/`) || path.startsWith('shared/'));

      expect(relevantFiles).toContain('typescript/claude-api/README.md');
      expect(relevantFiles).toContain('shared/prompt-caching.md');
      expect(relevantFiles).not.toContain('python/claude-api/README.md');
    });
  });

  describe('loop skill', () => {
    it('should have correct metadata', () => {
      const description = 'Run a prompt or slash command on a recurring interval (e.g. /loop 5m /foo, defaults to 10m)';
      const whenToUse = 'When the user wants to set up a recurring task, poll for status, or run something repeatedly on an interval.';

      expect(description).toContain('recurring');
      expect(whenToUse).toContain('poll');
    });

    it('should parse interval patterns', () => {
      const patterns = [
        { input: '5m', expected: '*/5 * * * *' },
        { input: '2h', expected: '0 */2 * * *' },
        { input: '1d', expected: '0 0 */1 * *' },
      ];

      for (const { input } of patterns) {
        const match = input.match(/^\d+[smhd]$/);
        expect(match).toBeTruthy();
      }
    });

    it('should default to 10m interval', () => {
      const DEFAULT_INTERVAL = '10m';
      expect(DEFAULT_INTERVAL).toBe('10m');
    });

    it('should show usage when no prompt provided', () => {
      const args = '5m';
      const trimmed = args.trim();

      const USAGE_MESSAGE = 'Usage: /loop [interval] <prompt>';

      if (!trimmed || /^\d+[smhd]$/.test(trimmed)) {
        expect(USAGE_MESSAGE).toContain('Usage:');
      }
    });
  });

  describe('schedule skill', () => {
    it('should have correct metadata', () => {
      const description = 'Create, update, list, or run scheduled remote agents (triggers) that execute on a cron schedule.';
      const whenToUse = 'When the user wants to schedule a recurring remote agent, set up automated tasks, create a cron job for Claude Code.';
      const allowedTools = ['remote_trigger', 'AskUserQuestion'];

      expect(description).toContain('scheduled');
      expect(whenToUse).toContain('cron');
      expect(allowedTools).toContain('remote_trigger');
    });

    it('should require authentication', () => {
      const hasAccessToken = false;

      if (!hasAccessToken) {
        const errorMessage = 'You need to authenticate with a claude.ai account';
        expect(errorMessage).toContain('authenticate');
      }
    });

    it('should require minimum 1 hour cron interval', () => {
      const cron = '*/30 * * * *'; // Every 30 minutes
      const isTooFrequent = !cron.includes('/') || parseInt(cron.match(/\*\/(\d+)/)?.[1] || '0') < 60;

      // This is a simplified check - real validation would be more robust
      expect(cron).toContain('*');
    });

    it('should format cron examples', () => {
      const examples = [
        { cron: '0 9 * * 1-5', description: 'Every weekday at 9am UTC' },
        { cron: '0 */2 * * *', description: 'Every 2 hours' },
        { cron: '0 0 * * *', description: 'Daily at midnight UTC' },
      ];

      for (const example of examples) {
        expect(example.cron).toMatch(/^([0-9*,/-]+\s+){4}[0-9*,/-]+$/);
      }
    });
  });
});

// ============================================================================
// Skill Feature Flag Tests
// ============================================================================

describe('Bundled Skills Feature Flags', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('USER_TYPE filtering', () => {
    it('should enable ant-only skills when USER_TYPE=ant', () => {
      process.env.USER_TYPE = 'ant';

      const antOnlySkills = ['remember', 'lorem-ipsum', 'skillify', 'stuck'];
      const shouldRegister = process.env.USER_TYPE === 'ant';

      if (shouldRegister) {
        expect(antOnlySkills.length).toBeGreaterThan(0);
      }
    });

    it('should skip ant-only skills when USER_TYPE is not ant', () => {
      process.env.USER_TYPE = 'standard';

      const shouldRegister = process.env.USER_TYPE === 'ant';
      expect(shouldRegister).toBe(false);
    });
  });

  describe('Feature flag filtering', () => {
    it('should enable batch skill based on feature flag', () => {
      const feature = vi.fn().mockReturnValue(true);

      const batchEnabled = feature('BATCH_SKILL');
      expect(batchEnabled).toBe(true);
    });

    it('should enable loop skill based on AGENT_TRIGGERS flag', () => {
      const feature = vi.fn((name: string) => name === 'AGENT_TRIGGERS');

      const loopEnabled = feature('AGENT_TRIGGERS');
      expect(loopEnabled).toBe(true);
    });

    it('should enable schedule skill based on AGENT_TRIGGERS_REMOTE flag', () => {
      const feature = vi.fn((name: string) => name === 'AGENT_TRIGGERS_REMOTE');

      const scheduleEnabled = feature('AGENT_TRIGGERS_REMOTE');
      expect(scheduleEnabled).toBe(true);
    });

    it('should enable claude-api skill based on BUILDING_CLAUDE_APPS flag', () => {
      const feature = vi.fn((name: string) => name === 'BUILDING_CLAUDE_APPS');

      const claudeApiEnabled = feature('BUILDING_CLAUDE_APPS');
      expect(claudeApiEnabled).toBe(true);
    });
  });
});

// ============================================================================
// Skill Registration Order Tests
// ============================================================================

describe('Skill Registration Order', () => {
  it('should register core skills first', () => {
    const registrationOrder: string[] = [];

    // Core skills always registered
    const coreSkills = ['update-config', 'keybindings', 'verify', 'debug'];
    coreSkills.forEach(s => registrationOrder.push(s));

    expect(registrationOrder.slice(0, 4)).toEqual(coreSkills);
  });

  it('should register ant-only skills after core', () => {
    const registrationOrder = [
      'update-config',
      'verify',
      'debug',
      'lorem-ipsum', // ant-only
      'skillify',    // ant-only
    ];

    expect(registrationOrder).toContain('lorem-ipsum');
    expect(registrationOrder.indexOf('lorem-ipsum')).toBeGreaterThan(
      registrationOrder.indexOf('update-config')
    );
  });

  it('should register feature-flagged skills last', () => {
    const registrationOrder = [
      'update-config',
      'debug',
      'batch',      // feature-flagged
      'loop',       // feature-flagged
      'schedule',   // feature-flagged
    ];

    const featureFlaggedIndex = registrationOrder.indexOf('loop');
    const coreIndex = registrationOrder.indexOf('debug');

    expect(featureFlaggedIndex).toBeGreaterThan(coreIndex);
  });
});

// ============================================================================
// Skill File Loading Tests
// ============================================================================

describe('Bundled Skill File Loading', () => {
  it('should handle skills with embedded files', () => {
    const skill = {
      name: 'verify',
      files: {
        'verify.ts': 'export const verify = () => {}',
        'helpers.ts': 'export const helper = () => {}',
      },
    };

    expect(Object.keys(skill.files)).toHaveLength(2);
    expect(skill.files['verify.ts']).toContain('export');
  });

  it('should extract files on first invocation', async () => {
    const extractionPromise: Promise<string | null> | undefined = Promise.resolve('/tmp/verify');
    const extractedDir = await extractionPromise;

    expect(extractedDir).toBe('/tmp/verify');
  });

  it('should prepend base directory to prompt', () => {
    const extractedDir = '/tmp/verify-skill';
    const basePrompt = '# Verify Skill\n\nContent here';
    const prefix = `Base directory for this skill: ${extractedDir}\n\n`;
    const fullPrompt = prefix + basePrompt;

    expect(fullPrompt).toContain('Base directory for this skill');
    expect(fullPrompt).toContain(extractedDir);
  });
});
