/**
 * Activity Types - Client-safe exports
 * Re-export types from server/utils/activity for client-side use
 */

// Re-export the type using 'export type' which is safe for client
export type {
  SystemActivity,
  ActivityType,
  ActivityStatus,
  ActivityMetadata,
  ActivityQuery,
  ActivityStats,
} from '../server/utils/activity';
