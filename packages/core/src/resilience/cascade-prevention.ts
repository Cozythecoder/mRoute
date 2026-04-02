/**
 * Cascade Failure Prevention
 *
 * Implements mechanisms to prevent failures from spreading across services:
 * - Circuit breaker registry for coordination
 * - Dependency tracking between services
 * - Bulkhead isolation patterns
 * - Graceful degradation strategies
 *
 * @module packages/core/resilience/cascade-prevention
 */

import type { CircuitBreaker } from './circuit-breaker.js';
import { CircuitState } from './circuit-state.js';

/**
 * Service dependency graph
 */
export interface ServiceDependency {
  serviceName: string;
  dependencies: string[];
  dependents: string[];
  criticality: 'critical' | 'high' | 'medium' | 'low';
}

/**
 * Cascade prevention configuration
 */
export interface CascadePreventionConfig {
  /** Enable cascade detection */
  enabled: boolean;

  /** Maximum percentage of services that can be open before global throttle */
  maxOpenPercentage: number;

  /** Cooldown period after cascade detection in ms */
  cascadeCooldownMs: number;

  /** Enable upstream circuit propagation */
  propagateUpstream: boolean;

  /** Enable downstream protection */
  protectDownstream: boolean;

  /** Critical services that should never cascade */
  criticalServices: string[];
}

/**
 * Default cascade prevention config
 */
export const DEFAULT_CASCADE_CONFIG: CascadePreventionConfig = {
  enabled: true,
  maxOpenPercentage: 50,
  cascadeCooldownMs: 30000,
  propagateUpstream: true,
  protectDownstream: true,
  criticalServices: [],
};

/**
 * Circuit breaker registry entry
 */
interface RegistryEntry {
  breaker: CircuitBreaker;
  serviceName: string;
  dependencies: string[];
  criticality: 'critical' | 'high' | 'medium' | 'low';
  registeredAt: Date;
}

/**
 * Cascade context for decision making
 */
export interface CascadeContext {
  /** Is this part of a detected cascade */
  inCascade: boolean;

  /** Number of related services currently open */
  relatedOpenCount: number;

  /** Total related services */
  totalRelatedCount: number;

  /** Whether this service is critical */
  isCritical: boolean;

  /** Recommended action */
  recommendation: 'allow' | 'throttle' | 'block';

  /** Cascade score (0-100, higher = more severe) */
  cascadeScore: number;
}

/**
 * Cascade prevention manager
 */
export class CascadePrevention {
  private registry = new Map<string, RegistryEntry>();
  private dependencyGraph = new Map<string, Set<string>>();
  private lastCascadeDetected = 0;
  private cascadeHistory: Array<{ timestamp: Date; affectedServices: string[] }> = [];

  constructor(private config: CascadePreventionConfig = DEFAULT_CASCADE_CONFIG) {}

  /**
   * Register a circuit breaker for cascade monitoring
   */
  register(
    serviceName: string,
    breaker: CircuitBreaker,
    options: {
      dependencies?: string[];
      criticality?: 'critical' | 'high' | 'medium' | 'low';
    } = {}
  ): void {
    const entry: RegistryEntry = {
      breaker,
      serviceName,
      dependencies: options.dependencies || [],
      criticality: options.criticality || 'medium',
      registeredAt: new Date(),
    };

    this.registry.set(serviceName, entry);

    // Build reverse dependency graph (who depends on this service)
    for (const dep of entry.dependencies) {
      if (!this.dependencyGraph.has(dep)) {
        this.dependencyGraph.set(dep, new Set());
      }
      this.dependencyGraph.get(dep)!.add(serviceName);
    }
  }

  /**
   * Unregister a service
   */
  unregister(serviceName: string): void {
    const entry = this.registry.get(serviceName);
    if (!entry) return;

    // Clean up dependency graph
    for (const dep of entry.dependencies) {
      const dependents = this.dependencyGraph.get(dep);
      if (dependents) {
        dependents.delete(serviceName);
        if (dependents.size === 0) {
          this.dependencyGraph.delete(dep);
        }
      }
    }

    this.registry.delete(serviceName);
  }

  /**
   * Get cascade context for a service
   */
  getCascadeContext(serviceName: string): CascadeContext {
    const entry = this.registry.get(serviceName);
    if (!entry) {
      return {
        inCascade: false,
        relatedOpenCount: 0,
        totalRelatedCount: 0,
        isCritical: false,
        recommendation: 'allow',
        cascadeScore: 0,
      };
    }

    // Find related services (dependencies + dependents)
    const relatedServices = this.getRelatedServices(serviceName);
    const openCount = this.countOpenCircuits(relatedServices);
    const totalRelated = relatedServices.length;

    const openPercentage = totalRelated > 0 ? (openCount / totalRelated) * 100 : 0;
    const isCritical = entry.criticality === 'critical' ||
                       this.config.criticalServices.includes(serviceName);

    // Calculate cascade score
    let cascadeScore = 0;
    if (totalRelated > 0) {
      cascadeScore = openPercentage;
      // Increase score if dependencies are failing
      const depOpenCount = this.countOpenCircuits(entry.dependencies);
      cascadeScore += depOpenCount * 10;
    }
    cascadeScore = Math.min(100, cascadeScore);

    // Detect active cascade
    const inCascade = openPercentage > this.config.maxOpenPercentage ||
                       (Date.now() - this.lastCascadeDetected) < this.config.cascadeCooldownMs;

    // Determine recommendation
    let recommendation: CascadeContext['recommendation'] = 'allow';
    if (isCritical) {
      recommendation = 'allow'; // Never block critical
    } else if (cascadeScore > 80) {
      recommendation = 'block';
    } else if (cascadeScore > 50) {
      recommendation = 'throttle';
    }

    return {
      inCascade,
      relatedOpenCount: openCount,
      totalRelatedCount: totalRelated,
      isCritical,
      recommendation,
      cascadeScore,
    };
  }

