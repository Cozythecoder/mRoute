/**
 * Database initialization plugin for Nuxt/Nitro
 * Initializes the storage system and runs migrations on server startup
 */

import { initializeDatabase } from '../utils/migrations';

export default defineNitroPlugin(async () => {
  // Initialize database and run migrations
  const result = await initializeDatabase();

  if (result.success) {
    console.log(
      `[Database] Ready (${result.mode}) - Schema v${result.version}`
    );
  } else {
    console.error('[Database] Initialization failed:', result.error);
    // Don't throw - the system will fall back to JSON storage
  }
});
