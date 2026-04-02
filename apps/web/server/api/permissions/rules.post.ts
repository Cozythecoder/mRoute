/**
 * POST /api/permissions/rules
 * Add a new permission rule
 */

import { PermissionManager, FilePermissionStorage, type PermissionDecision, type PermissionRuleType } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const body = await readBody(event);
    const {
      name,
      type,
      pattern,
      decision,
      description,
      priority = 0,
      scope = 'project',
      enabled = true,
    } = body;

    // Validation
    if (!name || typeof name !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Rule name is required',
      });
    }

    if (!type || !['tool', 'path', 'glob', 'command'].includes(type)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Valid rule type is required (tool, path, glob, command)',
      });
    }

    if (!pattern || typeof pattern !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Pattern is required',
      });
    }

    if (!decision || !['allow', 'deny', 'ask'].includes(decision)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Valid decision is required (allow, deny, ask)',
      });
    }

    const rule = await manager.addRule({
      name,
      type: type as PermissionRuleType,
      pattern,
      decision: decision as PermissionDecision,
      description,
      enabled,
      scope: scope as 'global' | 'project' | 'session',
      priority,
    });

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
      statusMessage: error instanceof Error ? error.message : 'Failed to add permission rule',
    });
  }
});
