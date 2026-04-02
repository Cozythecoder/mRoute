/**
 * Skills List API Endpoint
 * GET /api/skills/list - List all available skills
 */

export default defineEventHandler(async (event) => {
  try {
    // @ts-ignore - Module resolution at runtime
    const { skillRegistry, initializeSkills, getSkillCategoryDisplayNames, getSkillSourceDisplayNames } = await import('@mroute/cli') as any;

    const query = getQuery(event);
    const category = query.category as string | undefined;
    const source = query.source as string | undefined;
    const activeOnly = query.active === 'true';

    // Initialize skills registry
    const cwd = process.cwd();
    await initializeSkills(cwd);

    let skills = skillRegistry.list(category as any);

    if (source) {
      skills = skills.filter((s: any) => s.source === source);
    }

    if (activeOnly) {
      skills = skills.filter((s: any) => {
        if (s.source === 'bundled') return true;
        return s.isActive || skillRegistry.findActive(cwd).includes(s);
      });
    }

    const categories = getSkillCategoryDisplayNames();
    const sources = getSkillSourceDisplayNames();

    // Group skills by category
    const byCategory: Record<string, typeof skills> = {};
    for (const skill of skills) {
      if (!byCategory[skill.category]) {
        byCategory[skill.category] = [];
      }
      byCategory[skill.category]!.push(skill);
    }

    return {
      success: true,
      data: {
        skills: skills.map((s: any) => ({
          name: s.name,
          description: s.description,
          category: s.category,
          categoryDisplay: categories[s.category],
          source: s.source,
          sourceDisplay: sources[s.source],
          version: s.version || '1.0.0',
          executionMode: s.executionMode,
          hasArguments: (s.arguments?.length || 0) > 0,
          argumentCount: s.arguments?.length || 0,
          hasConditions: (s.conditions?.length || 0) > 0,
          isActive: s.isActive || s.source === 'bundled',
        })),
        byCategory,
        total: skills.length,
        categories: Object.keys(byCategory).map(cat => ({
          id: cat,
          name: categories[cat as any],
          count: byCategory[cat]?.length || 0,
        })),
      },
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to list skills: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
