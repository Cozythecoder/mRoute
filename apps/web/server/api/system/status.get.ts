/**
 * GET /api/system/status - Live system and provider health
 */

import { exec } from 'node:child_process';
import * as os from 'node:os';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { MRoute, type LLMProvider } from 'mroute';
import { ProviderManager } from '@mroute/core';
import {
  getDashboardStorage,
  type SystemStatus,
  type ProviderHealth,
} from '~/server/utils/storage';

declare global {
  var __mrouteWebApiRuntime:
    | Promise<{ client: MRoute; manager: ProviderManager }>
    | undefined;
}

const execAsync = promisify(exec);

async function getRuntime(): Promise<{ client: MRoute; manager: ProviderManager }> {
  if (!globalThis.__mrouteWebApiRuntime) {
    globalThis.__mrouteWebApiRuntime = (async () => {
      const client = new MRoute();
      await client.initialize();

      return {
        client,
        manager: client.getManager(),
      };
    })().catch((error) => {
      globalThis.__mrouteWebApiRuntime = undefined;
      throw error;
    });
  }

  return globalThis.__mrouteWebApiRuntime;
}

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const startedAt = Date.now();

  try {
    const [databaseCheck, apiCheck, cliCheck, resources, providers] = await Promise.all([
      checkDatabase(),
      checkAPI(),
      checkCLI(),
      getSystemResources(),
      checkProviders(),
    ]);

    const status: SystemStatus = {
      timestamp: new Date().toISOString(),
      healthy:
        databaseCheck.healthy &&
        apiCheck.healthy &&
        providers.every((provider) => provider.healthy),
      checks: {
        database: databaseCheck,
        api: { ...apiCheck, latency: Date.now() - startedAt },
        cli: cliCheck,
      },
      resources,
      providers,
    };

    const storage = await getDashboardStorage();
    await storage.saveSystemStatus(status);

    return status;
  } catch (error) {
    return {
      timestamp: new Date().toISOString(),
      healthy: false,
      checks: {
        database: { healthy: false, latency: 0, error: 'Storage health check failed' },
        api: {
          healthy: false,
          latency: Date.now() - startedAt,
          error: error instanceof Error ? error.message : 'Provider runtime unavailable',
        },
        cli: { healthy: false, error: 'CLI health check failed' },
      },
      resources: await getSystemResources(),
      providers: [],
    } satisfies SystemStatus;
  }
});

async function checkDatabase(): Promise<{ healthy: boolean; latency: number; error?: string }> {
  const startedAt = Date.now();

  try {
    const storage = await getDashboardStorage();
    await Promise.all([storage.listProviderConfigs(), storage.listModelCache(), storage.getSystemStatus()]);

    return {
      healthy: true,
      latency: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      healthy: false,
      latency: Date.now() - startedAt,
      error: error instanceof Error ? error.message : 'Storage check failed',
    };
  }
}

async function checkAPI(): Promise<{ healthy: boolean; latency: number; error?: string }> {
  const startedAt = Date.now();

  try {
    const { manager } = await getRuntime();
    const providerCount = manager.getAllProviders().length;

    if (providerCount === 0) {
      return {
        healthy: false,
        latency: Date.now() - startedAt,
        error: 'No live providers are configured',
      };
    }

    return {
      healthy: true,
      latency: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      healthy: false,
      latency: Date.now() - startedAt,
      error: error instanceof Error ? error.message : 'mRoute runtime check failed',
    };
  }
}

async function checkCLI(): Promise<{ healthy: boolean; version?: string; error?: string }> {
  try {
    const { stdout } = await execAsync('which mroute || true');
    if (!stdout.trim()) {
      return { healthy: false, error: 'mroute CLI binary not found in PATH' };
    }

    const { stdout: versionOutput } = await execAsync('mroute --version || true');
    return {
      healthy: true,
      version: versionOutput.trim() || 'unknown',
    };
  } catch (error) {
    return {
      healthy: false,
      error: error instanceof Error ? error.message : 'CLI check failed',
    };
  }
}

async function getSystemResources(): Promise<SystemStatus['resources']> {
  let cpuUsage = 0;
  const cores = os.cpus().length;

  try {
    if (process.platform === 'darwin') {
      const { stdout } = await execAsync("ps -A -o %cpu | awk 'NR>1 {s+=$1} END {print s}'");
      cpuUsage = Math.min((parseFloat(stdout.trim()) || 0) / Math.max(cores, 1), 100);
    } else if (process.platform === 'linux') {
      const { stdout } = await execAsync("top -bn1 | grep 'Cpu(s)' | awk '{print $2}' | cut -d'%' -f1");
      cpuUsage = parseFloat(stdout.trim()) || 0;
    } else {
      cpuUsage = Math.min((os.loadavg()[0] / Math.max(cores, 1)) * 100, 100);
    }
  } catch {
    cpuUsage = Math.min((os.loadavg()[0] / Math.max(cores, 1)) * 100, 100);
  }

  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = totalMemory - freeMemory;

  let diskTotal = 1;
  let diskUsed = 0;

  try {
    const { stdout } = await execAsync(`df -k "${homedir()}" | tail -1 | awk '{print $2, $3}'`);
    const [total, used] = stdout
      .trim()
      .split(/\s+/)
      .map((value) => parseInt(value, 10) * 1024);

    if (Number.isFinite(total) && Number.isFinite(used) && total > 0) {
      diskTotal = total;
      diskUsed = used;
    }
  } catch {
    diskTotal = 1;
    diskUsed = 0;
  }

  return {
    cpu: {
      usage: Math.round(cpuUsage * 10) / 10,
      cores,
    },
    memory: {
      used: usedMemory,
      total: totalMemory,
      percentage: Math.round((usedMemory / totalMemory) * 1000) / 10,
    },
    disk: {
      used: diskUsed,
      total: diskTotal,
      percentage: diskTotal > 0 ? Math.round((diskUsed / diskTotal) * 1000) / 10 : 0,
    },
  };
}

async function checkProviders(): Promise<ProviderHealth[]> {
  try {
    const { manager } = await getRuntime();

    return Promise.all(
      manager.getAllProviders().map(async (provider) => {
        const startedAt = Date.now();

        try {
          const [health, rawModels] = await Promise.all([
            provider.healthCheck(),
            provider.listModels().catch(() => []),
          ]);

          return {
            name: provider.name as LLMProvider,
            healthy: health.healthy,
            latency: Date.now() - startedAt,
            error: health.error,
            lastChecked: new Date().toISOString(),
            modelsAvailable: Array.isArray(rawModels) ? rawModels.length : 0,
          };
        } catch (error) {
          return {
            name: provider.name as LLMProvider,
            healthy: false,
            latency: Date.now() - startedAt,
            error: error instanceof Error ? error.message : 'Provider health check failed',
            lastChecked: new Date().toISOString(),
          };
        }
      }),
    );
  } catch {
    return [];
  }
}
