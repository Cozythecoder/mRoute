/**
 * POST /api/workflows/init
 * Initialize sample workflows
 */

import { getWorkflowEngine } from '../../utils/workflow-engine';
import { initializeSampleWorkflows, sampleWorkflows } from '../../utils/workflow-samples';

export default defineEventHandler(async (event) => {
  if (event.node.req.method !== 'POST') {
    throw createError({
      statusCode: 405,
      statusMessage: 'Method not allowed',
    });
  }

  try {
    const engine = await getWorkflowEngine();
    await initializeSampleWorkflows(engine);

    return {
      success: true,
      message: 'Sample workflows initialized successfully',
      workflows: sampleWorkflows.map(w => ({
        id: w.id,
        name: w.name,
        description: w.description,
      })),
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to initialize workflows',
    });
  }
});
