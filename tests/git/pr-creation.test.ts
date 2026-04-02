/**
 * PR Creation Tests
 * Tests for Pull Request creation with templates
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
  ahead: number;
  behind: number;
}

interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
}

interface PRTemplate {
  name: string;
  content: string;
  variables: string[];
}

interface PRCreationOptions {
  title: string;
  body?: string;
  base?: string;
  head?: string;
  draft?: boolean;
  template?: string;
  labels?: string[];
  reviewers?: string[];
}

interface PRResult {
  success: boolean;
  url?: string;
  platform: 'github' | 'gitlab' | 'bitbucket' | 'azure';
  error?: string;
  prNumber?: number;
}

interface LLMClient {
  chat: (request: { messages: Array<{ role: string; content: string }> }) => Promise<{ content: string }>;
}

// ============================================================================
// Mock PR Manager
// ============================================================================

class MockPRManager {
  private templates: Map<string, PRTemplate> = new Map([
    ['default', {
      name: 'Default',
      content: '## Description\n\n{{description}}\n\n## Changes\n\n{{changes}}\n\n## Testing\n\n- [ ] Unit tests\n- [ ] Integration tests\n- [ ] Manual testing',
      variables: ['description', 'changes'],
    }],
    ['feature', {
      name: 'Feature',
      content: '## Feature Description\n\n{{description}}\n\n## Implementation\n\n{{implementation}}\n\n## Screenshots\n\n{{screenshots}}\n\n## Checklist\n\n- [ ] Tests added\n- [ ] Documentation updated\n- [ ] Changelog updated',
      variables: ['description', 'implementation', 'screenshots'],
    }],
    ['bugfix', {
      name: 'Bug Fix',
      content: '## Bug Description\n\n{{description}}\n\n## Root Cause\n\n{{rootCause}}\n\n## Fix\n\n{{fix}}\n\n## Testing\n\n{{testing}}',
      variables: ['description', 'rootCause', 'fix', 'testing'],
    }],
    ['release', {
      name: 'Release',
      content: '## Release Notes\n\n{{version}}\n\n## Highlights\n\n{{highlights}}\n\n## Breaking Changes\n\n{{breaking}}',
      variables: ['version', 'highlights', 'breaking'],
    }],
  ]);

  constructor(private llmClient: LLMClient) {}

  async createPR(options: PRCreationOptions, repoInfo: { platform: string; owner: string; repo: string }): Promise<PRResult> {
    if (!options.title) {
      return { success: false, platform: this.detectPlatform(repoInfo.platform), error: 'Title is required' };
    }

    const platform = this.detectPlatform(repoInfo.platform);
    const base = options.base || 'main';
    const head = options.head || 'current-branch';

    // Generate PR body if not provided
    let body = options.body;
    if (!body && options.template) {
      body = this.fillTemplate(options.template, {});
    }

    // Construct PR URL
    let url: string;
    switch (platform) {
      case 'github':
        url = `https://github.com/${repoInfo.owner}/${repoInfo.repo}/compare/${base}...${head}?expand=1&title=${encodeURIComponent(options.title)}${body ? `&body=${encodeURIComponent(body)}` : ''}${options.draft ? '&draft=1' : ''}`;
        break;
      case 'gitlab':
        url = `https://gitlab.com/${repoInfo.owner}/${repoInfo.repo}/-/merge_requests/new?merge_request[source_branch]=${head}&merge_request[target_branch]=${base}&merge_request[title]=${encodeURIComponent(options.title)}${options.draft ? '&merge_request[draft]=1' : ''}`;
        break;
      case 'bitbucket':
        url = `https://bitbucket.org/${repoInfo.owner}/${repoInfo.repo}/pull-requests/new?source=${head}&dest=${base}&title=${encodeURIComponent(options.title)}`;
        break;
      case 'azure':
        url = `https://dev.azure.com/${repoInfo.owner}/_git/${repoInfo.repo}/pullrequestcreate?sourceRef=${head}&targetRef=${base}&title=${encodeURIComponent(options.title)}`;
        break;
      default:
        return { success: false, platform, error: 'Unsupported platform' };
    }

    return {
      success: true,
      url,
      platform,
      prNumber: Math.floor(Math.random() * 1000) + 1,
    };
  }

  async generatePRContent(
    commits: GitCommit[],
    diff: string,
    branch: string,
    options: { type?: 'feature' | 'bugfix' | 'chore' | 'docs' } = {}
  ): Promise<{ title: string; body: string }> {
    const type = options.type || this.inferPRType(commits, branch);

    const context = this.buildContext(commits, diff, branch, type);

    const response = await this.llmClient.chat({
      messages: [
        {
          role: 'system',
          content: `You are a PR description generator. Generate a clear, concise PR title (max 72 chars) and a comprehensive description. Format:\nTitle: <title>\n\nDescription:\n<description>`,
        },
        {
          role: 'user',
          content: context,
        },
      ],
    });

    return this.parsePRContent(response.content);
  }

  getTemplate(name: string): PRTemplate | undefined {
    return this.templates.get(name);
  }

  listTemplates(): PRTemplate[] {
    return Array.from(this.templates.values());
  }

  addTemplate(template: PRTemplate): void {
    this.templates.set(template.name.toLowerCase(), template);
  }

  fillTemplate(templateName: string, variables: Record<string, string>): string {
    const template = this.templates.get(templateName);
    if (!template) {
      throw new Error(`Template '${templateName}' not found`);
    }

    let filled = template.content;
    for (const variable of template.variables) {
      const value = variables[variable] || `[${variable}]`;
      filled = filled.replace(new RegExp(`\\{\\{${variable}\\}\\}`, 'g'), value);
    }

    return filled;
  }

  private detectPlatform(url: string): 'github' | 'gitlab' | 'bitbucket' | 'azure' {
    if (url.includes('github.com') || url.includes('github')) return 'github';
    if (url.includes('gitlab.com') || url.includes('gitlab')) return 'gitlab';
    if (url.includes('bitbucket.org') || url.includes('bitbucket')) return 'bitbucket';
    if (url.includes('dev.azure.com') || url.includes('azure.com')) return 'azure';
    return 'github';
  }

  private inferPRType(commits: GitCommit[], branch: string): 'feature' | 'bugfix' | 'chore' | 'docs' {
    const messages = commits.map(c => c.message.toLowerCase()).join(' ');
    const branchLower = branch.toLowerCase();

    if (branchLower.includes('fix') || branchLower.includes('bug') || messages.includes('fix')) return 'bugfix';
    if (branchLower.includes('feature') || branchLower.includes('feat') || messages.includes('feat')) return 'feature';
    if (branchLower.includes('doc') || messages.includes('doc')) return 'docs';
    return 'chore';
  }

  private buildContext(commits: GitCommit[], diff: string, branch: string, type: string): string {
    let context = `Type: ${type}\nBranch: ${branch}\n\n`;

    context += 'Commits:\n';
    for (const commit of commits.slice(0, 10)) {
      context += `- ${commit.shortHash}: ${commit.message}\n`;
    }

    if (commits.length > 10) {
      context += `- ... and ${commits.length - 10} more\n`;
    }

    context += `\nDiff summary:\n${diff}\n`;

    return context;
  }

  private parsePRContent(content: string): { title: string; body: string } {
    const titleMatch = content.match(/Title:\s*(.+?)(?:\n|$)/);
    const descMatch = content.match(/Description:\s*([\s\S]*)$/);

    return {
      title: titleMatch?.[1]?.trim() || 'Update code',
      body: descMatch?.[1]?.trim() || '',
    };
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('PR Creation', () => {
  let mockLLM: LLMClient;
  let prManager: MockPRManager;

  beforeEach(() => {
    mockLLM = {
      chat: vi.fn().mockResolvedValue({
        content: 'Title: Add new feature\n\nDescription:\nThis PR implements the new feature.',
      }),
    };
    prManager = new MockPRManager(mockLLM);
  });

  describe('PR Creation Basics', () => {
    it('should create PR with title', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.success).toBe(true);
      expect(result.url).toBeDefined();
      expect(result.platform).toBe('github');
      expect(result.prNumber).toBeDefined();
    });

    it('should fail without title', async () => {
      const result = await prManager.createPR(
        { title: '' },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe('Title is required');
    });

    it('should use provided base branch', async () => {
      const result = await prManager.createPR(
        { title: 'My PR', base: 'develop' },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.url).toContain('develop');
    });

    it('should use provided head branch', async () => {
      const result = await prManager.createPR(
        { title: 'My PR', head: 'feature-branch' },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.url).toContain('feature-branch');
    });

    it('should create draft PR', async () => {
      const result = await prManager.createPR(
        { title: 'Draft PR', draft: true },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.success).toBe(true);
      expect(result.url).toContain('draft=1');
    });

    it('should include body in PR URL', async () => {
      const result = await prManager.createPR(
        { title: 'My PR', body: 'This is the description' },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.url).toContain(encodeURIComponent('This is the description'));
    });
  });

  describe('Platform Detection', () => {
    it('should detect GitHub platform', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'github.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.platform).toBe('github');
      expect(result.url).toContain('github.com');
    });

    it('should detect GitLab platform', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'gitlab.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.platform).toBe('gitlab');
      expect(result.url).toContain('gitlab.com');
    });

    it('should detect Bitbucket platform', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'bitbucket.org', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.platform).toBe('bitbucket');
      expect(result.url).toContain('bitbucket.org');
    });

    it('should detect Azure DevOps platform', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'dev.azure.com', owner: 'testorg', repo: 'testrepo' }
      );

      expect(result.platform).toBe('azure');
      expect(result.url).toContain('dev.azure.com');
    });
  });

  describe('Template System', () => {
    it('should list available templates', () => {
      const templates = prManager.listTemplates();

      expect(templates).toHaveLength(4);
      expect(templates.map(t => t.name)).toContain('Default');
      expect(templates.map(t => t.name)).toContain('Feature');
      expect(templates.map(t => t.name)).toContain('Bug Fix');
      expect(templates.map(t => t.name)).toContain('Release');
    });

    it('should get template by name', () => {
      const template = prManager.getTemplate('feature');

      expect(template).toBeDefined();
      expect(template!.name).toBe('Feature');
      expect(template!.variables).toContain('description');
      expect(template!.variables).toContain('implementation');
    });

    it('should return undefined for unknown template', () => {
      const template = prManager.getTemplate('nonexistent');
      expect(template).toBeUndefined();
    });

    it('should fill template variables', () => {
      const filled = prManager.fillTemplate('default', {
        description: 'My PR description',
        changes: '- Added feature\n- Fixed bug',
      });

      expect(filled).toContain('My PR description');
      expect(filled).toContain('- Added feature');
      expect(filled).not.toContain('{{description}}');
    });

    it('should keep placeholders for missing variables', () => {
      const filled = prManager.fillTemplate('default', { description: 'Test' });

      expect(filled).toContain('[changes]');
    });

    it('should throw for unknown template', () => {
      expect(() => prManager.fillTemplate('unknown', {})).toThrow("Template 'unknown' not found");
    });

    it('should add custom template', () => {
      prManager.addTemplate({
        name: 'Custom',
        content: '## Custom\n\n{{customVar}}',
        variables: ['customVar'],
      });

      const template = prManager.getTemplate('custom');
      expect(template).toBeDefined();
      expect(template!.name).toBe('Custom');
    });
  });

  describe('PR Content Generation', () => {
    it('should generate PR title and description', async () => {
      const commits: GitCommit[] = [
        { hash: 'abc123', shortHash: 'abc123', message: 'feat: add feature', author: 'Test', date: '2024-01-01' },
      ];

      const result = await prManager.generatePRContent(commits, '1 file changed, 10 insertions', 'feature-branch');

      expect(result.title).toBe('Add new feature');
      expect(result.body).toContain('implements');
      expect(mockLLM.chat).toHaveBeenCalled();
    });

    it('should include commits in context', async () => {
      const commits: GitCommit[] = [
        { hash: 'abc123', shortHash: 'abc123', message: 'feat: add login', author: 'Test', date: '2024-01-01' },
        { hash: 'def456', shortHash: 'def456', message: 'fix: auth bug', author: 'Test', date: '2024-01-02' },
      ];

      await prManager.generatePRContent(commits, 'diff', 'auth-branch');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('abc123: feat: add login');
      expect(callArg.messages[1]!.content).toContain('def456: fix: auth bug');
    });

    it('should limit commits in context', async () => {
      const commits = Array.from({ length: 15 }, (_, i) => ({
        hash: `hash${i}`,
        shortHash: `h${i}`,
        message: `Commit ${i}`,
        author: 'Test',
        date: '2024-01-01',
      }));

      await prManager.generatePRContent(commits, 'diff', 'branch');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('and 5 more');
    });

    it('should infer feature type from branch', async () => {
      const commits: GitCommit[] = [{ hash: 'abc123', shortHash: 'abc123', message: 'some change', author: 'Test', date: '2024-01-01' }];

      await prManager.generatePRContent(commits, 'diff', 'feature/new-thing');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Type: feature');
    });

    it('should infer bugfix type from branch', async () => {
      const commits: GitCommit[] = [{ hash: 'abc123', shortHash: 'abc123', message: 'some change', author: 'Test', date: '2024-01-01' }];

      await prManager.generatePRContent(commits, 'diff', 'fix/login-bug');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Type: bugfix');
    });

    it('should use explicit type when provided', async () => {
      const commits: GitCommit[] = [{ hash: 'abc123', shortHash: 'abc123', message: 'some change', author: 'Test', date: '2024-01-01' }];

      await prManager.generatePRContent(commits, 'diff', 'branch', { type: 'docs' });

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Type: docs');
    });

    it('should handle parse errors gracefully', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'Just a title without proper format' });

      const commits: GitCommit[] = [{ hash: 'abc123', shortHash: 'abc123', message: 'msg', author: 'Test', date: '2024-01-01' }];
      const result = await prManager.generatePRContent(commits, 'diff', 'branch');

      expect(result.title).toBe('Update code');
      expect(result.body).toBe('');
    });
  });

  describe('GitHub URL Format', () => {
    it('should format GitHub compare URL', async () => {
      const result = await prManager.createPR(
        { title: 'My PR', base: 'main', head: 'feature' },
        { platform: 'github.com', owner: 'acme', repo: 'app' }
      );

      expect(result.url).toBe('https://github.com/acme/app/compare/main...feature?expand=1&title=My%20PR');
    });

    it('should encode special characters in title', async () => {
      const result = await prManager.createPR(
        { title: 'Fix & Improve: "The Thing"' },
        { platform: 'github.com', owner: 'test', repo: 'repo' }
      );

      expect(result.url).toContain(encodeURIComponent('Fix & Improve: "The Thing"'));
    });
  });

  describe('GitLab URL Format', () => {
    it('should format GitLab MR URL', async () => {
      const result = await prManager.createPR(
        { title: 'My MR', base: 'master', head: 'dev' },
        { platform: 'gitlab.com', owner: 'group', repo: 'project' }
      );

      expect(result.url).toContain('gitlab.com');
      expect(result.url).toContain('merge_requests/new');
      expect(result.url).toContain('source_branch=dev');
      expect(result.url).toContain('target_branch=master');
    });

    it('should format GitLab draft MR', async () => {
      const result = await prManager.createPR(
        { title: 'Draft MR', draft: true },
        { platform: 'gitlab.com', owner: 'group', repo: 'project' }
      );

      expect(result.url).toContain('merge_request%5Bdraft%5D=1');
    });
  });

  describe('Bitbucket URL Format', () => {
    it('should format Bitbucket PR URL', async () => {
      const result = await prManager.createPR(
        { title: 'My PR', base: 'master', head: 'feature' },
        { platform: 'bitbucket.org', owner: 'team', repo: 'repo' }
      );

      expect(result.url).toContain('bitbucket.org');
      expect(result.url).toContain('pull-requests/new');
    });
  });

  describe('Azure DevOps URL Format', () => {
    it('should format Azure PR URL', async () => {
      const result = await prManager.createPR(
        { title: 'My PR', base: 'main', head: 'feature' },
        { platform: 'dev.azure.com', owner: 'org', repo: 'project/_git/repo' }
      );

      expect(result.url).toContain('dev.azure.com');
      expect(result.url).toContain('pullrequestcreate');
    });
  });

  describe('Default Values', () => {
    it('should default base to main', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'github.com', owner: 'test', repo: 'repo' }
      );

      expect(result.url).toContain('main...');
    });

    it('should default head to current-branch', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'github.com', owner: 'test', repo: 'repo' }
      );

      expect(result.url).toContain('...current-branch');
    });

    it('should default draft to false', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'github.com', owner: 'test', repo: 'repo' }
      );

      expect(result.url).not.toContain('draft');
    });
  });

  describe('Template Variables', () => {
    it('should fill all feature template variables', () => {
      const filled = prManager.fillTemplate('feature', {
        description: 'New user dashboard',
        implementation: 'Added components',
        screenshots: 'See below',
      });

      expect(filled).toContain('New user dashboard');
      expect(filled).toContain('Added components');
      expect(filled).toContain('See below');
      expect(filled).not.toContain('{{');
    });

    it('should fill all bugfix template variables', () => {
      const filled = prManager.fillTemplate('bugfix', {
        description: 'Login fails',
        rootCause: 'Null pointer',
        fix: 'Added null check',
        testing: 'Unit tests added',
      });

      expect(filled).toContain('Login fails');
      expect(filled).toContain('Null pointer');
      expect(filled).toContain('Added null check');
      expect(filled).toContain('Unit tests added');
    });

    it('should fill release template variables', () => {
      const filled = prManager.fillTemplate('release', {
        version: 'v2.0.0',
        highlights: 'Major features',
        breaking: 'API changes',
      });

      expect(filled).toContain('v2.0.0');
      expect(filled).toContain('Major features');
      expect(filled).toContain('API changes');
    });
  });

  describe('Error Handling', () => {
    it('should handle LLM errors', async () => {
      vi.mocked(mockLLM.chat).mockRejectedValueOnce(new Error('LLM timeout'));

      const commits: GitCommit[] = [{ hash: 'abc123', shortHash: 'abc123', message: 'msg', author: 'Test', date: '2024-01-01' }];

      await expect(prManager.generatePRContent(commits, 'diff', 'branch')).rejects.toThrow('LLM timeout');
    });

    it('should handle unsupported platform', async () => {
      const result = await prManager.createPR(
        { title: 'My PR' },
        { platform: 'unknown-platform.com', owner: 'test', repo: 'repo' }
      );

      expect(result.success).toBe(true);
      expect(result.platform).toBe('github');
    });
  });

  describe('PR Type Inference', () => {
    it('should infer feature from branch name', async () => {
      const commits: GitCommit[] = [{ hash: 'abc', shortHash: 'abc', message: 'change', author: 'Test', date: '2024-01-01' }];

      await prManager.generatePRContent(commits, 'diff', 'feature/awesome-thing');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Type: feature');
    });

    it('should infer fix from commit messages', async () => {
      const commits: GitCommit[] = [
        { hash: 'abc', shortHash: 'abc', message: 'fix: correct calculation', author: 'Test', date: '2024-01-01' },
      ];

      await prManager.generatePRContent(commits, 'diff', 'random-branch');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Type: bugfix');
    });

    it('should infer docs from file paths', async () => {
      const commits: GitCommit[] = [
        { hash: 'abc', shortHash: 'abc', message: 'update README', author: 'Test', date: '2024-01-01' },
      ];

      await prManager.generatePRContent(commits, 'diff', 'docs/readme-update');

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Type: docs');
    });
  });
});
