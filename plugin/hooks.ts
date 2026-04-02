/**
 * mRoute Hooks System - Pre/post execution hooks
 * Similar to ruflo's hook system for task interception
 */

import { EventEmitter } from "node:events";

export interface HookContext {
  task: string;
  agent?: string;
  provider?: string;
  model?: string;
  startTime: number;
  metadata: Record<string, unknown>;
}

export interface HookResult {
  allowed: boolean;
  modified?: Partial<HookContext>;
  reason?: string;
}

export type HookPhase = "pre-execute" | "post-execute" | "on-error" | "on-success";

export interface Hook {
  name: string;
  phase: HookPhase;
  priority: number; // Higher = earlier execution
  execute: (context: HookContext) => Promise<HookResult | void>;
}

export class HookManager extends EventEmitter {
  private hooks: Map<HookPhase, Hook[]> = new Map();

  register(hook: Hook): void {
    const phaseHooks = this.hooks.get(hook.phase) || [];
    phaseHooks.push(hook);
    // Sort by priority (descending)
    phaseHooks.sort((a, b) => b.priority - a.priority);
    this.hooks.set(hook.phase, phaseHooks);

    this.emit("registered", hook);
  }

  unregister(name: string, phase?: HookPhase): void {
    if (phase) {
      const phaseHooks = this.hooks.get(phase) || [];
      this.hooks.set(
        phase,
        phaseHooks.filter((h) => h.name !== name)
      );
    } else {
      for (const [p, hooks] of this.hooks) {
        this.hooks.set(
          p,
          hooks.filter((h) => h.name !== name)
        );
      }
    }

    this.emit("unregistered", name);
  }

  async execute(phase: HookPhase, context: HookContext): Promise<HookContext> {
    const hooks = this.hooks.get(phase) || [];
    let currentContext = { ...context };

    for (const hook of hooks) {
      try {
        this.emit("executing", { hook: hook.name, phase });

        const result = await hook.execute(currentContext);

        if (result && !result.allowed) {
          throw new Error(`Hook '${hook.name}' blocked execution: ${result.reason || "No reason provided"}`);
        }

        if (result?.modified) {
          currentContext = { ...currentContext, ...result.modified };
        }

        this.emit("executed", { hook: hook.name, phase, success: true });
      } catch (error) {
        this.emit("executed", { hook: hook.name, phase, success: false, error });

        if (phase !== "on-error") {
          throw error;
        }
      }
    }

    return currentContext;
  }

  list(): Array<{ name: string; phase: HookPhase; priority: number }> {
    const result: Array<{ name: string; phase: HookPhase; priority: number }> = [];

    for (const [phase, hooks] of this.hooks) {
      for (const hook of hooks) {
        result.push({ name: hook.name, phase, priority: hook.priority });
      }
    }

    return result;
  }
}

// Built-in hooks
export const createCostLimitHook = (maxCost: number): Hook => ({
  name: "cost-limit",
  phase: "pre-execute",
  priority: 100,
  async execute(context) {
    // In a real implementation, check accumulated cost
    console.log(`[Hook] Checking cost limit: $${maxCost}`);
    return { allowed: true };
  },
});

export const createRateLimitHook = (maxRequests: number, windowMs: number): Hook => ({
  name: "rate-limit",
  phase: "pre-execute",
  priority: 90,
  async execute(context) {
    // In a real implementation, track request count
    console.log(`[Hook] Checking rate limit: ${maxRequests} req/${windowMs}ms`);
    return { allowed: true };
  },
});

export const createAuditLogHook = (logFn: (context: HookContext, result: unknown) => void): Hook => ({
  name: "audit-log",
  phase: "post-execute",
  priority: 50,
  async execute(context) {
    logFn(context, { timestamp: Date.now() });
    return { allowed: true };
  },
});

// Default hook manager instance
export const defaultHookManager = new HookManager();
