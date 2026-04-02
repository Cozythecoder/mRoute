/**
 * Skills Execute API Endpoint
 * POST /api/skills/execute - Execute a skill with arguments
 */

export default defineEventHandler(async (event) => {
  try {
    // @ts-ignore - Module resolution at runtime
    const { skillRegistry, initializeSkills, parseSkillArgs, validateSkillArgs, executeSkill } = await import('@mroute/cli') as any;

    const body = await readBody(event);
    const { name, args = {} } = body;

    if (!name) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Skill name is required',
      });
    }

    // Initialize skills registry
    const cwd = process.cwd();
    await initializeSkills(cwd);

    const skill = skillRegistry.get(name);

    if (!skill) {
      throw createError({
        statusCode: 404,
        statusMessage: `Skill not found: ${name}`,
      });
    }

    // Validate arguments
    const errors = validateSkillArgs(skill, args);
    if (errors.length > 0) {
      throw createError({
        statusCode: 400,
        statusMessage: `Invalid arguments: ${errors.join(', ')}`,
      });
    }

    // Execute the skill
    const result = await executeSkill(skill, {
      args,
      cwd,
      interactive: false,
      allowedTools: skill.allowedTools || [],
    });

    return {
      success: result.success,
      data: {
        skillName: skill.name,
        executionMode: skill.executionMode,
        output: result.output,
        error: result.error,
        data: result.data,
        duration: result.duration,
        toolsUsed: result.toolsUsed,
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to execute skill: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
