/**
 * mRoute CLI - Skill Engine
 * Core functionality for loading, parsing, and executing skills
 */

import { readFile, readdir, access, constants } from 'node:fs/promises';
import { join, resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { spawn } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  SkillDefinition,
  SkillCategory,
  SkillSource,
  SkillArgument,
  SkillCondition,
  SkillExecutionContext,
  SkillExecutionResult,
  CommandContext,
} from './types.js';
import { output } from './output.js';

const execAsync = promisify(spawn);

// Bundled skill definitions
const BUNDLED_SKILLS: SkillDefinition[] = [
  {
    name: 'update-config',
    description: 'Configure the Claude Code harness via settings.json',
    category: 'core',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'key',
        description: 'Configuration key to update',
        type: 'string',
        required: true,
      },
      {
        name: 'value',
        description: 'Value to set',
        type: 'string',
        required: true,
      },
    ],
    allowedTools: ['readFile', 'writeFile'],
  },
  {
    name: 'remember',
    description: 'Store and retrieve project knowledge and patterns',
    category: 'productivity',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'action',
        description: 'Action to perform (store, recall, list)',
        type: 'enum',
        choices: ['store', 'recall', 'list'],
        required: true,
      },
      {
        name: 'key',
        description: 'Key for the memory',
        type: 'string',
      },
      {
        name: 'value',
        description: 'Value to store',
        type: 'string',
      },
    ],
    allowedTools: ['readFile', 'writeFile', 'Bash'],
  },
  {
    name: 'verify',
    description: 'Verify code changes meet quality standards',
    category: 'code',
    source: 'bundled',
    executionMode: 'forked',
    arguments: [
      {
        name: 'files',
        description: 'Files to verify (comma-separated or glob)',
        type: 'string',
      },
      {
        name: 'type',
        description: 'Type of verification',
        type: 'enum',
        choices: ['syntax', 'tests', 'lint', 'all'],
        default: 'all',
      },
    ],
    allowedTools: ['Bash', 'readFile'],
  },
  {
    name: 'debug',
    description: 'Debug code issues with systematic analysis',
    category: 'debugging',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'issue',
        description: 'Description of the issue',
        type: 'string',
        required: true,
      },
      {
        name: 'file',
        description: 'File to focus debugging on',
        type: 'string',
      },
    ],
    allowedTools: ['readFile', 'Grep', 'Bash'],
  },
  {
    name: 'lorem-ipsum',
    description: 'Generate lorem ipsum placeholder text',
    category: 'utility',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'paragraphs',
        description: 'Number of paragraphs',
        type: 'number',
        default: 3,
      },
      {
        name: 'words',
        description: 'Words per paragraph',
        type: 'number',
        default: 50,
      },
    ],
  },
  {
    name: 'skillify',
    description: 'Create a new skill from current context',
    category: 'advanced',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'name',
        description: 'Name of the new skill',
        type: 'string',
        required: true,
      },
      {
        name: 'description',
        description: 'Description of the skill',
        type: 'string',
        required: true,
      },
    ],
    allowedTools: ['writeFile', 'readFile'],
  },
  {
    name: 'simplify',
    description: 'Review changed code for reuse, quality, and efficiency',
    category: 'code',
    source: 'bundled',
    executionMode: 'inline',
    allowedTools: ['readFile', 'Grep'],
  },
  {
    name: 'batch',
    description: 'Execute multiple operations in batch',
    category: 'workflow',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'operations',
        description: 'Operations to batch (JSON array)',
        type: 'string',
        required: true,
      },
    ],
    allowedTools: ['Bash', 'readFile', 'writeFile', 'Edit', 'Grep'],
  },
  {
    name: 'stuck',
    description: 'Get help when stuck on a problem',
    category: 'debugging',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'problem',
        description: 'Description of what you are stuck on',
        type: 'string',
        required: true,
      },
    ],
    allowedTools: ['readFile', 'Grep', 'Bash'],
  },
  {
    name: 'claude-api',
    description: 'Build apps with the Claude API or Anthropic SDK',
    category: 'advanced',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'prompt',
        description: 'Prompt for Claude API interaction',
        type: 'string',
        required: true,
      },
    ],
    conditions: [
      { type: 'path', pattern: '**/*.{ts,js,py}' },
    ],
    allowedTools: ['readFile', 'writeFile', 'WebFetch'],
  },
  {
    name: 'loop',
    description: 'Run a prompt or command on a recurring interval',
    category: 'workflow',
    source: 'bundled',
    executionMode: 'forked',
    arguments: [
      {
        name: 'command',
        description: 'Command or prompt to loop',
        type: 'string',
        required: true,
      },
      {
        name: 'interval',
        description: 'Interval (e.g., 5m, 10m, 1h)',
        type: 'string',
        default: '10m',
      },
      {
        name: 'count',
        description: 'Number of iterations (0 for infinite)',
        type: 'number',
        default: 0,
      },
    ],
    allowedTools: ['Bash'],
  },
  {
    name: 'schedule',
    description: 'Create scheduled remote agents (triggers)',
    category: 'workflow',
    source: 'bundled',
    executionMode: 'inline',
    arguments: [
      {
        name: 'action',
        description: 'Action to perform (create, list, delete, run)',
        type: 'enum',
        choices: ['create', 'list', 'delete', 'run'],
        required: true,
      },
      {
        name: 'name',
        description: 'Name of the scheduled task',
        type: 'string',
      },
      {
        name: 'cron',
        description: 'Cron expression for scheduling',
        type: 'string',
      },
      {
        name: 'prompt',
        description: 'Prompt to execute',
        type: 'string',
      },
    ],
    allowedTools: ['Bash', 'readFile'],
  },
];

