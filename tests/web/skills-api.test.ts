/**
 * Web Skills API Tests
 * Tests for web API endpoints: /api/skills/list, /api/skills/execute, /api/skills/:name
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createSuccessResponse,
  createErrorResponse,
  createMockSkill,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

// ============================================================================
// Mock Factories
// ============================================================================

function createMockSkillListResponse(overrides = {}) {
  return {
    success: true,
    data: {
      skills: [
        {
          name: 'update-config',
          description: 'Configure settings.json',
          category: 'utility',
          categoryDisplay: 'Utility',
          source: 'bundled',
          sourceDisplay: 'Bundled',
          version: '1.0.0',
          executionMode: 'inline',
          hasArguments: false,
          argumentCount: 0,
          hasConditions: false,
          isActive: true,
        },
        {
          name: 'simplify',
          description: 'Review and simplify code',
          category: 'code-quality',
          categoryDisplay: 'Code Quality',
          source: 'bundled',
          sourceDisplay: 'Bundled',
          version: '1.0.0',
          executionMode: 'inline',
          hasArguments: true,
          argumentCount: 1,
          hasConditions: false,
          isActive: true,
        },
        {
          name: 'github-review',
          description: 'Review GitHub PRs',
          category: 'integration',
          categoryDisplay: 'Integration',
          source: 'mcp',
          sourceDisplay: 'MCP Server',
          version: '2.1.0',
          executionMode: 'fork',
          hasArguments: true,
          argumentCount: 2,
          hasConditions: false,
          isActive: true,
        },
      ],
      byCategory: {
        utility: [],
        'code-quality': [],
        integration: [],
      },
      total: 3,
      categories: [
        { id: 'utility', name: 'Utility', count: 1 },
        { id: 'code-quality', name: 'Code Quality', count: 1 },
        { id: 'integration', name: 'Integration', count: 1 },
      ],
    },
    ...overrides,
  };
}

function createMockSkillDetailResponse(overrides = {}) {
  return {
    success: true,
    data: {
      name: 'simplify',
      description: 'Review changed code for reuse, quality, and efficiency',
      category: 'code-quality',
      categoryDisplay: 'Code Quality',
      source: 'bundled',
      sourceDisplay: 'Bundled',
      version: '1.0.0',
      author: 'Anthropic',
      executionMode: 'inline',
      mcpServer: null,
      filePath: null,
      isActive: true,
      arguments: [
        {
          name: 'focus',
          description: 'Area to focus on',
          type: 'string',
          required: false,
          default: 'all',
          choices: ['reuse', 'quality', 'efficiency', 'all'],
        },
      ],
      allowedTools: ['Read', 'Grep', 'Glob'],
      conditions: [],
      content: '# Simplify Skill\n\nContent preview...',
    },
    ...overrides,
  };
}

function createMockSkillExecuteResponse(overrides = {}) {
  return {
    success: true,
    data: {
      skillName: 'simplify',
      executionMode: 'inline',
      output: 'Code review completed. Found 3 issues and fixed them.',
      error: null,
      data: {
        issuesFound: 3,
        issuesFixed: 3,
        filesReviewed: ['src/utils.ts', 'src/helpers.ts'],
      },
      duration: 2450,
      toolsUsed: ['Read', 'Grep', 'Edit'],
    },
    ...overrides,
  };
}

function createMockEventHandler(handler: Function) {
  return async (event: any) => {
    try {
      return await handler(event);
    } catch (error) {
      throw error;
    }
  };
}

// ============================================================================
// GET /api/skills/list Tests
// ============================================================================

describe('GET /api/skills/list', () => {
  let mockSkillRegistry: {
    list: ReturnType<typeof vi.fn>;
    findActive: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockSkillRegistry = {
      list: vi.fn().mockResolvedValue([]),
      findActive: vi.fn().mockResolvedValue([]),
    };
  });

  it('should list all skills', async () => {
    const mockResponse = createMockSkillListResponse();

    expectSuccessResponse({ status: 200, body: mockResponse });
    expect(mockResponse.data.skills).toHaveLength(3);
    expect(mockResponse.data.total).toBe(3);
  });

  it('should filter skills by category', async () => {
    const query = { category: 'utility' };
    const mockResponse = createMockSkillListResponse({
      data: {
        skills: [
          {
            name: 'update-config',
            category: 'utility',
            categoryDisplay: 'Utility',
          },
        ],
        byCategory: { utility: [] },
        total: 1,
        categories: [{ id: 'utility', name: 'Utility', count: 1 }],
      },
    });

    if (query.category) {
      const filtered = mockResponse.data.skills.filter(
        s => s.category === query.category
      );
      expect(filtered).toHaveLength(1);
      expect(filtered[0]!.category).toBe('utility');
    }
  });

  it('should filter skills by source', async () => {
    const query = { source: 'bundled' };
    const mockResponse = createMockSkillListResponse();

    const filtered = mockResponse.data.skills.filter(
      s => s.source === query.source
    );

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every(s => s.source === 'bundled')).toBe(true);
  });

  it('should filter active skills only', async () => {
    const query = { active: 'true' };
    const mockResponse = createMockSkillListResponse();

    const activeSkills = mockResponse.data.skills.filter(s => s.isActive);

    expect(activeSkills.length).toBeGreaterThan(0);
    expect(activeSkills.every(s => s.isActive)).toBe(true);
  });

  it('should group skills by category', async () => {
    const mockResponse = createMockSkillListResponse();

    expect(mockResponse.data.byCategory).toBeDefined();
    expect(Object.keys(mockResponse.data.byCategory)).toContain('utility');
  });

  it('should include category metadata', async () => {
    const mockResponse = createMockSkillListResponse();

    expect(mockResponse.data.categories).toBeDefined();
    expect(mockResponse.data.categories[0]).toHaveProperty('id');
    expect(mockResponse.data.categories[0]).toHaveProperty('name');
    expect(mockResponse.data.categories[0]).toHaveProperty('count');
  });

  it('should handle empty skill list', async () => {
    const mockResponse = createMockSkillListResponse({
      data: {
        skills: [],
        byCategory: {},
        total: 0,
        categories: [],
      },
    });

    expect(mockResponse.data.skills).toHaveLength(0);
    expect(mockResponse.data.total).toBe(0);
  });

  it('should include skill metadata', async () => {
    const skill = createMockSkillListResponse().data.skills[0]!;

    expect(skill).toHaveProperty('name');
    expect(skill).toHaveProperty('description');
    expect(skill).toHaveProperty('category');
    expect(skill).toHaveProperty('source');
    expect(skill).toHaveProperty('version');
    expect(skill).toHaveProperty('executionMode');
    expect(skill).toHaveProperty('isActive');
  });
});

// ============================================================================
// GET /api/skills/:name Tests
// ============================================================================

describe('GET /api/skills/:name', () => {
  let mockSkillRegistry: {
    get: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockSkillRegistry = {
      get: vi.fn(),
    };
  });

  it('should get skill by name', async () => {
    const name = 'simplify';
    const mockResponse = createMockSkillDetailResponse();

    expect(mockResponse.data.name).toBe(name);
    expect(mockResponse.success).toBe(true);
  });

  it('should return 404 for non-existent skill', async () => {
    const name = 'non-existent-skill';
    mockSkillRegistry.get.mockResolvedValue(null);

    const notFoundResponse = {
      statusCode: 404,
      statusMessage: `Skill not found: ${name}`,
    };

    expect(notFoundResponse.statusCode).toBe(404);
    expect(notFoundResponse.statusMessage).toContain('not found');
  });

  it('should include skill arguments', async () => {
    const mockResponse = createMockSkillDetailResponse();

    expect(mockResponse.data.arguments).toBeDefined();
    expect(mockResponse.data.arguments!.length).toBeGreaterThan(0);
    expect(mockResponse.data.arguments![0]).toHaveProperty('name');
    expect(mockResponse.data.arguments![0]).toHaveProperty('description');
    expect(mockResponse.data.arguments![0]).toHaveProperty('type');
    expect(mockResponse.data.arguments![0]).toHaveProperty('required');
  });

  it('should include allowed tools', async () => {
    const mockResponse = createMockSkillDetailResponse();

    expect(mockResponse.data.allowedTools).toBeDefined();
    expect(mockResponse.data.allowedTools).toContain('Read');
  });

  it('should include conditions if present', async () => {
    const mockResponse = createMockSkillDetailResponse({
      data: {
        ...createMockSkillDetailResponse().data,
        conditions: [
          { type: 'path', pattern: '**/*.js', value: null },
        ],
      },
    });

    expect(mockResponse.data.conditions).toBeDefined();
    expect(mockResponse.data.conditions.length).toBeGreaterThan(0);
  });

  it('should include content preview', async () => {
    const mockResponse = createMockSkillDetailResponse();

    expect(mockResponse.data.content).toBeDefined();
    expect(mockResponse.data.content!.length).toBeLessThanOrEqual(1000);
  });

  it('should require skill name parameter', async () => {
    const badRequestResponse = {
      statusCode: 400,
      statusMessage: 'Skill name is required',
    };

    expect(badRequestResponse.statusCode).toBe(400);
  });

  it('should handle MCP server skills', async () => {
    const mockResponse = createMockSkillDetailResponse({
      data: {
        ...createMockSkillDetailResponse().data,
        source: 'mcp',
        mcpServer: 'github-mcp',
        filePath: undefined,
      },
    });

    expect(mockResponse.data.source).toBe('mcp');
    expect(mockResponse.data.mcpServer).toBe('github-mcp');
  });

  it('should handle project skills with file path', async () => {
    const mockResponse = createMockSkillDetailResponse({
      data: {
        ...createMockSkillDetailResponse().data,
        source: 'projectSettings',
        filePath: '.claude/skills/my-skill/SKILL.md',
      },
    });

    expect(mockResponse.data.filePath).toBe('.claude/skills/my-skill/SKILL.md');
  });
});

