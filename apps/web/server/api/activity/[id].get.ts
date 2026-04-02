import { getActivityStore } from '../../utils/activity';

const activityStore = getActivityStore();

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id;

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Activity ID is required',
    });
  }

  try {
    const activity = activityStore.getById(id);

    if (!activity) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Activity not found',
      });
    }

    return activity;

  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Activity Detail API Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get activity',
    });
  }
});
