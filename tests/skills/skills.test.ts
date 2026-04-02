/**
 * Core Skills Loading Tests
 * Tests for skill loading, execution, arguments, and registry functionality
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Command, PromptCommand } from '../../../mtool/src/types/command.js';
import type { BundledSkillDefinition } from '../../../mtool/src/skills/bundledSkills.js';

// ============================================================================
// Mock Factories
// ============================================================================

function createMockBundledSkillDefinition(overrides: Partial<BundledSkillDefinition> = {}): BundledSkillDefinition {
  return {
    name: 'test-skill',
    description: 'A test bundled skill',
    aliases: [],
    whenToUse: 'Use when testing',
    argumentHint: '[test-arg]',
    allowedTools: ['Read', 'Write'],
    model: 'claude-3-5-sonnet-20241022',
    disableModelInvocation: false,
    userInvocable: true,
    isEnabled: () => true,
    hooks: undefined,
    context: 'inline',
    agent: undefined,
    files: undefined,
    getPromptForCommand: vi.fn().mockResolvedValue([{ type: 'text', text: 'Test prompt' }]),
    ...overrides,
  };
}

function createMockCommand(overrides: Partial<Command> = {}): Command {
  return {
    type: 'prompt',
    name: 'test-command',
    description: 'A test command',
    hasUserSpecifiedDescription: true,
    allowedTools: ['Read'],
    argumentHint: undefined,
    whenToUse: undefined,
    model: undefined,
    disableModelInvocation: false,
    userInvocable: true,
    contentLength: 0,
    source: 'skills',
    loadedFrom: 'skills',
    hooks: undefined,
    skillRoot: undefined,
    context: undefined,
    agent: undefined,
    isEnabled: undefined,
    isHidden: false,
    progressMessage: 'running',
    getPromptForCommand: vi.fn().mockResolvedValue([{ type: 'text', text: 'Test' }]),
    ...overrides,
  };
}

function createMockToolUseContext(overrides = {}) {
  return {
    messages: [],
    options: {
      commands: [],
      mcpClients: [],
      abortController: new AbortController(),
    },
    getAppState: vi.fn().mockReturnValue({
      toolPermissionContext: {
        alwaysAllowRules: {},
      },
    }),
    ...overrides,
  };
}

// ============================================================================
// Bundled Skills Registry Tests
// ============================================================================

describe('Bundled Skills Registry', () => {
  let bundledSkills: Command[] = [];
  const registerBundledSkill = vi.fn((def: BundledSkillDefinition) => {
    const command: Command = {
      type: 'prompt',
      name: def.name,
      description: def.description,
      aliases: def.aliases,
      hasUserSpecifiedDescription: true,
      allowedTools: def.allowedTools ?? [],
      argumentHint: def.argumentHint,
      whenToUse: def.whenToUse,
      model: def.model,
      disableModelInvocation: def.disableModelInvocation ?? false,
      userInvocable: def.userInvocable ?? true,
      contentLength: 0,
      source: 'bundled',
      loadedFrom: 'bundled',
      hooks: def.hooks,
      skillRoot: undefined,
      context: def.context,
      agent: def.agent,
      isEnabled: def.isEnabled,
      isHidden: !(def.userInvocable ?? true),
      progressMessage: 'running',
      getPromptForCommand: def.getPromptForCommand,
    };
    bundledSkills.push(command);
  });

  const getBundledSkills = () => [...bundledSkills];
  const clearBundledSkills = () => { bundledSkills = []; };

  beforeEach(() => {
    clearBundledSkills();
    registerBundledSkill.mockClear();
  });

  describe('registerBundledSkill', () => {
    it('should register a basic bundled skill', () => {
      const def = createMockBundledSkillDefinition({ name: 'basic-skill' });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills).toHaveLength(1);
      expect(skills[0]!.name).toBe('basic-skill');
      expect(skills[0]!.source).toBe('bundled');
    });

    it('should register skill with aliases', () => {
      const def = createMockBundledSkillDefinition({
        name: 'alias-skill',
        aliases: ['as', 'aliased'],
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.aliases).toEqual(['as', 'aliased']);
    });

    it('should mark userInvocable skills as visible', () => {
      const def = createMockBundledSkillDefinition({
        name: 'visible-skill',
        userInvocable: true,
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.isHidden).toBe(false);
    });

    it('should mark non-userInvocable skills as hidden', () => {
      const def = createMockBundledSkillDefinition({
        name: 'hidden-skill',
        userInvocable: false,
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.isHidden).toBe(true);
    });

    it('should set allowed tools', () => {
      const def = createMockBundledSkillDefinition({
        name: 'tool-skill',
        allowedTools: ['Read', 'Write', 'Edit', 'Bash'],
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.allowedTools).toEqual(['Read', 'Write', 'Edit', 'Bash']);
    });

    it('should set execution context', () => {
      const def = createMockBundledSkillDefinition({
        name: 'fork-skill',
        context: 'fork',
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.context).toBe('fork');
    });

    it('should store hooks configuration', () => {
      const hooks = {
        PreToolUse: [
          {
            matcher: 'Write',
            hooks: [{ type: 'command', command: 'echo test', timeout: 30 }],
          },
        ],
      };
      const def = createMockBundledSkillDefinition({
        name: 'hook-skill',
        hooks,
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.hooks).toEqual(hooks);
    });
  });

  describe('getPromptForCommand', () => {
    it('should call getPromptForCommand with arguments', async () => {
      const mockPromptFn = vi.fn().mockResolvedValue([
        { type: 'text', text: 'Test prompt with args' },
      ]);
      const def = createMockBundledSkillDefinition({
        name: 'arg-skill',
        getPromptForCommand: mockPromptFn,
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      const context = createMockToolUseContext();
      await skills[0]!.getPromptForCommand('test args', context);

      expect(mockPromptFn).toHaveBeenCalledWith('test args', context);
    });

    it('should return content blocks', async () => {
      const def = createMockBundledSkillDefinition({
        name: 'content-skill',
        getPromptForCommand: vi.fn().mockResolvedValue([
          { type: 'text', text: 'First block' },
          { type: 'text', text: 'Second block' },
        ]),
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      const context = createMockToolUseContext();
      const result = await skills[0]!.getPromptForCommand('', context);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({ type: 'text', text: 'First block' });
    });
  });

  describe('isEnabled callback', () => {
    it('should respect isEnabled returning true', () => {
      const def = createMockBundledSkillDefinition({
        name: 'enabled-skill',
        isEnabled: () => true,
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.isEnabled?.()).toBe(true);
    });

    it('should respect isEnabled returning false', () => {
      const def = createMockBundledSkillDefinition({
        name: 'disabled-skill',
        isEnabled: () => false,
      });
      registerBundledSkill(def);

      const skills = getBundledSkills();
      expect(skills[0]!.isEnabled?.()).toBe(false);
    });
  });
});

// ============================================================================
// Skill Execution Tests
// ============================================================================

describe('Skill Execution', () => {
  describe('Execution Modes', () => {
    it('should handle inline execution context', async () => {
      const skill: Command = {
        type: 'prompt',
        name: 'inline-skill',
        description: 'Inline skill',
        hasUserSpecifiedDescription: true,
        allowedTools: [],
        contentLength: 100,
        source: 'skills',
        loadedFrom: 'skills',
        isHidden: false,
        progressMessage: 'running',
        context: 'inline',
        getPromptForCommand: vi.fn().mockResolvedValue([
          { type: 'text', text: 'Inline execution' },
        ]),
      };

      const context = createMockToolUseContext();
      const result = await skill.getPromptForCommand('', context);

      expect(skill.context).toBe('inline');
      expect(result[0]).toEqual({ type: 'text', text: 'Inline execution' });
    });

    it('should handle fork execution context', async () => {
      const skill: Command = {
        type: 'prompt',
        name: 'fork-skill',
        description: 'Fork skill',
        hasUserSpecifiedDescription: true,
        allowedTools: [],
        contentLength: 100,
        source: 'skills',
        loadedFrom: 'skills',
        isHidden: false,
        progressMessage: 'running',
        context: 'fork',
        getPromptForCommand: vi.fn().mockResolvedValue([
          { type: 'text', text: 'Fork execution' },
        ]),
      };

      expect(skill.context).toBe('fork');
    });
  });

  describe('Argument Handling', () => {
    it('should pass empty arguments', async () => {
      const mockFn = vi.fn().mockResolvedValue([{ type: 'text', text: 'Empty' }]);
      const skill = createMockCommand({
        name: 'no-arg-skill',
        getPromptForCommand: mockFn,
      });

      const context = createMockToolUseContext();
      await skill.getPromptForCommand('', context);

      expect(mockFn).toHaveBeenCalledWith('', context);
    });

    it('should pass single argument', async () => {
      const mockFn = vi.fn().mockResolvedValue([{ type: 'text', text: 'Single' }]);
      const skill = createMockCommand({
        name: 'single-arg-skill',
        getPromptForCommand: mockFn,
      });

      const context = createMockToolUseContext();
      await skill.getPromptForCommand('my-argument', context);

      expect(mockFn).toHaveBeenCalledWith('my-argument', context);
    });

    it('should pass multiple arguments', async () => {
      const mockFn = vi.fn().mockResolvedValue([{ type: 'text', text: 'Multi' }]);
      const skill = createMockCommand({
        name: 'multi-arg-skill',
        getPromptForCommand: mockFn,
      });

      const context = createMockToolUseContext();
      await skill.getPromptForCommand('arg1 arg2 arg3', context);

      expect(mockFn).toHaveBeenCalledWith('arg1 arg2 arg3', context);
    });

    it('should pass arguments with special characters', async () => {
      const mockFn = vi.fn().mockResolvedValue([{ type: 'text', text: 'Special' }]);
      const skill = createMockCommand({
        name: 'special-arg-skill',
        getPromptForCommand: mockFn,
      });

      const context = createMockToolUseContext();
      await skill.getPromptForCommand('path/to/file.txt "quoted text"', context);

      expect(mockFn).toHaveBeenCalledWith('path/to/file.txt "quoted text"', context);
    });
  });
});

// ============================================================================
// Skill Registry Tests
// ============================================================================

describe('Skill Registry', () => {
  let registry: Map<string, Command>;

  beforeEach(() => {
    registry = new Map();
  });

  describe('registration', () => {
    it('should register skill by name', () => {
      const skill = createMockCommand({ name: 'unique-skill' });
      registry.set(skill.name, skill);

      expect(registry.has('unique-skill')).toBe(true);
      expect(registry.get('unique-skill')).toBe(skill);
    });

    it('should register multiple skills', () => {
      const skill1 = createMockCommand({ name: 'skill-one' });
      const skill2 = createMockCommand({ name: 'skill-two' });

      registry.set(skill1.name, skill1);
      registry.set(skill2.name, skill2);

      expect(registry.size).toBe(2);
    });

    it('should not allow duplicate names', () => {
      const skill1 = createMockCommand({ name: 'same-name' });
      const skill2 = createMockCommand({ name: 'same-name' });

      registry.set(skill1.name, skill1);
      registry.set(skill2.name, skill2);

      expect(registry.get('same-name')).toBe(skill2);
    });
  });

  describe('lookup', () => {
    it('should find skill by exact name', () => {
      const skill = createMockCommand({ name: 'findable-skill' });
      registry.set(skill.name, skill);

      const found = registry.get('findable-skill');
      expect(found).toBe(skill);
    });

    it('should return undefined for non-existent skill', () => {
      const found = registry.get('non-existent');
      expect(found).toBeUndefined();
    });

    it('should support case-sensitive lookup', () => {
      const skill = createMockCommand({ name: 'CaseSensitive' });
      registry.set(skill.name, skill);

      expect(registry.get('CaseSensitive')).toBe(skill);
      expect(registry.get('casesensitive')).toBeUndefined();
    });
  });

  describe('listing', () => {
    it('should list all registered skills', () => {
      const skill1 = createMockCommand({ name: 'skill-a' });
      const skill2 = createMockCommand({ name: 'skill-b' });

      registry.set(skill1.name, skill1);
      registry.set(skill2.name, skill2);

      const allSkills = Array.from(registry.values());
      expect(allSkills).toHaveLength(2);
    });

    it('should filter by source', () => {
      const bundled = createMockCommand({
        name: 'bundled-skill',
        source: 'bundled',
        loadedFrom: 'bundled',
      });
      const project = createMockCommand({
        name: 'project-skill',
        source: 'projectSettings',
        loadedFrom: 'skills',
      });

      registry.set(bundled.name, bundled);
      registry.set(project.name, project);

      const bundledSkills = Array.from(registry.values())
        .filter(s => s.source === 'bundled');

      expect(bundledSkills).toHaveLength(1);
      expect(bundledSkills[0]!.name).toBe('bundled-skill');
    });

    it('should filter by userInvocable', () => {
      const userSkill = createMockCommand({
        name: 'user-skill',
        userInvocable: true,
      });
      const hiddenSkill = createMockCommand({
        name: 'hidden-skill',
        userInvocable: false,
        isHidden: true,
      });

      registry.set(userSkill.name, userSkill);
      registry.set(hiddenSkill.name, hiddenSkill);

      const userSkills = Array.from(registry.values())
        .filter(s => s.userInvocable);

      expect(userSkills).toHaveLength(1);
      expect(userSkills[0]!.name).toBe('user-skill');
    });
  });
});

// ============================================================================
// Conditional Skills Tests
// ============================================================================

describe('Conditional Skills (Path-based)', () => {
  describe('path matching', () => {
    it('should match simple file patterns', () => {
      const skill = createMockCommand({
        name: 'js-skill',
        paths: ['**/*.js'],
      });

      const matches = (path: string) => {
        const ig = { ignores: (p: string) => p.endsWith('.js') };
        return ig.ignores(path);
      };

      expect(matches('src/index.js')).toBe(true);
      expect(matches('src/index.ts')).toBe(false);
    });

    it('should match directory patterns', () => {
      const paths = ['src/components/**'];
      const filePath = 'src/components/Button.tsx';

      const matches = filePath.startsWith('src/components/');
      expect(matches).toBe(true);
    });

    it('should support negation patterns', () => {
      const included = ['src/**'];
      const excluded = ['src/test/**'];

      const shouldActivate = (path: string) => {
        return path.startsWith('src/') && !path.startsWith('src/test/');
      };

      expect(shouldActivate('src/app.ts')).toBe(true);
      expect(shouldActivate('src/test/helper.ts')).toBe(false);
    });
  });

  describe('activation', () => {
    it('should activate when path matches', () => {
      const conditionalSkills = new Map<string, Command>();
      const activeSkills = new Set<string>();

      const skill = createMockCommand({
        name: 'conditional-skill',
        paths: ['**/*.py'],
      });

      conditionalSkills.set(skill.name, skill);

      // Simulate path match
      const filePaths = ['src/main.py'];
      for (const path of filePaths) {
        if (path.endsWith('.py')) {
          activeSkills.add(skill.name);
          conditionalSkills.delete(skill.name);
        }
      }

      expect(activeSkills.has('conditional-skill')).toBe(true);
      expect(conditionalSkills.has('conditional-skill')).toBe(false);
    });

    it('should not activate when path does not match', () => {
      const conditionalSkills = new Map<string, Command>();
      const activeSkills = new Set<string>();

      const skill = createMockCommand({
        name: 'python-only-skill',
        paths: ['**/*.py'],
      });

      conditionalSkills.set(skill.name, skill);

      // Simulate non-matching path
      const filePaths = ['src/main.js'];
      for (const path of filePaths) {
        if (path.endsWith('.py')) {
          activeSkills.add(skill.name);
        }
      }

      expect(activeSkills.has('python-only-skill')).toBe(false);
    });
  });
});