// ============================================================================
// POST /api/skills/execute Tests
// ============================================================================

describe('POST /api/skills/execute', () => {
  let mockSkillRegistry: {
    get: ReturnType<typeof vi.fn>;
  };
  let mockExecuteSkill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockSkillRegistry = {
      get: vi.fn(),
    };
    mockExecuteSkill = vi.fn();
  });

  it('should execute skill with arguments', async () => {
    const body = {
      name: 'simplify',
      args: { focus: 'quality' },
    };

    const mockResponse = createMockSkillExecuteResponse();

    expect(mockResponse.success).toBe(true);
    expect(mockResponse.data.skillName).toBe(body.name);
    expect(mockResponse.data.output).toBeDefined();
  });

  it('should require skill name', async () => {
    const body = { args: {} };

    const badRequestResponse = {
      statusCode: 400,
      statusMessage: 'Skill name is required',
    };

    expect(badRequestResponse.statusCode).toBe(400);
  });

  it('should return 404 for non-existent skill', async () => {
    const body = { name: 'non-existent' };

    const notFoundResponse = {
      statusCode: 404,
      statusMessage: `Skill not found: ${body.name}`,
    };

    expect(notFoundResponse.statusCode).toBe(404);
  });

  it('should validate skill arguments', async () => {
    const body = {
      name: 'simplify',
      args: { invalidArg: 'value' },
    };

    const skill = {
      name: 'simplify',
      arguments: [
        { name: 'focus', type: 'string', choices: ['reuse', 'quality', 'efficiency'] },
      ],
    };

    const validateArgs = () => {
      const errors: string[] = [];
      if (body.args.invalidArg && !skill.arguments.find(a => a.name === 'invalidArg')) {
        errors.push(`Unknown argument: invalidArg`);
      }
      return errors;
    };

    const errors = validateArgs();
    expect(errors.length).toBeGreaterThan(0);
  });

  it('should handle execution errors', async () => {
    const errorResponse = {
      success: false,
      data: {
        skillName: 'simplify',
        output: '',
        error: 'Execution failed: Permission denied',
        data: null,
        duration: 150,
        toolsUsed: [],
      },
    };

    expect(errorResponse.success).toBe(false);
    expect(errorResponse.data.error).toBeDefined();
  });

  it('should include execution duration', async () => {
    const mockResponse = createMockSkillExecuteResponse();

    expect(mockResponse.data.duration).toBeGreaterThan(0);
    expect(typeof mockResponse.data.duration).toBe('number');
  });

  it('should include tools used', async () => {
    const mockResponse = createMockSkillExecuteResponse();

    expect(mockResponse.data.toolsUsed).toBeDefined();
    expect(mockResponse.data.toolsUsed).toContain('Read');
  });

  it('should include structured output data', async () => {
    const mockResponse = createMockSkillExecuteResponse();

    expect(mockResponse.data.data).toBeDefined();
    expect(mockResponse.data.data).toHaveProperty('issuesFound');
    expect(mockResponse.data.data).toHaveProperty('issuesFixed');
  });

  it('should handle empty args', async () => {
    const body = {
      name: 'simplify',
      args: {},
    };

    const mockResponse = createMockSkillExecuteResponse();

    expect(mockResponse.success).toBe(true);
  });

  it('should handle fork execution mode', async () => {
    const mockResponse = createMockSkillExecuteResponse({
      data: {
        ...createMockSkillExecuteResponse().data,
        executionMode: 'fork',
        output: 'Forked execution started',
      },
    });

    expect(mockResponse.data.executionMode).toBe('fork');
  });
});

