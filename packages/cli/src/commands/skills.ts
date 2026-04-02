/**
 * mRoute CLI - Skills Command
 * List, execute, and manage skills
 */

import type { Command, CommandContext, CommandResult, SkillCategory } from '../types.js';
import { output } from '../output.js';
import {
  skillRegistry,
  initializeSkills,
  parseSkillArgs,
  validateSkillArgs,
  executeSkill,
  getSkillCategoryDisplayNames,
  getSkillSourceDisplayNames,
} from '../skills.js';

/**
 * List all available skills
 */
async function listSkillsAction(ctx: CommandContext): Promise<CommandResult> {
  await initializeSkills(ctx.cwd);

  const category = ctx.flags.category as SkillCategory | undefined;
  const source = ctx.flags.source as string | undefined;
  const activeOnly = ctx.flags.active as boolean ?? false;
  const json = ctx.flags.json as boolean ?? false;

  let skills = skillRegistry.list(category);

  if (source) {
    skills = skills.filter(s => s.source === source);
  }

  if (activeOnly) {
    skills = skills.filter(s => {
      if (s.source === 'bundled') return true;
      return s.isActive || skillRegistry.findActive(ctx.cwd).includes(s);
    });
  }

  if (skills.length === 0) {
    output.printInfo('No skills found');
    output.printInfo('Project skills can be added in .claude/skills/');
    output.printInfo('User skills can be added in ~/.claude/skills/');
    return { success: true };
  }

  if (json) {
    return { success: true, data: skills };
  }

  // Group by category
  const categories = getSkillCategoryDisplayNames();
  const byCategory = new Map<SkillCategory, typeof skills>();

  for (const skill of skills) {
    const cat = skill.category;
    if (!byCategory.has(cat)) {
      byCategory.set(cat, []);
    }
    byCategory.get(cat)!.push(skill);
  }

  output.writeln();
  output.writeln(output.bold('AVAILABLE SKILLS'));
  output.writeln();

  const sourceLabels = getSkillSourceDisplayNames();

  for (const [cat, catSkills] of byCategory) {
    output.writeln(output.bold(`${categories[cat]}:`));

    output.printTable({
      columns: [
        { key: 'name', header: 'Name' },
        { key: 'source', header: 'Source' },
        { key: 'mode', header: 'Mode' },
        { key: 'description', header: 'Description', width: 40 },
      ],
      data: catSkills.map(s => ({
        name: output.highlight(s.name),
        source: sourceLabels[s.source],
        mode: s.executionMode,
        description: s.description.slice(0, 37) + (s.description.length > 37 ? '...' : ''),
      })),
    });

    output.writeln();
  }

  output.writeln(output.dim(`Total: ${skills.length} skills`));
  output.writeln(output.dim('Run "mroute skills info <name>" for skill details'));
  output.writeln();

  return { success: true };
}

/**
 * Show detailed information about a skill
 */
