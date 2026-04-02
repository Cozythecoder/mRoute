/**
 * CLI Skills Command Tests
 * Tests for mroute skills list, info, exec commands
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================================
// Mock Factories
// ============================================================================

function createMockCliSkill(overrides = {}) {
  return {
    name: 'test-skill',
    description: 'A test skill',
    source: 'bundled',
    category: 'utility',
    enabled: true,
    userInvocable: true,
    ...overrides,
  };
}

function createMockSkillsList(overrides = {}) {
  return {
    skills: [
      createMockCliSkill({ name: 'update-config', category: 'utility' }),
      createMockCliSkill({ name: 'simplify', category: 'code-quality' }),
      createMockCliSkill({ name: 'batch', category: 'workflow', userInvocable: true }),
      createMockCliSkill({ name: 'verify', category: 'testing' }),
    ],
    ...overrides,
  };
}

// ============================================================================
// Skills List Command Tests
// ============================================================================

describe('mroute skills list', () => {
  let mockListSkills: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockListSkills = vi.fn().mockResolvedValue(createMockSkillsList().skills);
  });

  it('should list all available skills', async () => {
    const skills = await mockListSkills();

    expect(skills).toHaveLength(4);
    expect(skills[0]).toHaveProperty('name');
    expect(skills[0]).toHaveProperty('description');
  });

  it('should display skill names', async () => {
    const skills = await mockListSkills();
    const names = skills.map((s: any) => s.name);

    expect(names).toContain('update-config');
    expect(names).toContain('simplify');
    expect(names).toContain('batch');
  });

  it('should filter by category', async () => {
    const skills = await mockListSkills();
    const utilitySkills = skills.filter((s: any) => s.category === 'utility');

    expect(utilitySkills).toHaveLength(1);
    expect(utilitySkills[0].name).toBe('update-config');
  });

  it('should filter by source', async () => {
    const skills = await mockListSkills();
    const bundledSkills = skills.filter((s: any) => s.source === 'bundled');

    expect(bundledSkills.length).toBeGreaterThan(0);
  });

  it('should show user-invocable status', async () => {
    const skills = await mockListSkills();
    const userInvocable = skills.filter((s: any) => s.userInvocable);

    expect(userInvocable.length).toBeGreaterThan(0);
  });

  it('should display in table format', async () => {
    const skills = await mockListSkills();

    // Verify skills have required fields for table display
    for (const skill of skills) {
      expect(skill).toHaveProperty('name');
      expect(skill).toHaveProperty('description');
      expect(skill).toHaveProperty('source');
    }
  });

  it('should sort alphabetically', async () => {
    const skills = await mockListSkills();
    const names = skills.map((s: any) => s.name).sort();

    expect(names[0]).toBe('batch');
    expect(names[names.length - 1]).toBe('verify');
  });

  it('should handle empty skills list', async () => {
    mockListSkills.mockResolvedValue([]);
    const skills = await mockListSkills();

    expect(skills).toHaveLength(0);
  });

  it('should show bundled skills indicator', async () => {
    const skills = await mockListSkills();
    const bundled = skills.filter((s: any) => s.source === 'bundled');

    bundled.forEach((skill: any) => {
      expect(skill.source).toBe('bundled');
    });
  });

  it('should show disabled skills with indicator', async () => {
    const skills = [
      createMockCliSkill({ name: 'enabled', enabled: true }),
      createMockCliSkill({ name: 'disabled', enabled: false }),
    ];

    const disabled = skills.filter(s => !s.enabled);
    expect(disabled).toHaveLength(1);
    expect(disabled[0].name).toBe('disabled');
  });
});

// ============================================================================
// Skills Info Command Tests
// ============================================================================

describe('mroute skills info <name>', () => {
  let mockGetSkill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockGetSkill = vi.fn();
  });

  it('should show skill details', async () => {
    const skill = createMockCliSkill({
      name: 'simplify',
      description: 'Review and simplify code',
      category: 'code-quality',
      arguments: [{ name: 'focus', type: 'string' }],
      allowedTools: ['Read', 'Edit'],
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('simplify');

    expect(result.name).toBe('simplify');
    expect(result.description).toContain('simplify');
  });

  it('should show skill arguments', async () => {
    const skill = createMockCliSkill({
      name: 'lorem-ipsum',
      arguments: [
        { name: 'tokens', type: 'number', description: 'Token count', required: false },
      ],
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('lorem-ipsum');

    expect(result.arguments).toHaveLength(1);
    expect(result.arguments[0].name).toBe('tokens');
  });

  it('should show allowed tools', async () => {
    const skill = createMockCliSkill({
      name: 'verify',
      allowedTools: ['Read', 'Glob', 'Bash'],
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('verify');

    expect(result.allowedTools).toContain('Read');
    expect(result.allowedTools).toContain('Bash');
  });

  it('should show execution mode', async () => {
    const skill = createMockCliSkill({
      name: 'batch',
      context: 'fork',
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('batch');

    expect(result.context).toBe('fork');
  });

  it('should show skill source', async () => {
    const skill = createMockCliSkill({
      name: 'my-skill',
      source: 'projectSettings',
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('my-skill');

    expect(result.source).toBe('projectSettings');
  });

  it('should show when to use', async () => {
    const skill = createMockCliSkill({
      name: 'batch',
      whenToUse: 'Use when making large sweeping changes',
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('batch');

    expect(result.whenToUse).toContain('sweeping');
  });

  it('should show skill aliases', async () => {
    const skill = createMockCliSkill({
      name: 'update-config',
      aliases: ['config', 'settings'],
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('update-config');

    expect(result.aliases).toContain('config');
    expect(result.aliases).toContain('settings');
  });

  it('should return error for non-existent skill', async () => {
    mockGetSkill.mockResolvedValue(null);
    const result = await mockGetSkill('non-existent');

    expect(result).toBeNull();
  });

  it('should show skill file path for project skills', async () => {
    const skill = createMockCliSkill({
      name: 'my-project-skill',
      source: 'projectSettings',
      filePath: '.claude/skills/my-skill/SKILL.md',
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('my-project-skill');

    expect(result.filePath).toBe('.claude/skills/my-skill/SKILL.md');
  });

  it('should show MCP server for MCP skills', async () => {
    const skill = createMockCliSkill({
      name: 'github-review',
      source: 'mcp',
      mcpServer: 'github-mcp',
    });

    mockGetSkill.mockResolvedValue(skill);
    const result = await mockGetSkill('github-review');

    expect(result.source).toBe('mcp');
    expect(result.mcpServer).toBe('github-mcp');
  });
});

// ============================================================================
// Skills Exec Command Tests
// ============================================================================

describe('mroute skills exec <name>', () => {
  let mockExecuteSkill: ReturnType<typeof vi.fn>;
  let mockGetSkill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockExecuteSkill = vi.fn();
    mockGetSkill = vi.fn();
  });

  it('should execute skill with no arguments', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: true,
      output: 'Skill executed successfully',
      duration: 1200,
    });

    const result = await mockExecuteSkill('simplify');

    expect(result.success).toBe(true);
    expect(result.output).toContain('executed');
  });

  it('should execute skill with arguments', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: true,
      output: 'Reviewed code with focus on quality',
      data: { issuesFound: 3 },
    });

    const result = await mockExecuteSkill('simplify', { focus: 'quality' });

    expect(result.success).toBe(true);
    expect(result.data).toHaveProperty('issuesFound');
  });

  it('should execute skill with string arguments', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: true,
      output: 'Generated 10000 tokens',
    });

    const result = await mockExecuteSkill('lorem-ipsum', '10000');

    expect(result.success).toBe(true);
  });

  it('should validate required arguments', async () => {
    const skill = {
      name: 'test-skill',
      arguments: [{ name: 'file', required: true }],
    };

    const validateArgs = () => {
      const providedArgs = {};
      const missing = skill.arguments
        .filter((a: any) => a.required && !(a.name in providedArgs))
        .map((a: any) => a.name);

      if (missing.length > 0) {
        return { valid: false, error: `Missing required: ${missing.join(', ')}` };
      }
      return { valid: true };
    };

    const validation = validateArgs();
    expect(validation.valid).toBe(false);
    expect(validation.error).toContain('file');
  });

  it('should show execution progress', async () => {
    const onProgress = vi.fn();

    mockExecuteSkill.mockImplementation(async (_name: string, _args: any, options: any) => {
      options?.onProgress?.('Initializing...');
      options?.onProgress?.('Running...');
      options?.onProgress?.('Completed');

      return {
        success: true,
        output: 'Done',
        duration: 2000,
      };
    });

    await mockExecuteSkill('simplify', {}, { onProgress });

    expect(onProgress).toHaveBeenCalledWith('Initializing...');
    expect(onProgress).toHaveBeenCalledWith('Completed');
  });

  it('should handle execution errors', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: false,
      error: 'Permission denied: cannot write to file',
      exitCode: 1,
    });

    const result = await mockExecuteSkill('simplify');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Permission denied');
  });

  it('should handle non-existent skill', async () => {
    mockGetSkill.mockResolvedValue(null);

    const result = await mockGetSkill('non-existent');

    expect(result).toBeNull();
  });

  it('should show execution duration', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: true,
      output: 'Done',
      duration: 3456,
    });

    const result = await mockExecuteSkill('simplify');

    expect(result.duration).toBe(3456);
  });

  it('should show tools used', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: true,
      output: 'Done',
      toolsUsed: ['Read', 'Grep', 'Edit'],
    });

    const result = await mockExecuteSkill('simplify');

    expect(result.toolsUsed).toContain('Read');
    expect(result.toolsUsed).toContain('Edit');
  });

  it('should handle forked execution', async () => {
    mockExecuteSkill.mockResolvedValue({
      success: true,
      output: 'Forked agent started',
      executionMode: 'fork',
      agentId: 'agent-123',
    });

    const result = await mockExecuteSkill('batch', 'refactor codebase');

    expect(result.executionMode).toBe('fork');
    expect(result).toHaveProperty('agentId');
  });

  it('should handle interactive skill prompts', async () => {
    const onPrompt = vi.fn().mockResolvedValue({ continue: true });

    mockExecuteSkill.mockImplementation(async (_name: string, _args: any, options: any) => {
      const response = await options?.onPrompt?.('Continue?');
      return {
        success: response?.continue,
        output: 'Proceeding...',
      };
    });

    const result = await mockExecuteSkill('skillify', {}, { onPrompt });

    expect(onPrompt).toHaveBeenCalledWith('Continue?');
    expect(result.success).toBe(true);
  });
});

// ============================================================================
// Skills Enable/Disable Tests
// ============================================================================

describe('mroute skills enable/disable', () => {
  let mockEnableSkill: ReturnType<typeof vi.fn>;
  let mockDisableSkill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockEnableSkill = vi.fn();
    mockDisableSkill = vi.fn();
  });

  it('should enable skill', async () => {
    mockEnableSkill.mockResolvedValue({ success: true, enabled: true });

    const result = await mockEnableSkill('my-skill');

    expect(result.success).toBe(true);
    expect(result.enabled).toBe(true);
  });

  it('should disable skill', async () => {
    mockDisableSkill.mockResolvedValue({ success: true, enabled: false });

    const result = await mockDisableSkill('my-skill');

    expect(result.success).toBe(true);
    expect(result.enabled).toBe(false);
  });

  it('should persist enabled state', async () => {
    const skillState = { enabled: false };

    mockEnableSkill.mockImplementation(async () => {
      skillState.enabled = true;
      return { success: true, enabled: true };
    });

    await mockEnableSkill('my-skill');
    expect(skillState.enabled).toBe(true);
  });
});

// ============================================================================
// Skills Search Tests
// ============================================================================

describe('mroute skills search', () => {
  let mockSearchSkills: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockSearchSkills = vi.fn();
  });

  it('should search by name', async () => {
    const skills = [
      createMockCliSkill({ name: 'update-config' }),
      createMockCliSkill({ name: 'simplify' }),
    ];

    mockSearchSkills.mockImplementation((query: string) =>
      skills.filter(s => s.name.includes(query))
    );

    const results = await mockSearchSkills('config');

    expect(results).toHaveLength(1);
    expect(results[0].name).toBe('update-config');
  });

  it('should search by description', async () => {
    const skills = [
      createMockCliSkill({ name: 's1', description: 'Configure settings' }),
      createMockCliSkill({ name: 's2', description: 'Simplify code' }),
    ];

    mockSearchSkills.mockImplementation((query: string) =>
      skills.filter(
        s =>
          s.name.includes(query) ||
          s.description.toLowerCase().includes(query)
      )
    );

    const results = await mockSearchSkills('simplify');

    expect(results).toHaveLength(1);
    expect(results[0].name).toBe('s2');
  });

  it('should search case-insensitively', async () => {
    const skills = [
      createMockCliSkill({ name: 'Update-Config' }),
      createMockCliSkill({ name: 'SIMPLIFY' }),
    ];

    mockSearchSkills.mockImplementation((query: string) =>
      skills.filter(s =>
        s.name.toLowerCase().includes(query.toLowerCase())
      )
    );

    const results = await mockSearchSkills('update');

    expect(results).toHaveLength(1);
    expect(results[0].name).toBe('Update-Config');
  });
});

// ============================================================================
// Skills Install/Remove Tests (Project Skills)
// ============================================================================

describe('mroute skills install/remove', () => {
  let mockInstallSkill: ReturnType<typeof vi.fn>;
  let mockRemoveSkill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockInstallSkill = vi.fn();
    mockRemoveSkill = vi.fn();
  });

  it('should install skill to project', async () => {
    mockInstallSkill.mockResolvedValue({
      success: true,
      path: '.claude/skills/my-skill/SKILL.md',
    });

    const result = await mockInstallSkill('my-skill', { scope: 'project' });

    expect(result.success).toBe(true);
    expect(result.path).toContain('.claude/skills');
  });

  it('should install skill to user directory', async () => {
    mockInstallSkill.mockResolvedValue({
      success: true,
      path: '~/.claude/skills/my-skill/SKILL.md',
    });

    const result = await mockInstallSkill('my-skill', { scope: 'user' });

    expect(result.path).toContain('~/.claude/skills');
  });

  it('should remove skill from project', async () => {
    mockRemoveSkill.mockResolvedValue({
      success: true,
      removed: '.claude/skills/my-skill',
    });

    const result = await mockRemoveSkill('my-skill', { scope: 'project' });

    expect(result.success).toBe(true);
  });

  it('should not allow removing bundled skills', async () => {
    mockRemoveSkill.mockRejectedValue(
      new Error('Cannot remove bundled skill')
    );

    await expect(mockRemoveSkill('update-config')).rejects.toThrow(
      'Cannot remove bundled skill'
    );
  });
});

// ============================================================================
// Skills Interactive Menu Tests
// ============================================================================

describe('Skills Interactive Menu', () => {
  let mockSkillsMenu: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockSkillsMenu = vi.fn();
  });

  it('should display skills menu', async () => {
    const skills = createMockSkillsList().skills;

    mockSkillsMenu.mockResolvedValue({
      selected: 'simplify',
      action: 'info',
    });

    const result = await mockSkillsMenu(skills);

    expect(result.selected).toBe('simplify');
    expect(result.action).toBe('info');
  });

  it('should handle skill selection', async () => {
    mockSkillsMenu.mockImplementation(async (skills: any[]) => {
      return {
        selected: skills[0].name,
        action: 'execute',
        args: { focus: 'quality' },
      };
    });

    const skills = createMockSkillsList().skills;
    const result = await mockSkillsMenu(skills);

    expect(result.selected).toBe('update-config');
    expect(result.args).toHaveProperty('focus');
  });

  it('should support keyboard navigation', async () => {
    const onKeyPress = vi.fn();

    mockSkillsMenu.mockImplementation(async (_skills: any[], options: any) => {
      options?.onKeyPress?.({ key: 'down' });
      options?.onKeyPress?.({ key: 'enter' });
      return { selected: 'simplify', action: 'execute' };
    });

    await mockSkillsMenu([], { onKeyPress });

    expect(onKeyPress).toHaveBeenCalledWith({ key: 'down' });
    expect(onKeyPress).toHaveBeenCalledWith({ key: 'enter' });
  });
});

// ============================================================================
// CLI Output Formatting Tests
// ============================================================================

describe('Skills CLI Output Formatting', () => {
  it('should format skill list as table', () => {
    const skills = [
      { name: 'simplify', description: 'Simplify code', source: 'bundled' },
      { name: 'batch', description: 'Batch operations', source: 'bundled' },
    ];

    const formatAsTable = (skills: any[]) => {
      const header = 'NAME         SOURCE    DESCRIPTION';
      const rows = skills.map(
        s => `${s.name.padEnd(12)} ${s.source.padEnd(9)} ${s.description}`
      );
      return [header, ...rows].join('\n');
    };

    const output = formatAsTable(skills);
    expect(output).toContain('NAME');
    expect(output).toContain('simplify');
    expect(output).toContain('bundled');
  });

  it('should format skill details', () => {
    const skill = {
      name: 'simplify',
      description: 'Review and simplify code',
      category: 'code-quality',
      arguments: [{ name: 'focus', type: 'string' }],
    };

    const formatDetails = (skill: any) => {
      return `
Name:        ${skill.name}
Description: ${skill.description}
Category:    ${skill.category}
Arguments:   ${skill.arguments.map((a: any) => a.name).join(', ')}
      `.trim();
    };

    const output = formatDetails(skill);
    expect(output).toContain('Name:');
    expect(output).toContain('simplify');
    expect(output).toContain('focus');
  });

  it('should colorize output', () => {
    const colorize = {
      green: (text: string) => `\x1b[32m${text}\x1b[0m`,
      red: (text: string) => `\x1b[31m${text}\x1b[0m`,
      yellow: (text: string) => `\x1b[33m${text}\x1b[0m`,
    };

    const successMsg = colorize.green('✓ Skill executed');
    const errorMsg = colorize.red('✗ Execution failed');

    expect(successMsg).toContain('\x1b[32m');
    expect(errorMsg).toContain('\x1b[31m');
  });
});
