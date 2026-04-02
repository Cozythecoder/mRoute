/**
 * System Status Utility - Real-time system monitoring
 * Provides CPU, memory, and process information
 */

import { cpus, totalmem, freemem, loadavg, hostname, platform, release, uptime, type CpuInfo } from 'node:os';
import { execSync } from 'node:child_process';

// =============================================================================
// Types
// =============================================================================

export interface SystemMetrics {
  timestamp: number;
  hostname: string;
  platform: string;
  release: string;
  uptime: number;

  // CPU
  cpu: {
    count: number;
    model: string;
    speed: number; // MHz
    loadAverage: number[]; // 1, 5, 15 min
    usagePercent: number; // Calculated
  };

  // Memory
  memory: {
    total: number; // bytes
    free: number; // bytes
    used: number; // bytes
    usedPercent: number;
    totalGB: number;
    usedGB: number;
    freeGB: number;
  };

  // Process info
  processes: {
    total: number;
    running: number;
    sleeping: number;
  };
}

export interface AgentProcess {
  pid: number;
  ppid: number;
  command: string;
  cpu: number;
  memory: number;
  status: 'running' | 'sleeping' | 'zombie' | 'stopped';
  started: string;
  elapsed: string;
}

export interface ProviderStatus {
  name: string;
  status: 'online' | 'offline' | 'degraded' | 'error';
  lastCheck: number;
  responseTime?: number;
  error?: string;
  models?: number;
  healthy: boolean;
}

export interface SystemStatus {
  timestamp: number;
  metrics: SystemMetrics;
  agents: {
    total: number;
    running: number;
    processes: AgentProcess[];
  };
  providers: ProviderStatus[];
  health: {
    overall: 'healthy' | 'warning' | 'critical';
    cpu: 'healthy' | 'warning' | 'critical';
    memory: 'healthy' | 'warning' | 'critical';
    agents: 'healthy' | 'warning' | 'critical';
  };
}

// =============================================================================
// CPU Usage Calculation
// =============================================================================

interface CpuTime {
  user: number;
  nice: number;
  sys: number;
  idle: number;
  irq: number;
}

let lastCpuTimes: CpuTime | null = null;
let lastCpuCheck = 0;

function calculateCpuUsage(): number {
  try {
    // Get CPU times - platform specific
    const platform_name = platform();

    if (platform_name === 'darwin') {
      // macOS: use iostat
      try {
        const output = execSync('iostat -c 1 1', { encoding: 'utf-8', timeout: 1000 });
        const lines = output.trim().split('\n');
        const lastLine = lines[lines.length - 1];
        const parts = lastLine.trim().split(/\s+/);
        if (parts.length >= 3) {
          // idle is typically the last significant value
          const idle = parseFloat(parts[parts.length - 1] || '0');
          if (!isNaN(idle)) {
            return Math.max(0, Math.min(100, 100 - idle));
          }
        }
      } catch {
        // Fall through to loadavg method
      }
    } else if (platform_name === 'linux') {
      // Linux: use /proc/stat
      try {
        const stat = execSync('cat /proc/stat | head -1', { encoding: 'utf-8' });
        const parts = stat.split(/\s+/).slice(1).map(Number);
        if (parts.length >= 4) {
          const user = parts[0] || 0;
          const nice = parts[1] || 0;
          const system = parts[2] || 0;
          const idle = parts[3] || 0;
          const iowait = parts[4] || 0;
          const irq = parts[5] || 0;
          const softirq = parts[6] || 0;

          const total = user + nice + system + idle + iowait + irq + softirq;
          const totalIdle = idle + iowait;

          if (lastCpuTimes) {
            const totalDiff = total - (lastCpuTimes.user + lastCpuTimes.nice + lastCpuTimes.sys + lastCpuTimes.idle + lastCpuTimes.irq);
            const idleDiff = totalIdle - lastCpuTimes.idle;

            if (totalDiff > 0) {
              const usage = ((totalDiff - idleDiff) / totalDiff) * 100;
              lastCpuTimes = { user, nice, sys: system, idle: totalIdle, irq: irq + softirq };
              return Math.max(0, Math.min(100, usage));
            }
          }

          lastCpuTimes = { user, nice, sys: system, idle: totalIdle, irq: irq + softirq };
          lastCpuCheck = Date.now();
        }
      } catch {
        // Fall through to loadavg method
      }
    }

    // Fallback: estimate from load average
    const load = loadavg();
    const cores = cpus().length;
    const loadPercent = (load[0]! / cores) * 100;
    return Math.max(0, Math.min(100, loadPercent));
  } catch {
    // Final fallback
    return 0;
  }
}

