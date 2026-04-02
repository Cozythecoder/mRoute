/**
 * PUT /api/permissions/rules/:id
 * Update an existing permission rule
 */

import { PermissionManager, FilePermissionStorage, type PermissionDecision } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const id = getRouterParam(event, 'id');
    if (!id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Rule ID is required',
      });
    }

    const body = await readBody(event);
    const {
      name,
      pattern,
      decision,
      description,
      enabled,
      priority,
      expiresAt,
    } = body;

    const updates: Parameters<typeof manager.updateRule>[1] = {};
    if (name !== undefined) updates.name = name;
    if (pattern !== undefined) updates.pattern = pattern;
    if (decision !== undefined && ['allow', 'deny', 'ask'].includes(decision)) {
      updates.decision = decision as PermissionDecision;
    }
    if (description !== undefined) updates.description = description;
    if (enabled !== undefined) updates.enabled = enabled;
    if (priority !== undefined) updates.priority = priority;
    if (expiresAt !== undefined) updates.expiresAt = expiresAt;

    const rule = await manager.updateRule(id, updates);

    if (!rule) {
      throw createError({
        statusCode: 404,
        statusMessage: `Rule with ID "${id}" not found`,
      });
    }

    return {
      success: true,
      rule,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to update permission rule',
    });
  }
});