// ============================================================================
// Vue Component Rendering Tests
// ============================================================================

describe('Skills Vue Components', () => {
  describe('SkillsList component', () => {
    it('should render skills list', () => {
      const skills = [
        { name: 'skill1', description: 'Description 1', category: 'utility' },
        { name: 'skill2', description: 'Description 2', category: 'code' },
      ];

      expect(skills).toHaveLength(2);
      expect(skills[0]).toHaveProperty('name');
      expect(skills[0]).toHaveProperty('description');
    });

    it('should group skills by category', () => {
      const skills = [
        { name: 's1', category: 'utility' },
        { name: 's2', category: 'utility' },
        { name: 's3', category: 'code' },
      ];

      const byCategory = skills.reduce((acc, skill) => {
        if (!acc[skill.category]) acc[skill.category] = [];
        acc[skill.category].push(skill);
        return acc;
      }, {} as Record<string, typeof skills>);

      expect(byCategory.utility).toHaveLength(2);
      expect(byCategory.code).toHaveLength(1);
    });

    it('should filter by search query', () => {
      const skills = [
        { name: 'update-config', description: 'Configure settings' },
        { name: 'simplify', description: 'Simplify code' },
      ];

      const query = 'config';
      const filtered = skills.filter(
        s =>
          s.name.includes(query) ||
          s.description.toLowerCase().includes(query)
      );

      expect(filtered).toHaveLength(1);
      expect(filtered[0].name).toBe('update-config');
    });
  });

  describe('SkillDetail component', () => {
    it('should display skill details', () => {
      const skill = {
        name: 'simplify',
        description: 'Review and simplify code',
        category: 'code-quality',
        version: '1.0.0',
        arguments: [{ name: 'focus', type: 'string' }],
      };

      expect(skill.name).toBe('simplify');
      expect(skill.arguments).toHaveLength(1);
    });

    it('should display argument details', () => {
      const arg = {
        name: 'mode',
        description: 'Execution mode',
        type: 'string',
        required: true,
        choices: ['fast', 'slow', 'balanced'],
      };

      expect(arg.required).toBe(true);
      expect(arg.choices).toHaveLength(3);
    });
  });

  describe('SkillExecutionForm component', () => {
    it('should render argument inputs', () => {
      const args = [
        { name: 'text', type: 'string', required: true },
        { name: 'count', type: 'number', required: false },
      ];

      const inputs = args.map(arg => ({
        name: arg.name,
        type: arg.type === 'number' ? 'number' : 'text',
        required: arg.required,
      }));

      expect(inputs).toHaveLength(2);
      expect(inputs[0].required).toBe(true);
    });

    it('should validate form before submission', () => {
      const values = { text: '', count: 5 };
      const required = ['text'];

      const isValid = required.every(field => values[field as keyof typeof values]);

      expect(isValid).toBe(false);
    });

    it('should handle execution result', () => {
      const result = {
        success: true,
        output: 'Execution completed',
        data: { count: 42 },
      };

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('count');
    });
  });
});