// =============================================================================
// Process Information
// =============================================================================

function getProcessCount(): { total: number; running: number; sleeping: number } {
  try {
    const platform_name = platform();

    if (platform_name === 'darwin') {
      // macOS
      const output = execSync('ps -A -o state= | wc -l && ps -A -o state= | grep -c "R" && ps -A -o state= | grep -c "S"', {
        encoding: 'utf-8',
        timeout: 2000,
      });
      const [total, running, sleeping] = output.trim().split('\n').map(l => parseInt(l.trim()) || 0);
      return { total, running, sleeping };
    } else if (platform_name === 'linux') {
      // Linux
      const output = execSync('ps -A -o state= | wc -l && ps -A -o state= | grep -c "R" && ps -A -o state= | grep -c "S"', {
        encoding: 'utf-8',
        timeout: 2000,
      });
      const [total, running, sleeping] = output.trim().split('\n').map(l => parseInt(l.trim()) || 0);
      return { total, running, sleeping };
    }
  } catch {
    // Ignore errors
  }

  return { total: 0, running: 0, sleeping: 0 };
}

function getAgentProcesses(): AgentProcess[] {
  try {
    const platform_name = platform();

    if (platform_name === 'darwin') {
      // macOS: look for node processes related to agents
      const output = execSync(
        'ps aux | grep -E "(node|agent)" | grep -v grep | head -20 || true',
        { encoding: 'utf-8', timeout: 2000 }
      );

      return output
        .trim()
        .split('\n')
        .filter(line => line.trim())
        .map(line => {
          const parts = line.trim().split(/\s+/);
          // ps aux format: USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND
          if (parts.length >= 11) {
            return {
              pid: parseInt(parts[1] || '0', 10),
              ppid: 0, // Not easily available on macOS without extra flags
              command: parts.slice(10).join(' ').slice(0, 100),
              cpu: parseFloat(parts[2] || '0'),
              memory: parseFloat(parts[3] || '0'),
              status: (parts[7] || '').includes('R') ? 'running' : 'sleeping',
              started: parts[8] || '',
              elapsed: parts[9] || '',
            };
          }
          return null;
        })
        .filter((p): p is AgentProcess => p !== null);
    } else if (platform_name === 'linux') {
      // Linux: similar approach
      const output = execSync(
        'ps aux | grep -E "(node|agent)" | grep -v grep | head -20 || true',
        { encoding: 'utf-8', timeout: 2000 }
      );

      return output
        .trim()
        .split('\n')
        .filter(line => line.trim())
        .map(line => {
          const parts = line.trim().split(/\s+/);
          if (parts.length >= 11) {
            return {
              pid: parseInt(parts[1] || '0', 10),
              ppid: 0,
              command: parts.slice(10).join(' ').slice(0, 100),
              cpu: parseFloat(parts[2] || '0'),
              memory: parseFloat(parts[3] || '0'),
              status: (parts[7] || '').includes('R') ? 'running' : 'sleeping',
              started: parts[8] || '',
              elapsed: parts[9] || '',
            };
          }
          return null;
        })
        .filter((p): p is AgentProcess => p !== null);
    }
  } catch {
    // Ignore errors
  }

  return [];
}

// =============================================================================
// Provider Health
// =============================================================================

async function checkProviderHealth(name: string, url?: string): Promise<ProviderStatus> {
  const startTime = Date.now();

  try {
    // For built-in providers, do a simple health check
    if (name === 'ollama') {
      const { OllamaProvider } = await import('@mroute/core');
      const provider = new OllamaProvider();
      const healthResult = await provider.healthCheck();
      // Health result could be boolean or object with healthy property
      const isHealthy = typeof healthResult === 'boolean' ? healthResult : (healthResult as any).healthy === true;
      return {
        name,
        status: isHealthy ? 'online' : 'offline',
        lastCheck: Date.now(),
        responseTime: Date.now() - startTime,
        healthy: isHealthy,
      };
    }

    // For other providers, try to ping their health endpoint or just mark as unknown
    return {
      name,
      status: 'online', // Assume online if configured
      lastCheck: Date.now(),
      healthy: true,
    };
  } catch (error) {
    return {
      name,
      status: 'error',
      lastCheck: Date.now(),
      error: error instanceof Error ? error.message : 'Health check failed',
      healthy: false,
    };
  }
}

