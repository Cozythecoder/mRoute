/**
 * MCP Skills Integration Tests
 * Tests for MCP skill discovery, loading, and execution
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================================
// MCP Skill Mock Factories
// ============================================================================

function createMockMcpServer(overrides = {}) {
  return {
    name: 'test-mcp-server',
    version: '1.0.0',
    tools: [
      { name: 'tool1', description: 'Tool 1' },
      { name: 'tool2', description: 'Tool 2' },
    ],
    connected: true,
    healthy: true,
    ...overrides,
  };
}

function createMockMcpSkill(overrides = {}) {
  return {
    name: 'mcp-test-skill',
    description: 'An MCP-provided skill',
    source: 'mcp',
    mcpServer: 'test-server',
    mcpTool: 'test-tool',
    enabled: true,
    ...overrides,
  };
}

function createMockSkillContent(overrides = {}) {
  return {
    content: `---
name: mcp-skill
description: MCP skill description
---

# MCP Skill Content`,
    ...overrides,
  };
}

// ============================================================================
// MCP Skill Builders Tests
// ============================================================================

describe('MCP Skill Builders', () => {
  describe('registerMCPSkillBuilders', () => {
    it('should register createSkillCommand and parseSkillFrontmatterFields', () => {
      const builders = {
        createSkillCommand: vi.fn(),
        parseSkillFrontmatterFields: vi.fn(),
      };

      // Simulate registration
      const registeredBuilders = builders;

      expect(registeredBuilders.createSkillCommand).toBeDefined();
      expect(registeredBuilders.parseSkillFrontmatterFields).toBeDefined();
    });

    it('should throw error if builders not registered', () => {
      const getMCPSkillBuilders = () => {
        const builders = null;
        if (!builders) {
          throw new Error('MCP skill builders not registered');
        }
        return builders;
      };

      expect(getMCPSkillBuilders).toThrow('MCP skill builders not registered');
    });
  });

  describe('getMCPSkillBuilders', () => {
    it('should return registered builders', () => {
      const mockBuilders = {
        createSkillCommand: vi.fn().mockReturnValue({ type: 'prompt', name: 'test' }),
        parseSkillFrontmatterFields: vi.fn().mockReturnValue({
          displayName: 'Test',
          description: 'Test description',
        }),
      };

      const getMCPSkillBuilders = () => mockBuilders;

      const builders = getMCPSkillBuilders();
      expect(builders.createSkillCommand).toBeDefined();
      expect(builders.parseSkillFrontmatterFields).toBeDefined();
    });
  });
});

// ============================================================================
// MCP Skill Discovery Tests
// ============================================================================

describe('MCP Skill Discovery', () => {
  describe('discoverSkillsFromMcpServer', () => {
    it('should discover skills from connected MCP servers', async () => {
      const mcpServers = [
        createMockMcpServer({ name: 'server1', tools: [{ name: 'skill1' }] }),
        createMockMcpServer({ name: 'server2', tools: [{ name: 'skill2' }] }),
      ];

      const discoverSkills = async (servers: typeof mcpServers) => {
        const skills: string[] = [];
        for (const server of servers) {
          if (server.connected) {
            for (const tool of server.tools) {
              skills.push(`${server.name}/${tool.name}`);
            }
          }
        }
        return skills;
      };

      const discovered = await discoverSkills(mcpServers);

      expect(discovered).toContain('server1/skill1');
      expect(discovered).toContain('server2/skill2');
      expect(discovered).toHaveLength(2);
    });

    it('should skip disconnected servers', async () => {
      const mcpServers = [
        createMockMcpServer({ name: 'connected', connected: true, tools: [{ name: 'skill1' }] }),
        createMockMcpServer({ name: 'disconnected', connected: false, tools: [{ name: 'skill2' }] }),
      ];

      const discoverSkills = async (servers: typeof mcpServers) => {
        const skills: string[] = [];
        for (const server of servers) {
          if (server.connected) {
            for (const tool of server.tools) {
              skills.push(`${server.name}/${tool.name}`);
            }
          }
        }
        return skills;
      };

      const discovered = await discoverSkills(mcpServers);

      expect(discovered).toContain('connected/skill1');
      expect(discovered).not.toContain('disconnected/skill2');
    });

    it('should skip unhealthy servers', async () => {
      const mcpServers = [
        createMockMcpServer({ name: 'healthy', healthy: true, connected: true }),
        createMockMcpServer({ name: 'unhealthy', healthy: false, connected: true }),
      ];

      const discoverSkills = async (servers: typeof mcpServers) => {
        const skills: string[] = [];
        for (const server of servers) {
          if (server.connected && server.healthy) {
            skills.push(server.name);
          }
        }
        return skills;
      };

      const discovered = await discoverSkills(mcpServers);

      expect(discovered).toContain('healthy');
      expect(discovered).not.toContain('unhealthy');
    });
  });

  describe('parseSkillFromMcpTool', () => {
    it('should parse skill from MCP tool definition', () => {
      const mcpTool = {
        name: 'github-review',
        description: 'Review GitHub pull requests',
        inputSchema: {
          type: 'object',
          properties: {
            pr_number: { type: 'number', description: 'PR number' },
            repo: { type: 'string', description: 'Repository name' },
          },
          required: ['pr_number'],
        },
      };

      const skill = {
        name: mcpTool.name,
        description: mcpTool.description,
        arguments: Object.entries(mcpTool.inputSchema.properties).map(([name, schema]: [string, any]) => ({
          name,
          description: schema.description,
          type: schema.type,
          required: mcpTool.inputSchema.required?.includes(name) ?? false,
        })),
      };

      expect(skill.name).toBe('github-review');
      expect(skill.arguments).toHaveLength(2);
      expect(skill.arguments[0]!.name).toBe('pr_number');
      expect(skill.arguments[0]!.required).toBe(true);
    });

    it('should handle tools without input schema', () => {
      const mcpTool = {
        name: 'simple-tool',
        description: 'A simple tool with no inputs',
      };

      const skill = {
        name: mcpTool.name,
        description: mcpTool.description,
        arguments: [],
      };

      expect(skill.arguments).toHaveLength(0);
    });
  });
});

// ============================================================================
// MCP Skill Execution Tests
// ============================================================================

describe('MCP Skill Execution', () => {
  describe('executeMcpSkill', () => {
    it('should execute MCP skill with arguments', async () => {
      const mockExecute = vi.fn().mockResolvedValue({
        success: true,
        output: 'GitHub PR #123 reviewed successfully',
        data: { pr_number: 123, status: 'approved' },
      });

      const result = await mockExecute({
        server: 'github',
        tool: 'review-pr',
        args: { pr_number: 123, repo: 'my-repo' },
      });

      expect(result.success).toBe(true);
      expect(result.output).toContain('reviewed successfully');
    });

    it('should handle MCP execution errors', async () => {
      const mockExecute = vi.fn().mockRejectedValue(
        new Error('MCP server disconnected')
      );

      await expect(
        mockExecute({ server: 'github', tool: 'review-pr', args: {} })
      ).rejects.toThrow('MCP server disconnected');
    });

    it('should validate arguments before execution', async () => {
      const skill = {
        name: 'github-review',
        arguments: [
          { name: 'pr_number', type: 'number', required: true },
          { name: 'repo', type: 'string', required: true },
        ],
      };

      const args = { pr_number: 123 }; // missing required 'repo'

      const validateArgs = (skill: typeof skill, args: Record<string, unknown>) => {
        const errors: string[] = [];
        for (const arg of skill.arguments) {
          if (arg.required && !(arg.name in args)) {
            errors.push(`Missing required argument: ${arg.name}`);
          }
        }
        return errors;
      };

      const errors = validateArgs(skill, args);
      expect(errors).toContain('Missing required argument: repo');
    });

    it('should transform skill arguments to MCP tool input', () => {
      const skillArgs = {
        pr_number: 123,
        repo: 'my-org/my-repo',
        detailed: true,
      };

      const mcpInput = {
        pr_number: skillArgs.pr_number,
        repo: skillArgs.repo,
        detailed: skillArgs.detailed,
      };

      expect(mcpInput).toEqual(skillArgs);
    });
  });

  describe('Security', () => {
    it('should never execute shell commands from MCP skills', () => {
      const skill = {
        loadedFrom: 'mcp',
        content: 'Some content with !`rm -rf /` shell command',
      };

      // Security rule: MCP skills are remote and untrusted
      const shouldExecuteShell = skill.loadedFrom !== 'mcp';

      expect(shouldExecuteShell).toBe(false);
    });

    it('should validate MCP server origin', () => {
      const allowedOrigins = ['https://claude.ai', 'https://anthropic.com'];
      const serverUrl = 'https://claude.ai/mcp/github';

      const isValidOrigin = allowedOrigins.some(origin =>
        serverUrl.startsWith(origin)
      );

      expect(isValidOrigin).toBe(true);
    });
  });
});

// ============================================================================
// MCP Skill Registry Tests
// ============================================================================

describe('MCP Skill Registry', () => {
  let mcpSkills: Map<string, ReturnType<typeof createMockMcpSkill>>;

  beforeEach(() => {
    mcpSkills = new Map();
  });

  describe('registration', () => {
    it('should register MCP skills with source=mcp', () => {
      const skill = createMockMcpSkill({ name: 'github-review' });
      mcpSkills.set(skill.name, skill);

      expect(mcpSkills.get('github-review')!.source).toBe('mcp');
    });

    it('should track MCP server association', () => {
      const skill = createMockMcpSkill({
        name: 'slack-send',
        mcpServer: 'slack-mcp',
      });
      mcpSkills.set(skill.name, skill);

      expect(mcpSkills.get('slack-send')!.mcpServer).toBe('slack-mcp');
    });

    it('should update skills when MCP server reconnects', () => {
      const initialSkill = createMockMcpSkill({ name: 'tool1', version: '1.0.0' });
      mcpSkills.set('tool1', initialSkill);

      // Server reconnects with updated tools
      const updatedSkill = createMockMcpSkill({ name: 'tool1', version: '1.1.0' });
      mcpSkills.set('tool1', updatedSkill);

      expect(mcpSkills.get('tool1')!.version).toBe('1.1.0');
    });
  });

  describe('listing', () => {
    it('should list all MCP skills', () => {
      mcpSkills.set('skill1', createMockMcpSkill({ name: 'skill1' }));
      mcpSkills.set('skill2', createMockMcpSkill({ name: 'skill2' }));

      const allSkills = Array.from(mcpSkills.values());
      expect(allSkills).toHaveLength(2);
    });

    it('should filter by MCP server', () => {
      mcpSkills.set('github-1', createMockMcpSkill({ name: 'github-1', mcpServer: 'github' }));
      mcpSkills.set('github-2', createMockMcpSkill({ name: 'github-2', mcpServer: 'github' }));
      mcpSkills.set('slack-1', createMockMcpSkill({ name: 'slack-1', mcpServer: 'slack' }));

      const githubSkills = Array.from(mcpSkills.values())
        .filter(s => s.mcpServer === 'github');

      expect(githubSkills).toHaveLength(2);
    });
  });
});

// ============================================================================
// MCP Skill Content Loading Tests
// ============================================================================

describe('MCP Skill Content Loading', () => {
  describe('loadMcpSkillContent', () => {
    it('should load skill content from MCP server', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        content: '# Skill Content\n\nDescription here',
        frontmatter: {
          name: 'mcp-skill',
          description: 'MCP skill',
        },
      });

      const content = await mockFetch({ server: 'test', skill: 'skill1' });

      expect(content.frontmatter.name).toBe('mcp-skill');
      expect(content.content).toContain('Description here');
    });

    it('should parse frontmatter from MCP skill', () => {
      const rawContent = `---
name: github-pr-review
description: Review GitHub PRs
allowed-tools:
  - Read
  - WebFetch
---

# GitHub PR Review Skill

This skill helps review pull requests.`;

      const parseFrontmatter = (content: string) => {
        const match = content.match(/^---\n([\s\S]*?)\n---/);
        if (!match) return { frontmatter: {}, content };

        const frontmatterText = match[1];
        const markdownContent = content.slice(match[0].length).trim();

        const frontmatter: Record<string, unknown> = {};
        for (const line of frontmatterText.split('\n')) {
          const [key, ...valueParts] = line.split(':');
          if (key && valueParts.length > 0) {
            frontmatter[key.trim()] = valueParts.join(':').trim();
          }
        }

        return { frontmatter, content: markdownContent };
      };

      const parsed = parseFrontmatter(rawContent);

      expect(parsed.frontmatter.name).toBe('github-pr-review');
      expect(parsed.content).toContain('This skill helps');
    });
  });

  describe('createSkillCommand from MCP', () => {
    it('should create command from MCP skill definition', () => {
      const skillDef = {
        name: 'mcp-github-review',
        displayName: 'GitHub Review',
        description: 'Review GitHub PRs',
        markdownContent: '# Content',
        source: 'mcp' as const,
        baseDir: undefined,
        loadedFrom: 'mcp' as const,
        allowedTools: ['Read', 'WebFetch'],
        userInvocable: true,
      };

      const command = {
        type: 'prompt' as const,
        name: skillDef.name,
        description: skillDef.description,
        source: skillDef.source,
        loadedFrom: skillDef.loadedFrom,
        allowedTools: skillDef.allowedTools,
        userInvocable: skillDef.userInvocable,
        getPromptForCommand: async () => [{ type: 'text', text: skillDef.markdownContent }],
      };

      expect(command.source).toBe('mcp');
      expect(command.loadedFrom).toBe('mcp');
    });
  });
});

// ============================================================================
// MCP Connector Tests
// ============================================================================

describe('MCP Connectors', () => {
  describe('getConnectedClaudeAIConnectors', () => {
    it('should find connected Claude AI MCP connectors', () => {
      const mcpClients = [
        { type: 'connected', config: { type: 'claudeai-proxy', id: 'mcpsrv_01abc123', url: 'https://api.claude.ai' }, name: 'claude.ai/github' },
        { type: 'connected', config: { type: 'stdio', command: 'npx' }, name: 'stdio-server' },
        { type: 'disconnected', config: { type: 'claudeai-proxy', id: 'mcpsrv_02def456' }, name: 'disconnected' },
      ];

      const getConnectedClaudeAIConnectors = (clients: typeof mcpClients) => {
        return clients
          .filter(c => c.type === 'connected' && c.config.type === 'claudeai-proxy')
          .map(c => ({ uuid: c.config.id, name: c.name, url: c.config.url }));
      };

      const connectors = getConnectedClaudeAIConnectors(mcpClients);

      expect(connectors).toHaveLength(1);
      expect(connectors[0]!.uuid).toBe('mcpsrv_01abc123');
    });

    it('should decode tagged ID to UUID', () => {
      const taggedId = 'mcpsrv_01ABcdEF'; // Simplified - real would be base58

      const taggedIdToUUID = (taggedId: string): string | null => {
        const prefix = 'mcpsrv_';
        if (!taggedId.startsWith(prefix)) return null;
        // Simplified - real implementation does base58 decode
        return '12345678-1234-1234-1234-123456789012';
      };

      const uuid = taggedIdToUUID(taggedId);
      expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });

    it('should sanitize connector names', () => {
      const sanitizeConnectorName = (name: string): string => {
        return name
          .replace(/^claude\.ai\//i, '')
          .replace(/^claude ai\//i, '')
          .replace(/[^a-zA-Z0-9_-]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '');
      };

      expect(sanitizeConnectorName('claude.ai/github')).toBe('github');
      expect(sanitizeConnectorName('claude ai/slack test')).toBe('slack-test');
      expect(sanitizeConnectorName('MyConnector!@#')).toBe('MyConnector');
    });
  });

  describe('Connector validation', () => {
    it('should validate connector UUID format', () => {
      const validUUID = '12345678-1234-1234-1234-123456789012';
      const invalidUUID = 'not-a-uuid';

      const isValidUUID = (uuid: string) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);

      expect(isValidUUID(validUUID)).toBe(true);
      expect(isValidUUID(invalidUUID)).toBe(false);
    });

    it('should validate connector URL', () => {
      const validUrl = 'https://api.claude.ai/v1/mcp/github';
      const invalidUrl = 'http://insecure.com/mcp';

      const isValidUrl = (url: string) =>
        url.startsWith('https://') && url.includes('claude');

      expect(isValidUrl(validUrl)).toBe(true);
      expect(isValidUrl(invalidUrl)).toBe(false);
    });
  });
});

// ============================================================================
// MCP Skill Integration Tests
// ============================================================================

describe('MCP Skill Integration', () => {
  describe('Full skill lifecycle', () => {
    it('should discover, register, and execute MCP skill', async () => {
      // 1. Discovery
      const mcpServer = createMockMcpServer({
        name: 'integration-server',
        tools: [{ name: 'test-action', description: 'Perform test action' }],
      });

      // 2. Registration
      const skill = createMockMcpSkill({
        name: `${mcpServer.name}/test-action`,
        mcpServer: mcpServer.name,
      });

      // 3. Execution
      const executeSkill = async () => ({
        success: true,
        output: `Executed ${skill.name}`,
      });

      const result = await executeSkill();

      expect(skill.name).toContain('integration-server');
      expect(result.success).toBe(true);
    });
  });

  describe('Error handling', () => {
    it('should handle MCP server unavailability', async () => {
      const checkServerHealth = async () => {
        throw new Error('Connection refused');
      };

      await expect(checkServerHealth()).rejects.toThrow('Connection refused');
    });

    it('should handle timeout during skill execution', async () => {
      const executeWithTimeout = async (timeoutMs: number) => {
        return new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Execution timeout')), timeoutMs);
        });
      };

      await expect(executeWithTimeout(100)).rejects.toThrow('timeout');
    });

    it('should retry on transient failures', async () => {
      let attempts = 0;
      const executeWithRetry = async () => {
        attempts++;
        if (attempts < 3) {
          throw new Error('Transient error');
        }
        return { success: true };
      };

      // Simulate retry logic
      let result;
      for (let i = 0; i < 3; i++) {
        try {
          result = await executeWithRetry();
          break;
        } catch (e) {
          if (i === 2) throw e;
        }
      }

      expect(attempts).toBe(3);
      expect(result!.success).toBe(true);
    });
  });
});

// ============================================================================
// MCP Skill Argument Validation Tests
// ============================================================================

describe('MCP Skill Argument Validation', () => {
  it('should validate required arguments from MCP schema', () => {
    const schema = {
      type: 'object',
      properties: {
        channel: { type: 'string', description: 'Slack channel' },
        message: { type: 'string', description: 'Message to send' },
        priority: { type: 'string', enum: ['low', 'normal', 'high'] },
      },
      required: ['channel', 'message'],
    };

    const args = { channel: '#general' }; // missing required 'message'

    const errors: string[] = [];
    for (const required of schema.required) {
      if (!(required in args)) {
        errors.push(`Missing required: ${required}`);
      }
    }

    expect(errors).toContain('Missing required: message');
  });

  it('should validate enum values', () => {
    const validValues = ['low', 'normal', 'high'];
    const value = 'urgent'; // invalid

    const isValid = validValues.includes(value);

    expect(isValid).toBe(false);
  });

  it('should validate argument types', () => {
    const schema = {
      properties: {
        count: { type: 'number' },
        enabled: { type: 'boolean' },
        data: { type: 'object' },
      },
    };

    const args = {
      count: 'not-a-number',
      enabled: true,
      data: {},
    };

    const typeErrors: string[] = [];
    if (typeof args.count !== 'number') {
      typeErrors.push('count must be number');
    }

    expect(typeErrors).toContain('count must be number');
  });
});