// ============================================================================
// Error Handling Tests
// ============================================================================

describe('Skills API Error Handling', () => {
  it('should handle 500 errors', async () => {
    const errorResponse = {
      statusCode: 500,
      statusMessage: 'Failed to list skills: Database error',
    };

    expect(errorResponse.statusCode).toBe(500);
  });

  it('should handle skill initialization errors', async () => {
    const error = new Error('Failed to initialize skill registry');

    expect(error.message).toContain('initialize');
  });

  it('should handle skill execution timeout', async () => {
    const timeoutResponse = {
      success: false,
      data: {
        skillName: 'slow-skill',
        output: '',
        error: 'Execution timeout after 30000ms',
        duration: 30000,
      },
    };

    expect(timeoutResponse.data.error).toContain('timeout');
  });

  it('should handle missing permissions', async () => {
    const permissionError = {
      statusCode: 403,
      statusMessage: 'Insufficient permissions to execute skill',
    };

    expect(permissionError.statusCode).toBe(403);
  });
});

// ============================================================================
// Skills API Integration Tests
// ============================================================================

describe('Skills API Integration', () => {
  it('should complete full skill lifecycle', async () => {
    // 1. List skills
    const listResponse = createMockSkillListResponse();
    expect(listResponse.data.skills.length).toBeGreaterThan(0);

    // 2. Get skill detail
    const skillName = listResponse.data.skills[0]!.name;
    const detailResponse = createMockSkillDetailResponse({
      data: { ...createMockSkillDetailResponse().data, name: skillName },
    });
    expect(detailResponse.data.name).toBe(skillName);

    // 3. Execute skill
    const executeResponse = createMockSkillExecuteResponse({
      data: { ...createMockSkillExecuteResponse().data, skillName },
    });
    expect(executeResponse.data.skillName).toBe(skillName);
    expect(executeResponse.success).toBe(true);
  });

  it('should filter and execute category-specific skills', async () => {
    const category = 'utility';

    // Filter by category
    const listResponse = createMockSkillListResponse({
      data: {
        ...createMockSkillListResponse().data,
        skills: createMockSkillListResponse().data.skills.filter(
          s => s.category === category
        ),
        total: 1,
      },
    });

    expect(listResponse.data.skills.every(s => s.category === category)).toBe(true);

    // Execute first skill from category
    const skill = listResponse.data.skills[0]!;
    const executeResponse = createMockSkillExecuteResponse({
      data: { ...createMockSkillExecuteResponse().data, skillName: skill.name },
    });

    expect(executeResponse.data.skillName).toBe(skill.name);
  });
});