/**
 * Parse frontmatter from skill content
 */
function parseFrontmatter(content: string): { frontmatter: Record<string, unknown>; body: string } {
  const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/;
  const match = content.match(frontmatterRegex);

  if (!match) {
    return { frontmatter: {}, body: content };
  }

  const frontmatterText = match[1]!;
  const body = match[2]!;
  const frontmatter: Record<string, unknown> = {};

  // Parse YAML-like frontmatter
  const lines = frontmatterText.split('\n');
  for (const line of lines) {
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0) {
      const key = line.slice(0, colonIndex).trim();
      let value = line.slice(colonIndex + 1).trim();

      // Remove quotes if present
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }

      // Parse arrays
      if (value.startsWith('[') && value.endsWith(']')) {
        try {
          frontmatter[key] = JSON.parse(value);
        } catch {
          frontmatter[key] = value;
        }
      } else if (value === 'true') {
        frontmatter[key] = true;
      } else if (value === 'false') {
        frontmatter[key] = false;
      } else if (!isNaN(Number(value)) && value !== '') {
        frontmatter[key] = Number(value);
      } else {
        frontmatter[key] = value;
      }
    }
  }

  return { frontmatter, body };
}

/**
 * Build skill arguments from frontmatter
 */
function buildArguments(frontmatter: Record<string, unknown>): SkillArgument[] | undefined {
  const argsData = frontmatter.arguments || frontmatter.args;
  if (!argsData) return undefined;

  if (Array.isArray(argsData)) {
    return argsData.map(arg => ({
      name: arg.name || arg.arg || 'arg',
      description: arg.description || arg.desc || '',
      type: arg.type || 'string',
      required: arg.required || false,
      default: arg.default,
      choices: arg.choices || arg.enum,
    }));
  }

  return undefined;
}

/**
 * Build skill conditions from frontmatter
 */
function buildConditions(frontmatter: Record<string, unknown>): SkillCondition[] | undefined {
  const conditionsData = frontmatter.conditions || frontmatter.paths;
  if (!conditionsData) return undefined;

  if (Array.isArray(conditionsData)) {
    return conditionsData.map(c => ({
      type: c.type || (typeof c === 'string' ? 'path' : 'always'),
      pattern: c.pattern || (typeof c === 'string' ? c : undefined),
      value: c.value,
    }));
  }

  if (typeof conditionsData === 'string') {
    return [{ type: 'path', pattern: conditionsData }];
  }

  return undefined;
}

/**
 * Load a skill from file content
 */
function loadSkillFromContent(
  content: string,
  filePath: string,
  source: SkillSource
): SkillDefinition {
  const { frontmatter, body } = parseFrontmatter(content);

  const name = frontmatter.name || frontmatter.skill || basename(filePath).replace(/\.md$/, '');
  const category = (frontmatter.category || 'custom') as SkillCategory;
  const executionMode = (frontmatter.executionMode || 'inline') as 'inline' | 'forked';

  return {
    name: String(name),
    description: String(frontmatter.description || ''),
    category,
    source,
    version: String(frontmatter.version || '1.0.0'),
    author: String(frontmatter.author || ''),
    arguments: buildArguments(frontmatter),
    allowedTools: frontmatter.allowedTools as string[] || frontmatter.tools as string[],
    conditions: buildConditions(frontmatter),
    executionMode,
    mcpServer: frontmatter.mcpServer as string,
    filePath,
    content: body,
  };
}