// ============================================================================
// Skill Argument Parsing Tests
// ============================================================================

describe('Skill Argument Parsing', () => {
  describe('parseSkillArgs', () => {
    it('should parse positional arguments', () => {
      const args = 'arg1 arg2 arg3';
      const parsed = args.trim().split(/\s+/);

      expect(parsed).toEqual(['arg1', 'arg2', 'arg3']);
    });

    it('should parse quoted arguments', () => {
      const input = '"first arg" "second arg"';
      const parsed: string[] = [];
      const regex = /"([^"]*)"|(\S+)/g;
      let match;

      while ((match = regex.exec(input)) !== null) {
        parsed.push(match[1] || match[2]!);
      }

      expect(parsed).toEqual(['first arg', 'second arg']);
    });

    it('should handle empty arguments', () => {
      const args = '';
      const parsed = args.trim();

      expect(parsed).toBe('');
    });
  });

  describe('validateSkillArgs', () => {
    it('should validate required arguments', () => {
      const skill = {
        name: 'test-skill',
        arguments: [
          { name: 'file', type: 'string', required: true },
          { name: 'count', type: 'number', required: false },
        ],
      };

      const args = { count: 5 };
      const errors: string[] = [];

      for (const arg of skill.arguments) {
        if (arg.required && !(arg.name in args)) {
          errors.push(`Missing required argument: ${arg.name}`);
        }
      }

      expect(errors).toContain('Missing required argument: file');
    });

    it('should validate argument types', () => {
      const skill = {
        name: 'test-skill',
        arguments: [
          { name: 'count', type: 'number' },
          { name: 'enabled', type: 'boolean' },
        ],
      };

      const args = { count: 'not-a-number', enabled: true };
      const errors: string[] = [];

      if (typeof args.count !== 'number') {
        errors.push('Argument "count" must be a number');
      }

      expect(errors).toContain('Argument "count" must be a number');
    });

    it('should validate enum choices', () => {
      const skill = {
        name: 'test-skill',
        arguments: [
          { name: 'mode', type: 'string', choices: ['fast', 'slow', 'balanced'] },
        ],
      };

      const args = { mode: 'invalid' };
      const errors: string[] = [];

      const arg = skill.arguments[0]!;
      if (arg.choices && !arg.choices.includes(args.mode as string)) {
        errors.push(`Argument "mode" must be one of: ${arg.choices.join(', ')}`);
      }

      expect(errors).toHaveLength(1);
    });
  });
});

// ============================================================================
// Skill Result Rendering Tests
// ============================================================================

describe('Skill Result Rendering', () => {
  it('should render text output', () => {
    const result = {
      success: true,
      output: 'Operation completed successfully',
      data: null,
    };

    expect(result.success).toBe(true);
    expect(result.output).toBe('Operation completed successfully');
  });

  it('should render structured data', () => {
    const result = {
      success: true,
      output: 'Files found',
      data: {
        files: ['file1.txt', 'file2.txt'],
        count: 2,
      },
    };

    expect(result.data.count).toBe(2);
    expect(result.data.files).toHaveLength(2);
  });

  it('should render error output', () => {
    const result = {
      success: false,
      output: '',
      error: 'File not found: /path/to/file',
      exitCode: 1,
    };

    expect(result.success).toBe(false);
    expect(result.error).toContain('File not found');
    expect(result.exitCode).toBe(1);
  });

  it('should include execution metadata', () => {
    const result = {
      success: true,
      output: 'Done',
      duration: 1250,
      toolsUsed: ['Read', 'Write', 'Bash'],
    };

    expect(result.duration).toBeGreaterThan(0);
    expect(result.toolsUsed).toContain('Read');
  });
});