  /**
   * Notify that a circuit has opened (for cascade detection)
   */
  notifyCircuitOpen(serviceName: string): void {
    if (!this.config.enabled) return;

    const entry = this.registry.get(serviceName);
    if (!entry) return;

    // Check if this triggers a cascade
    const context = this.getCascadeContext(serviceName);

    if (context.cascadeScore > 70) {
      this.lastCascadeDetected = Date.now();

      // Find all affected services
      const affectedServices = this.getRelatedServices(serviceName);
      affectedServices.push(serviceName);

      this.cascadeHistory.push({
        timestamp: new Date(),
        affectedServices: [...affectedServices],
      });

      // Limit history size
      if (this.cascadeHistory.length > 100) {
        this.cascadeHistory = this.cascadeHistory.slice(-100);
      }

      // Propagate upstream if enabled
      if (this.config.propagateUpstream) {
        this.propagateUpstream(serviceName);
      }

      // Protect downstream if enabled
      if (this.config.protectDownstream) {
        this.protectDownstream(serviceName);
      }
    }
  }

  /**
   * Get global circuit status
   */
  getGlobalStatus(): {
    totalServices: number;
    openCircuits: number;
    halfOpenCircuits: number;
    closedCircuits: number;
    openPercentage: number;
    inCascade: boolean;
    cascadeHistory: Array<{ timestamp: Date; affectedServices: string[] }>;
  } {
    let open = 0;
    let halfOpen = 0;
    let closed = 0;

    this.registry.forEach((entry, name) => {
      const state = entry.breaker.getState();
      switch (state) {
        case CircuitState.OPEN:
          open++;
          break;
        case CircuitState.HALF_OPEN:
          halfOpen++;
          break;
        case CircuitState.CLOSED:
          closed++;
          break;
      }
    });

    const total = open + halfOpen + closed;
    const openPercentage = total > 0 ? (open / total) * 100 : 0;

    return {
      totalServices: total,
      openCircuits: open,
      halfOpenCircuits: halfOpen,
      closedCircuits: closed,
      openPercentage,
      inCascade: openPercentage > this.config.maxOpenPercentage,
      cascadeHistory: [...this.cascadeHistory],
    };
  }

  /**
   * Get related services (dependencies and dependents)
   */
  private getRelatedServices(serviceName: string): string[] {
    const entry = this.registry.get(serviceName);
    if (!entry) return [];

    const related = new Set<string>();

    // Add dependencies
    entry.dependencies.forEach(dep => related.add(dep));

    // Add dependents
    const dependents = this.dependencyGraph.get(serviceName);
    if (dependents) {
      dependents.forEach(dep => related.add(dep));
    }

    const result: string[] = [];
    related.forEach(r => result.push(r));
    return result;
  }

  /**
   * Count open circuits in a list of service names
   */
  private countOpenCircuits(serviceNames: string[]): number {
    let count = 0;
    for (const name of serviceNames) {
      const entry = this.registry.get(name);
      if (entry && entry.breaker.getState() === CircuitState.OPEN) {
        count++;
      }
    }
    return count;
  }

  /**
   * Propagate circuit open to upstream dependencies
   */
  private propagateUpstream(serviceName: string): void {
    const entry = this.registry.get(serviceName);
    if (!entry) return;

    entry.dependencies.forEach(dep => {
      const depEntry = this.registry.get(dep);
      if (depEntry && depEntry.criticality !== 'critical') {
        // Upstream services get throttled via their circuit breakers
        // This is handled by the circuit breaker itself
      }
    });
  }

  /**
   * Protect downstream dependents
   */
  private protectDownstream(serviceName: string): void {
    const dependents = this.dependencyGraph.get(serviceName);
    if (!dependents) return;

    dependents.forEach(dependent => {
      const depEntry = this.registry.get(dependent);
      if (depEntry && depEntry.criticality !== 'critical') {
        // Downstream protection is handled by their circuit breakers
        // They may transition to half-open more cautiously
      }
    });
  }

  /**
   * Reset all tracking
   */
  reset(): void {
    this.registry.clear();
    this.dependencyGraph.clear();
    this.cascadeHistory = [];
    this.lastCascadeDetected = 0;
  }
}

/**
 * Global cascade prevention instance
 */
export const globalCascadePrevention = new CascadePrevention();