// =============================================================================
// System Status
// =============================================================================

export async function getSystemStatus(
  providerNames?: string[]
): Promise<SystemStatus> {
  const timestamp = Date.now();

  // Get basic metrics
  const cpuInfo = cpus();
  const totalMemory = totalmem();
  const freeMemory = freemem();
  const usedMemory = totalMemory - freeMemory;

  // Calculate health thresholds
  const memoryPercent = (usedMemory / totalMemory) * 100;
  const cpuPercent = calculateCpuUsage();
  const loadAvg = loadavg();

  // Get process info
  const processCount = getProcessCount();
  const agentProcesses = getAgentProcesses();
  const runningAgents = agentProcesses.filter(p =>
    p.command.toLowerCase().includes('agent') ||
    p.command.toLowerCase().includes('mroute')
  ).length;

  // Check providers if names provided
  const providers: ProviderStatus[] = [];
  if (providerNames && providerNames.length > 0) {
    for (const name of providerNames) {
      providers.push(await checkProviderHealth(name));
    }
  }

  // Determine health status
  const getHealthLevel = (value: number, warning: number, critical: number): 'healthy' | 'warning' | 'critical' => {
    if (value >= critical) return 'critical';
    if (value >= warning) return 'warning';
    return 'healthy';
  };

  const cpuHealth = getHealthLevel(cpuPercent, 70, 90);
  const memoryHealth = getHealthLevel(memoryPercent, 80, 95);
  const agentHealth = runningAgents > 0 ? 'healthy' : 'warning';

  // Overall health is the worst of all
  const healthLevels = [cpuHealth, memoryHealth, agentHealth];
  const overall: 'healthy' | 'warning' | 'critical' = healthLevels.includes('critical')
    ? 'critical'
    : healthLevels.includes('warning')
      ? 'warning'
      : 'healthy';

  return {
    timestamp,
    metrics: {
      timestamp,
      hostname: hostname(),
      platform: platform(),
      release: release(),
      uptime: uptime(),
      cpu: {
        count: cpuInfo.length,
        model: cpuInfo[0]?.model || 'Unknown',
        speed: cpuInfo[0]?.speed || 0,
        loadAverage: loadAvg,
        usagePercent: Math.round(cpuPercent * 10) / 10,
      },
      memory: {
        total: totalMemory,
        free: freeMemory,
        used: usedMemory,
        usedPercent: Math.round(memoryPercent * 10) / 10,
        totalGB: Math.round((totalMemory / 1024 / 1024 / 1024) * 10) / 10,
        usedGB: Math.round((usedMemory / 1024 / 1024 / 1024) * 10) / 10,
        freeGB: Math.round((freeMemory / 1024 / 1024 / 1024) * 10) / 10,
      },
      processes: processCount,
    },
    agents: {
      total: agentProcesses.length,
      running: runningAgents,
      processes: agentProcesses.slice(0, 10), // Limit to top 10
    },
    providers,
    health: {
      overall,
      cpu: cpuHealth,
      memory: memoryHealth,
      agents: agentHealth,
    },
  };
}

export function getQuickSystemStats(): Pick<SystemMetrics, 'cpu' | 'memory'> & { timestamp: number } {
  const totalMemory = totalmem();
  const freeMemory = freemem();
  const usedMemory = totalMemory - freeMemory;
  const cpuInfo = cpus();

  return {
    timestamp: Date.now(),
    cpu: {
      count: cpuInfo.length,
      model: cpuInfo[0]?.model || 'Unknown',
      speed: cpuInfo[0]?.speed || 0,
      loadAverage: loadavg(),
      usagePercent: Math.round(calculateCpuUsage() * 10) / 10,
    },
    memory: {
      total: totalMemory,
      free: freeMemory,
      used: usedMemory,
      usedPercent: Math.round((usedMemory / totalMemory) * 100 * 10) / 10,
      totalGB: Math.round((totalMemory / 1024 / 1024 / 1024) * 10) / 10,
      usedGB: Math.round((usedMemory / 1024 / 1024 / 1024) * 10) / 10,
      freeGB: Math.round((freeMemory / 1024 / 1024 / 1024) * 10) / 10,
    },
  };
}