/**
 * Skill Registry implementation
 */
class SkillRegistryImpl {
  private skills = new Map<string, SkillDefinition>();

  add(skill: SkillDefinition): void {
    this.skills.set(skill.name, skill);
  }

  remove(name: string): void {
    this.skills.delete(name);
  }

  get(name: string): SkillDefinition | undefined {
    return this.skills.get(name);
  }

  list(category?: SkillCategory): SkillDefinition[] {
    const allSkills = Array.from(this.skills.values());
    if (category) {
      return allSkills.filter(s => s.category === category);
    }
    return allSkills;
  }

  findActive(cwd: string): SkillDefinition[] {
    return this.list().filter(skill => {
      if (!skill.conditions || skill.conditions.length === 0) {
        return true;
      }

      return skill.conditions.some(condition => {
        switch (condition.type) {
          case 'always':
            return true;
          case 'path':
            if (condition.pattern) {
              const pattern = condition.pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*');
              const regex = new RegExp(pattern);
              return regex.test(cwd);
            }
            return false;
          case 'file':
            // Check if file exists (simplified)
            return true;
          case 'env':
            if (condition.value) {
              return process.env[condition.value] !== undefined;
            }
            return false;
          default:
            return false;
        }
      });
    });
  }

  getCategories(): SkillCategory[] {
    const categories = new Set<SkillCategory>();
    for (const skill of this.skills.values()) {
      categories.add(skill.category);
    }
    return Array.from(categories);
  }

  clear(): void {
    this.skills.clear();
  }
}

// Global skill registry instance
export const skillRegistry = new SkillRegistryImpl();

/**
 * Load bundled skills into registry
 */
export function loadBundledSkills(): void {
  for (const skill of BUNDLED_SKILLS) {
    skillRegistry.add(skill);
  }
}

/**
 * Load skills from project directory (.claude/skills/)
 */
export async function loadProjectSkills(cwd: string): Promise<void> {
  const skillsDir = join(cwd, '.claude', 'skills');

  try {
    await access(skillsDir, constants.R_OK);
  } catch {
    // Directory doesn't exist, no project skills
    return;
  }

  try {
    const files = await readdir(skillsDir);
    const skillFiles = files.filter(f => f.endsWith('.md'));

    for (const file of skillFiles) {
      try {
        const filePath = join(skillsDir, file);
        const content = await readFile(filePath, 'utf-8');
        const skill = loadSkillFromContent(content, filePath, 'project');
        skill.isActive = true;
        skillRegistry.add(skill);
      } catch (error) {
        if (process.env.DEBUG) {
          output.printDebug(`Failed to load skill ${file}: ${error}`);
        }
      }
    }
  } catch (error) {
    if (process.env.DEBUG) {
      output.printDebug(`Failed to read project skills: ${error}`);
    }
  }
}

/**
 * Load skills from user directory (~/.claude/skills/)
 */
export async function loadUserSkills(): Promise<void> {
  const skillsDir = join(homedir(), '.claude', 'skills');

  try {
    await access(skillsDir, constants.R_OK);
  } catch {
    // Directory doesn't exist, no user skills
    return;
  }

  try {
    const files = await readdir(skillsDir);
    const skillFiles = files.filter(f => f.endsWith('.md'));

    for (const file of skillFiles) {
      try {
        const filePath = join(skillsDir, file);
        const content = await readFile(filePath, 'utf-8');
        const skill = loadSkillFromContent(content, filePath, 'user');
        skill.isActive = true;
        skillRegistry.add(skill);
      } catch (error) {
        if (process.env.DEBUG) {
          output.printDebug(`Failed to load user skill ${file}: ${error}`);
        }
      }
    }
  } catch (error) {
    if (process.env.DEBUG) {
      output.printDebug(`Failed to read user skills: ${error}`);
    }
  }
}

/**
 * Initialize skill registry with all skill sources
 */
export async function initializeSkills(cwd: string): Promise<void> {
  skillRegistry.clear();
  loadBundledSkills();
  await loadProjectSkills(cwd);
  await loadUserSkills();
}

/**
 * Parse skill arguments from command line
 */