async function infoSkillAction(ctx: CommandContext): Promise<CommandResult> {
  await initializeSkills(ctx.cwd);

  const skillName = ctx.args[0];
  if (!skillName) {
    output.printError('Skill name required');
    output.printInfo('Usage: mroute skills info <name>');
    return { success: false, exitCode: 1 };
  }

  const skill = skillRegistry.get(skillName);
  if (!skill) {
    output.printError(`Skill not found: ${skillName}`);
    return { success: false, exitCode: 1 };
  }

  const sourceLabels = getSkillSourceDisplayNames();

  output.writeln();
  output.writeln(output.bold(skill.name));
  output.writeln(skill.description);
  output.writeln();

  output.writeln(output.bold('DETAILS:'));
  output.writeln(`  Category: ${skill.category}`);
  output.writeln(`  Source: ${sourceLabels[skill.source]}`);
  output.writeln(`  Version: ${skill.version || '1.0.0'}`);
  output.writeln(`  Execution: ${skill.executionMode}`);
  if (skill.author) {
    output.writeln(`  Author: ${skill.author}`);
  }
  if (skill.filePath) {
    output.writeln(`  Location: ${skill.filePath}`);
  }
  output.writeln();

  if (skill.arguments && skill.arguments.length > 0) {
    output.writeln(output.bold('ARGUMENTS:'));
    for (const arg of skill.arguments) {
      const flags: string[] = [];
      if (arg.required) flags.push('required');
      if (arg.default !== undefined) flags.push(`default: ${arg.default}`);
      if (arg.choices) flags.push(`choices: ${arg.choices.join(', ')}`);

      const flagStr = flags.length > 0 ? ` (${flags.join(', ')})` : '';
      output.writeln(`  ${output.highlight(arg.name)}${flagStr}`);
      output.writeln(`    ${arg.description}`);
      output.writeln(`    Type: ${arg.type}`);
      output.writeln();
    }
  }

  if (skill.allowedTools && skill.allowedTools.length > 0) {
    output.writeln(output.bold('ALLOWED TOOLS:'));
    output.writeln(`  ${skill.allowedTools.join(', ')}`);
    output.writeln();
  }

  if (skill.conditions && skill.conditions.length > 0) {
    output.writeln(output.bold('ACTIVATION CONDITIONS:'));
    for (const condition of skill.conditions) {
      if (condition.type === 'path' && condition.pattern) {
        output.writeln(`  Path matches: ${condition.pattern}`);
      } else if (condition.type === 'file') {
        output.writeln(`  File exists: ${condition.pattern}`);
      } else if (condition.type === 'env' && condition.value) {
        output.writeln(`  Environment: ${condition.value}`);
      } else if (condition.type === 'always') {
        output.writeln(`  Always active`);
      }
    }
    output.writeln();
  }

  return { success: true };
}

/**
 * Execute a skill
 */
async function executeSkillAction(ctx: CommandContext): Promise<CommandResult> {
  await initializeSkills(ctx.cwd);

  const skillName = ctx.args[0];
  if (!skillName) {
    output.printError('Skill name required');
    output.printInfo('Usage: mroute skills exec <name> [args...]');
    return { success: false, exitCode: 1 };
  }

  const skill = skillRegistry.get(skillName);
  if (!skill) {
    output.printError(`Skill not found: ${skillName}`);
    return { success: false, exitCode: 1 };
  }

  // Parse arguments
  const skillArgs = parseSkillArgs(skill, ctx.args.slice(1));

  // Validate arguments
  const errors = validateSkillArgs(skill, skillArgs);
  if (errors.length > 0) {
    output.printError('Invalid arguments:');
    for (const error of errors) {
      output.writeln(`  - ${error}`);
    }
    return { success: false, exitCode: 1 };
  }

  output.printInfo(`Executing skill: ${skill.name}`);
  output.printInfo(`Mode: ${skill.executionMode}`);

  // Execute the skill
  const result = await executeSkill(skill, {
    args: skillArgs,
    cwd: ctx.cwd,
    interactive: ctx.interactive,
    allowedTools: skill.allowedTools || [],
    onProgress: (message) => {
      output.printInfo(message);
    },
  });

  if (result.success) {
    output.printSuccess(`Skill executed successfully (${result.duration}ms)`);
    if (result.output) {
      output.writeln();
      output.writeln(result.output);
    }
    if (result.toolsUsed && result.toolsUsed.length > 0) {
      output.writeln(output.dim(`\nTools used: ${result.toolsUsed.join(', ')}`));
    }
    return { success: true, data: result };
  } else {
    output.printError(`Skill execution failed (${result.duration}ms)`);
    if (result.error) {
      output.writeln(result.error);
    }
    return { success: false, exitCode: 1 };
  }
}

/**
 * Run a skill directly (no subcommand)
 */
