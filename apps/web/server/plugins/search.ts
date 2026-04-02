/**
 * Search Index Plugin
 * Initializes search indexing on server startup
 */

import { initializeSearchIndex } from '../utils/search/index';
import { getActivityStore } from '../utils/activity';
import { getDashboardStorage } from '../utils/storage';

export default defineNitroPlugin(async (nitroApp) => {
  console.log('[Search Plugin] Initializing search index...');

  try {
    // Get stores
    const activityStore = getActivityStore();
    const dashboardStorage = await getDashboardStorage();

    // Initialize search index
    const searchManager = await initializeSearchIndex(
      process.cwd(),
      activityStore,
      dashboardStorage
    );

    // Subscribe to activity events for real-time indexing
    const originalAdd = activityStore.add.bind(activityStore);
    activityStore.add = (
      type: Parameters<typeof activityStore.add>[0],
      status: Parameters<typeof activityStore.add>[1],
      message: Parameters<typeof activityStore.add>[2],
      metadata?: Parameters<typeof activityStore.add>[3],
      options?: Parameters<typeof activityStore.add>[4]
    ) => {
      const activity = originalAdd(type, status, message, metadata, options);

      // Index the new activity asynchronously
      searchManager.addActivity(activity).catch((error: unknown) => {
        console.error('[Search Plugin] Failed to index activity:', error);
      });

      return activity;
    };

    console.log('[Search Plugin] Search index initialized successfully');
  } catch (error) {
    console.error('[Search Plugin] Failed to initialize search index:', error);
  }

  // Clean up on shutdown
  nitroApp.hooks.hook('close', () => {
    console.log('[Search Plugin] Shutting down search index...');
  });
});