export function parseSkillArgs(
  skill: SkillDefinition,
  rawArgs: string[]
): Record<string, unknown> {
  const args: Record<string, unknown> = {};

  if (!skill.arguments || skill.arguments.length === 0) {
    return args;
  }

  // Handle positional arguments
  for (let i = 0; i < skill.arguments.length; i++) {
    const argDef = skill.arguments[i];
    if (!argDef) continue;
    if (i < rawArgs.length) {
      args[argDef.name] = rawArgs[i];
    } else if (argDef.default !== undefined) {
      args[argDef.name] = argDef.default;
    }
  }

  // Handle flag-style arguments (--name value)
  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (arg?.startsWith('--')) {
      const key = arg.slice(2);
      const value = rawArgs[i + 1];
      if (value && !value.startsWith('--')) {
        args[key] = value;
        i++;
      } else {
        args[key] = true;
      }
    }
  }

  return args;
}

/**
 * Validate skill arguments
 */
export function validateSkillArgs(
  skill: SkillDefinition,
  args: Record<string, unknown>
): string[] {
  const errors: string[] = [];

  if (!skill.arguments) return errors;

  for (const arg of skill.arguments) {
    const value = args[arg.name];

    if (arg.required && (value === undefined || value === null || value === '')) {
      errors.push(`Missing required argument: ${arg.name}`);
      continue;
    }

    if (value !== undefined && arg.validate) {
      const result = arg.validate(value);
      if (result !== true) {
        errors.push(typeof result === 'string' ? result : `Invalid value for ${arg.name}`);
      }
    }

    if (value !== undefined && arg.choices) {
      if (!arg.choices.includes(String(value))) {
        errors.push(`Invalid value for ${arg.name}. Must be one of: ${arg.choices.join(', ')}`);
      }
    }
  }

  return errors;
}

/**
 * Execute skill inline
 */
async function executeSkillInline(
  skill: SkillDefinition,
  ctx: SkillExecutionContext
): Promise<SkillExecutionResult> {
  const startTime = Date.now();

  try {
    // For inline execution, we simulate skill behavior
    // In a real implementation, this would execute the skill content
    const output_text: string[] = [];
    output_text.push(`Executing skill: ${skill.name}`);
    output_text.push(`Arguments: ${JSON.stringify(ctx.args, null, 2)}`);

    if (skill.content) {
      output_text.push(`\nSkill content preview: ${skill.content.slice(0, 200)}...`);
    }

    return {
      success: true,
      output: output_text.join('\n'),
      duration: Date.now() - startTime,
      toolsUsed: skill.allowedTools || [],
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - startTime,
    };
  }
}

/**
 * Execute skill in forked mode
 */
async function executeSkillForked(
  skill: SkillDefinition,
  ctx: SkillExecutionContext
): Promise<SkillExecutionResult> {
  const startTime = Date.now();

  return new Promise((resolve) => {
    const output_text: string[] = [];
    const errors: string[] = [];

    // Create a child process to execute the skill
    const child = spawn('node', ['-e', `
      console.log('Forked execution of skill: ${skill.name}');
      console.log('Arguments:', ${JSON.stringify(ctx.args)});
      console.log('Working directory: ${ctx.cwd}');
      console.log('Execution completed successfully');
    `], {
      cwd: ctx.cwd,
      env: { ...process.env, SKILL_MODE: 'forked' },
    });

    child.stdout.on('data', (data) => {
      output_text.push(data.toString());
    });

    child.stderr.on('data', (data) => {
      errors.push(data.toString());
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve({
          success: true,
          output: output_text.join(''),
          duration: Date.now() - startTime,
          toolsUsed: skill.allowedTools || [],
        });
      } else {
        resolve({
          success: false,
          error: errors.join('') || `Process exited with code ${code}`,
          duration: Date.now() - startTime,
        });
      }
    });

    child.on('error', (error) => {
      resolve({
        success: false,
        error: error.message,
        duration: Date.now() - startTime,
      });
    });
  });
}

/**
 * Execute a skill
 */
export async function executeSkill(
  skill: SkillDefinition,
  ctx: SkillExecutionContext
): Promise<SkillExecutionResult> {
  if (skill.executionMode === 'forked') {
    return executeSkillForked(skill, ctx);
  }
  return executeSkillInline(skill, ctx);
}

/**
 * Get skill categories with display names
 */
export function getSkillCategoryDisplayNames(): Record<SkillCategory, string> {
  return {
    core: 'Core Skills',
    code: 'Code Skills',
    utility: 'Utility Skills',
    productivity: 'Productivity Skills',
    debugging: 'Debugging Skills',
    workflow: 'Workflow Skills',
    advanced: 'Advanced Skills',
    custom: 'Custom Skills',
  };
}

/**
 * Get skill sources with display names
 */
export function getSkillSourceDisplayNames(): Record<SkillSource, string> {
  return {
    bundled: 'Built-in',
    project: 'Project',
    user: 'User',
    mcp: 'MCP Server',
  };
}