async function runSkillDirectly(ctx: CommandContext): Promise<CommandResult> {
  if (ctx.args.length === 0) {
    // No args - show status
    await initializeSkills(ctx.cwd);
    const activeSkills = skillRegistry.findActive(ctx.cwd);
    output.printInfo(`Active skills: ${activeSkills.length}`);
    output.printInfo(`Run "mroute skills list" to see all skills`);
    return { success: true };
  }

  // First arg is skill name, rest are skill args
  const skillName = ctx.args[0] ?? '';
  const skillArgs = ctx.args.slice(1);

  if (skillName === '') {
    output.printError('Skill name is required');
    return { success: false, exitCode: 1 };
  }

  // Reconstruct context with skill name removed
  const newCtx: CommandContext = {
    ...ctx,
    args: [skillName, ...skillArgs],
  };

  return executeSkillAction(newCtx);
}

/**
 * Show active skills for current directory
 */
async function activeSkillsAction(ctx: CommandContext): Promise<CommandResult> {
  await initializeSkills(ctx.cwd);

  const activeSkills = skillRegistry.findActive(ctx.cwd);
  const json = ctx.flags.json as boolean ?? false;

  if (activeSkills.length === 0) {
    output.printInfo('No active skills for current directory');
    output.printInfo('Skills are activated based on path conditions or always active');
    return { success: true };
  }

  if (json) {
    return { success: true, data: activeSkills };
  }

  output.writeln();
  output.writeln(output.bold('ACTIVE SKILLS'));
  output.writeln(output.dim(`Current directory: ${ctx.cwd}`));
  output.writeln();

  output.printTable({
    columns: [
      { key: 'name', header: 'Name' },
      { key: 'category', header: 'Category' },
      { key: 'source', header: 'Source' },
      { key: 'description', header: 'Description', width: 40 },
    ],
    data: activeSkills.map(s => ({
      name: output.highlight(s.name),
      category: s.category,
      source: s.source,
      description: s.description.slice(0, 37) + (s.description.length > 37 ? '...' : ''),
    })),
  });

  output.writeln();
  output.writeln(output.dim(`Total: ${activeSkills.length} active skills`));
  output.writeln();

  return { success: true };
}

export const skillsCommand: Command = {
  name: 'skills',
  description: 'List, execute, and manage skills',
  category: 'core',
  aliases: ['skill', 'sk'],
  options: [
    { name: 'category', short: 'c', description: 'Filter by category', type: 'string' },
    { name: 'source', short: 's', description: 'Filter by source', type: 'string' },
    { name: 'active', short: 'a', description: 'Show only active skills', type: 'boolean' },
    { name: 'json', short: 'j', description: 'Output in JSON', type: 'boolean' },
  ],
  subcommands: [
    {
      name: 'list',
      description: 'List all available skills',
      aliases: ['ls'],
      options: [
        { name: 'category', short: 'c', description: 'Filter by category', type: 'string' },
        { name: 'source', short: 's', description: 'Filter by source', type: 'string' },
        { name: 'active', short: 'a', description: 'Show only active skills', type: 'boolean' },
        { name: 'json', short: 'j', description: 'Output in JSON', type: 'boolean' },
      ],
      action: listSkillsAction,
    },
    {
      name: 'info',
      description: 'Show detailed skill information',
      aliases: ['show', 'details'],
      action: infoSkillAction,
    },
    {
      name: 'exec',
      description: 'Execute a skill',
      aliases: ['run', 'execute', 'do'],
      action: executeSkillAction,
    },
    {
      name: 'active',
      description: 'Show skills active in current directory',
      aliases: ['context'],
      options: [
        { name: 'json', short: 'j', description: 'Output in JSON', type: 'boolean' },
      ],
      action: activeSkillsAction,
    },
  ],
  examples: [
    { command: 'mroute skills list', description: 'List all skills' },
    { command: 'mroute skills list -c code', description: 'List code skills' },
    { command: 'mroute skills info simplify', description: 'Show skill details' },
    { command: 'mroute skills exec debug --issue "error message"', description: 'Execute a skill' },
    { command: 'mroute skills exec lorem-ipsum --paragraphs 5', description: 'Generate text' },
    { command: 'mroute skills active', description: 'Show active skills' },
  ],
  action: runSkillDirectly,
};
