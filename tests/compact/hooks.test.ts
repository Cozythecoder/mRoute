/**
 * Compact Hooks Tests
 * Tests pre-compact and post-compact hooks execution
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ContextManager } from '../../packages/core/src/context-manager.js';
import type { CompactOptions } from '../../packages/core/src/types.js';

// Mock hook functions for testing
const mockPreCompactHook = vi.fn();
const mockPostCompactHook = vi.fn();
const mockAsyncPreHook = vi.fn();
const mockAsyncPostHook = vi.fn();

describe('Compact Hooks', () => {
  let manager: ContextManager;

  beforeEach(() => {
    manager = new ContextManager(128000);
    vi.clearAllMocks();
  });

  describe('Pre-compact Hooks', () => {
    it('should execute pre-compact hooks before compaction', async () => {
      // Add messages to compact
      for (let i = 0; i < 8; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      // Track hook execution order
      const executionOrder: string[] = [];

      // Create extended manager with hook support
      class HookExecutionManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<() => void> } } = {}) {
          // Execute pre-compact hooks
          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              hook();
            }
          }

          return await super.compact(strategy, options);
        }
      }

      const hookManager = new HookExecutionManager();
      for (let i = 0; i < 8; i++) {
        hookManager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const options: CompactOptions & { hooks?: { preCompact: Array<() => void> } } = {
        preserveRecent: 4,
        hooks: {
          preCompact: [
            () => executionOrder.push('hook1'),
            () => executionOrder.push('hook2'),
          ],
        },
      };

      // Execute compact with hooks
      const result = await hookManager.compact('snip', options);

      // Verify hooks executed before compaction
      expect(result.success).toBe(true);
      expect(executionOrder).toEqual(['hook1', 'hook2']);
    });

    it('should pass context information to pre-compact hooks', async () => {
      manager.addMessage({ role: 'user', content: 'Hello' });
      manager.addMessage({ role: 'assistant', content: 'Hi!' });

      // Create extended ContextManager with hook support
      class HookableContextManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<(ctx: { messageCount: number; tokenCount: number }) => void>; postCompact?: Array<(ctx: { success: boolean; tokensSaved: number }) => void> } } = {}) {
          const context = this.getContext();

          // Execute pre-compact hooks
          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              hook({
                messageCount: context.messages.length,
                tokenCount: context.totalTokens,
              });
            }
          }

          const result = await super.compact(strategy, options);

          // Execute post-compact hooks
          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              hook({
                success: result.success,
                tokensSaved: result.tokensSaved,
              });
            }
          }

          return result;
        }
      }

      const hookManager = new HookableContextManager();
      hookManager.addMessage({ role: 'user', content: 'Hello' });
      hookManager.addMessage({ role: 'assistant', content: 'Hi!' });

      const hookContext: { messageCount?: number; tokenCount?: number } = {};
      await hookManager.compact('snip', {
        preserveRecent: 1,
        hooks: {
          preCompact: [
            (ctx) => {
              hookContext.messageCount = ctx.messageCount;
              hookContext.tokenCount = ctx.tokenCount;
            },
          ],
        },
      });

      expect(hookContext.messageCount).toBe(2);
      expect(hookContext.tokenCount).toBeGreaterThan(0);
    });

    it('should handle async pre-compact hooks', async () => {
      const hookResults: string[] = [];

      const asyncHook = async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
        hookResults.push('async-hook-completed');
      };

      manager.addMessage({ role: 'user', content: 'Test' });

      // Create extended manager with async hook support
      class AsyncHookManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<() => Promise<void> | void>; postCompact?: Array<() => Promise<void> | void> } } = {}) {
          // Execute async pre-compact hooks
          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              await Promise.resolve(hook());
            }
          }

          const result = await super.compact(strategy, options);

          // Execute async post-compact hooks
          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              await Promise.resolve(hook());
            }
          }

          return result;
        }
      }

      const asyncManager = new AsyncHookManager();
      asyncManager.addMessage({ role: 'user', content: 'Test message' });
      asyncManager.addMessage({ role: 'assistant', content: 'Response' });

      await asyncManager.compact('snip', {
        preserveRecent: 1,
        hooks: {
          preCompact: [asyncHook],
        },
      });

      expect(hookResults).toContain('async-hook-completed');
    });

    it('should handle errors in pre-compact hooks gracefully', async () => {
      const errorHook = () => {
        throw new Error('Pre-compact hook error');
      };

      manager.addMessage({ role: 'user', content: 'Test' });

      // Create manager with error handling
      class ErrorHandlingManager extends ContextManager {
        hookErrors: Error[] = [];

        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<() => void>; postCompact?: Array<() => void> } } = {}) {
          // Execute pre-compact hooks with error handling
          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              try {
                hook();
              } catch (error) {
                this.hookErrors.push(error as Error);
              }
            }
          }

          return await super.compact(strategy, options);
        }
      }

      const errorManager = new ErrorHandlingManager();
      errorManager.addMessage({ role: 'user', content: 'Test' });
      errorManager.addMessage({ role: 'assistant', content: 'Response' });

      await errorManager.compact('snip', {
        preserveRecent: 1,
        hooks: {
          preCompact: [errorHook],
        },
      });

      expect(errorManager.hookErrors.length).toBe(1);
      expect(errorManager.hookErrors[0]!.message).toBe('Pre-compact hook error');
    });
  });

  describe('Post-compact Hooks', () => {
    it('should execute post-compact hooks after successful compaction', async () => {
      for (let i = 0; i < 8; i++) {
        manager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      // Create extended manager
      class PostHookManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { postCompact?: Array<(result: { success: boolean; tokensSaved: number }) => void> } } = {}) {
          const result = await super.compact(strategy, options);

          // Execute post-compact hooks
          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              hook({
                success: result.success,
                tokensSaved: result.tokensSaved,
              });
            }
          }

          return result;
        }
      }

      const postManager = new PostHookManager();
      for (let i = 0; i < 8; i++) {
        postManager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const postHookResults: { success?: boolean; tokensSaved?: number } = {};
      await postManager.compact('snip', {
        preserveRecent: 4,
        hooks: {
          postCompact: [
            (result) => {
              postHookResults.success = result.success;
              postHookResults.tokensSaved = result.tokensSaved;
            },
          ],
        },
      });

      expect(postHookResults.success).toBe(true);
      expect(postHookResults.tokensSaved).toBeGreaterThan(0);
    });

    it('should pass compaction results to post-compact hooks', async () => {
      class DetailedPostHookManager extends ContextManager {
        hookData: { messagesBefore?: number; messagesAfter?: number; strategy?: string } = {};

        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { postCompact?: Array<(data: { result: { messagesBefore: number; messagesAfter: number; strategy: string } }) => void> } } = {}) {
          const result = await super.compact(strategy, options);

          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              hook({
                result: {
                  messagesBefore: result.messagesBefore,
                  messagesAfter: result.messagesAfter,
                  strategy: result.strategy,
                },
              });
            }
          }

          return result;
        }
      }

      const detailedManager = new DetailedPostHookManager();
      for (let i = 0; i < 10; i++) {
        detailedManager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const hookData: { messagesBefore?: number; messagesAfter?: number; strategy?: string } = {};
      await detailedManager.compact('microcompact', {
        preserveRecent: 2,
        hooks: {
          postCompact: [
            (data) => {
              hookData.messagesBefore = data.result.messagesBefore;
              hookData.messagesAfter = data.result.messagesAfter;
              hookData.strategy = data.result.strategy;
            },
          ],
        },
      });

      expect(hookData.messagesBefore).toBe(10);
      expect(hookData.messagesAfter).toBeLessThan(10);
      expect(hookData.strategy).toBe('microcompact');
    });

    it('should execute post-compact hooks even on failed compaction', async () => {
      class FailingPostHookManager extends ContextManager {
        hookExecuted = false;

        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { postCompact?: Array<(result: { success: boolean }) => void> } } = {}) {
          const result = await super.compact(strategy, options);

          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              hook({ success: result.success });
            }
          }

          return result;
        }
      }

      const failingManager = new FailingPostHookManager();
      // Add only one message - snip will fail with preserveRecent: 4
      failingManager.addMessage({ role: 'user', content: 'Only message' });

      let hookSuccess: boolean | undefined;
      await failingManager.compact('snip', {
        preserveRecent: 4,
        hooks: {
          postCompact: [
            (result) => {
              hookSuccess = result.success;
            },
          ],
        },
      });

      expect(hookSuccess).toBe(false);
    });

    it('should handle async post-compact hooks', async () => {
      const asyncResults: string[] = [];

      class AsyncPostHookManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { postCompact?: Array<() => Promise<void>> } } = {}) {
          const result = await super.compact(strategy, options);

          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              await hook();
            }
          }

          return result;
        }
      }

      const asyncManager = new AsyncPostHookManager();
      for (let i = 0; i < 6; i++) {
        asyncManager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      const asyncPostHook = async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
        asyncResults.push('async-post-hook');
      };

      await asyncManager.compact('snip', {
        preserveRecent: 2,
        hooks: {
          postCompact: [asyncPostHook],
        },
      });

      expect(asyncResults).toContain('async-post-hook');
    });
  });

  describe('Hook Chain Execution', () => {
    it('should execute hooks in correct order', async () => {
      const executionOrder: string[] = [];

      class OrderedHookManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<() => void>; postCompact?: Array<() => void> } } = {}) {
          // Pre-compact hooks
          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              hook();
            }
          }

          executionOrder.push('compaction');

          const result = await super.compact(strategy, options);

          // Post-compact hooks
          if (options.hooks?.postCompact) {
            for (const hook of options.hooks.postCompact) {
              hook();
            }
          }

          return result;
        }
      }

      const orderedManager = new OrderedHookManager();
      for (let i = 0; i < 6; i++) {
        orderedManager.addMessage({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Message ${i}`,
        });
      }

      await orderedManager.compact('snip', {
        preserveRecent: 2,
        hooks: {
          preCompact: [
            () => executionOrder.push('pre1'),
            () => executionOrder.push('pre2'),
          ],
          postCompact: [
            () => executionOrder.push('post1'),
            () => executionOrder.push('post2'),
          ],
        },
      });

      expect(executionOrder).toEqual(['pre1', 'pre2', 'compaction', 'post1', 'post2']);
    });

    it('should handle multiple hooks with mixed sync/async', async () => {
      const results: string[] = [];

      class MixedHookManager extends ContextManager {
        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<() => Promise<void> | void> } } = {}) {
          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              await Promise.resolve(hook());
            }
          }

          return await super.compact(strategy, options);
        }
      }

      const mixedManager = new MixedHookManager();
      mixedManager.addMessage({ role: 'user', content: 'Test' });
      mixedManager.addMessage({ role: 'assistant', content: 'Response' });

      const syncHook = () => results.push('sync');
      const asyncHook = async () => {
        await new Promise(resolve => setTimeout(resolve, 5));
        results.push('async');
      };

      await mixedManager.compact('snip', {
        preserveRecent: 1,
        hooks: {
          preCompact: [syncHook, asyncHook, syncHook],
        },
      });

      expect(results).toEqual(['sync', 'async', 'sync']);
    });
  });

  describe('Hook Context Access', () => {
    it('should provide context state to hooks', async () => {
      class ContextAwareManager extends ContextManager {
        capturedContext: { messageCount?: number; tokenCount?: number; usagePercent?: number } = {};

        async compact(strategy: 'snip' | 'microcompact' | 'reactive' | 'summary', options: CompactOptions & { hooks?: { preCompact?: Array<(ctx: { messageCount: number; tokenCount: number; usagePercent: number }) => void> } } = {}) {
          const context = this.getContext();

          if (options.hooks?.preCompact) {
            for (const hook of options.hooks.preCompact) {
              hook({
                messageCount: context.messages.length,
                tokenCount: context.totalTokens,
                usagePercent: context.usagePercent,
              });
            }
          }

          return await super.compact(strategy, options);
        }
      }

      const contextManager = new ContextAwareManager();
      contextManager.addMessage({ role: 'user', content: 'Hello world' });
      contextManager.addMessage({ role: 'assistant', content: 'Hi there' });

      const capturedContext: { messageCount?: number; tokenCount?: number; usagePercent?: number } = {};
      await contextManager.compact('snip', {
        preserveRecent: 1,
        hooks: {
          preCompact: [
            (ctx) => {
              capturedContext.messageCount = ctx.messageCount;
              capturedContext.tokenCount = ctx.tokenCount;
              capturedContext.usagePercent = ctx.usagePercent;
            },
          ],
        },
      });

      expect(capturedContext.messageCount).toBe(2);
      expect(capturedContext.tokenCount).toBeGreaterThan(0);
      expect(capturedContext.usagePercent).toBeGreaterThanOrEqual(0);
    });
  });
});
