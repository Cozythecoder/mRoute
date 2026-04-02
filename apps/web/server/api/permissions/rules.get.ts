/**
 * GET /api/permissions/rules
 * List all permission rules
 */

import { PermissionManager, FilePermissionStorage } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const query = getQuery(event);
    const type = query.type as string | undefined;

    let rules = await manager.getRules();

    if (type) {
      rules = rules.filter(r => r.type === type);
    }

    return {
      count: rules.length,
      rules: rules.sort((a, b) => b.priority - a.priority),
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch permission rules',
    });
  }
});
