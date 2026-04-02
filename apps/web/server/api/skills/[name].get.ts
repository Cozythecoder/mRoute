/**
 * Skills Detail API Endpoint
 * GET /api/skills/:name - Get skill details
 */

export default defineEventHandler(async (event) => {
  try {
    // @ts-ignore - Module resolution at runtime
    const { skillRegistry, initializeSkills, getSkillCategoryDisplayNames, getSkillSourceDisplayNames } = await import('@mroute/cli') as any;

    const name = getRouterParam(event, 'name');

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

    const categories = getSkillCategoryDisplayNames();
    const sources = getSkillSourceDisplayNames();

    return {
      success: true,
      data: {
        name: skill.name,
        description: skill.description,
        category: skill.category,
        categoryDisplay: categories[skill.category],
        source: skill.source,
        sourceDisplay: sources[skill.source],
        version: skill.version || '1.0.0',
        author: skill.author,
        executionMode: skill.executionMode,
        mcpServer: skill.mcpServer,
        filePath: skill.filePath,
        isActive: skill.isActive || skill.source === 'bundled',
        arguments: skill.arguments?.map((arg: any) => ({
          name: arg.name,
          description: arg.description,
          type: arg.type,
          required: arg.required ?? false,
          default: arg.default,
          choices: arg.choices,
        })),
        allowedTools: skill.allowedTools || [],
        conditions: skill.conditions?.map((c: any) => ({
          type: c.type,
          pattern: c.pattern,
          value: c.value,
        })),
        content: skill.content ? skill.content.slice(0, 1000) : undefined,
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to get skill details: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
