import type { SystemActivity, ActivityType } from '~/server/utils/activity';

export interface UseActivityOptions {
  limit?: number;
  types?: ActivityType[];
  autoRefresh?: boolean;
  refreshInterval?: number;
}

export function useActivity(options: UseActivityOptions = {}) {
  const {
    limit = 20,
    types,
    autoRefresh = true,
    refreshInterval = 30000,
  } = options;

  const activities = ref<SystemActivity[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchActivities() {
    loading.value = true;
    error.value = null;

    try {
      const queryParams = new URLSearchParams();
      queryParams.set('limit', String(limit));
      if (types && types.length > 0) {
        queryParams.set('types', types.join(','));
      }

      const data = await $fetch<{ activities: SystemActivity[]; total: number }>(
        `/api/activity?${queryParams.toString()}`
      );

      activities.value = data.activities;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to fetch activities';
      console.error('[useActivity] Failed to fetch activities:', err);
    } finally {
      loading.value = false;
    }
  }

  // Auto-refresh
  let interval: ReturnType<typeof setInterval> | null = null;

  onMounted(() => {
    fetchActivities();

    if (autoRefresh) {
      interval = setInterval(fetchActivities, refreshInterval);
    }
  });

  onUnmounted(() => {
    if (interval) {
      clearInterval(interval);
    }
  });

  return {
    activities,
    loading,
    error,
    refresh: fetchActivities,
  };
}

export function useActivityStats(timeRange?: { hours?: number; days?: number }) {
  const stats = ref({
    total: 0,
    byType: {} as Record<ActivityType, number>,
    byStatus: {} as Record<string, number>,
    last24Hours: 0,
    last7Days: 0,
  });
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function fetchStats() {
    loading.value = true;
    error.value = null;

    try {
      const queryParams = new URLSearchParams();
      if (timeRange?.hours) {
        queryParams.set('hours', String(timeRange.hours));
      } else if (timeRange?.days) {
        queryParams.set('days', String(timeRange.days));
      }

      const data = await $fetch<{ stats: typeof stats.value; generatedAt: number }>(
        `/api/activity/stats?${queryParams.toString()}`
      );

      stats.value = data.stats;
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to fetch activity stats';
      console.error('[useActivityStats] Failed to fetch stats:', err);
    } finally {
      loading.value = false;
    }
  }

  onMounted(fetchStats);

  return {
    stats,
    loading,
    error,
    refresh: fetchStats,
  };
}
