/**
 * Session Cost Persistence Tests
 * Tests for saving and restoring cost data across sessions
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

interface StoredCostState {
  totalCostUSD: number;
  totalAPIDuration: number;
  totalAPIDurationWithoutRetries: number;
  totalToolDuration: number;
  totalLinesAdded: number;
  totalLinesRemoved: number;
  lastDuration: number | undefined;
  modelUsage: { [modelName: string]: ModelUsage } | undefined;
}

interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  costUSD: number;
  contextWindow: number;
  maxOutputTokens: number;
}

interface SessionCostManager {
  sessionId: string;
  state: StoredCostState;
  setSessionId(id: string): void;
  saveToStorage(): void;
  loadFromStorage(sessionId: string): boolean;
  getStoredState(): StoredCostState | undefined;
  addCost(cost: number): void;
  getTotalCost(): number;
  reset(): void;
}

// Mock storage implementation
class MockStorage {
  private data = new Map<string, string>();

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  getItem(key: string): string | null {
    return this.data.get(key) || null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  clear(): void {
    this.data.clear();
  }
}

function createSessionCostManager(storage: MockStorage): SessionCostManager {
  const STORAGE_KEY = 'mroute-cost-state';

  const manager: SessionCostManager = {
    sessionId: '',
    state: {
      totalCostUSD: 0,
      totalAPIDuration: 0,
      totalAPIDurationWithoutRetries: 0,
      totalToolDuration: 0,
      totalLinesAdded: 0,
      totalLinesRemoved: 0,
      lastDuration: undefined,
      modelUsage: {},
    },

    setSessionId(id: string): void {
      this.sessionId = id;
    },

    saveToStorage(): void {
      const data = {
        sessionId: this.sessionId,
        state: this.state,
        timestamp: Date.now(),
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(data));
    },

    loadFromStorage(sessionId: string): boolean {
      const stored = storage.getItem(STORAGE_KEY);
      if (!stored) return false;

      try {
        const data = JSON.parse(stored);
        if (data.sessionId !== sessionId) return false;

        this.sessionId = data.sessionId;
        this.state = data.state;
        return true;
      } catch {
        return false;
      }
    },

    getStoredState(): StoredCostState | undefined {
      const stored = storage.getItem(STORAGE_KEY);
      if (!stored) return undefined;

      try {
        const data = JSON.parse(stored);
        return data.state;
      } catch {
        return undefined;
      }
    },

    addCost(cost: number): void {
      this.state.totalCostUSD += cost;
    },

    getTotalCost(): number {
      return this.state.totalCostUSD;
    },

    reset(): void {
      this.state = {
        totalCostUSD: 0,
        totalAPIDuration: 0,
        totalAPIDurationWithoutRetries: 0,
        totalToolDuration: 0,
        totalLinesAdded: 0,
        totalLinesRemoved: 0,
        lastDuration: undefined,
        modelUsage: {},
      };
    },
  };

  return manager;
}

describe('Session Cost Persistence', () => {
  let storage: MockStorage;
  let manager: SessionCostManager;

  beforeEach(() => {
    storage = new MockStorage();
    manager = createSessionCostManager(storage);
  });

  describe('Save to Storage', () => {
    it('should save cost state to storage', () => {
      manager.setSessionId('session-123');
      manager.addCost(1.5);
      manager.saveToStorage();

      const stored = storage.getItem('mroute-cost-state');
      expect(stored).toBeTruthy();

      const data = JSON.parse(stored!);
      expect(data.sessionId).toBe('session-123');
      expect(data.state.totalCostUSD).toBe(1.5);
    });

    it('should include timestamp when saving', () => {
      const beforeSave = Date.now();
      manager.setSessionId('session-123');
      manager.saveToStorage();
      const afterSave = Date.now();

      const stored = storage.getItem('mroute-cost-state');
      const data = JSON.parse(stored!);

      expect(data.timestamp).toBeGreaterThanOrEqual(beforeSave);
      expect(data.timestamp).toBeLessThanOrEqual(afterSave);
    });

    it('should save model usage data', () => {
      manager.setSessionId('session-123');
      manager.state.modelUsage = {
        'claude-3-5-sonnet': {
          inputTokens: 1000,
          outputTokens: 500,
          cacheReadInputTokens: 0,
          cacheCreationInputTokens: 0,
          webSearchRequests: 0,
          costUSD: 0.01,
          contextWindow: 200000,
          maxOutputTokens: 8192,
        },
      };
      manager.saveToStorage();

      const stored = storage.getItem('mroute-cost-state');
      const data = JSON.parse(stored!);

      expect(data.state.modelUsage['claude-3-5-sonnet']).toBeDefined();
      expect(data.state.modelUsage['claude-3-5-sonnet'].inputTokens).toBe(1000);
    });
  });

  describe('Load from Storage', () => {
    it('should restore cost state for matching session', () => {
      // First, save some data
      manager.setSessionId('session-123');
      manager.addCost(2.5);
      manager.state.totalAPIDuration = 1000;
      manager.saveToStorage();

      // Create new manager and load
      const newManager = createSessionCostManager(storage);
      const restored = newManager.loadFromStorage('session-123');

      expect(restored).toBe(true);
      expect(newManager.getTotalCost()).toBe(2.5);
      expect(newManager.state.totalAPIDuration).toBe(1000);
    });

    it('should not restore for different session ID', () => {
      manager.setSessionId('session-123');
      manager.addCost(1.0);
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      const restored = newManager.loadFromStorage('session-456');

      expect(restored).toBe(false);
      expect(newManager.getTotalCost()).toBe(0);
    });

    it('should return false when no stored data exists', () => {
      const newManager = createSessionCostManager(storage);
      const restored = newManager.loadFromStorage('session-123');

      expect(restored).toBe(false);
    });

    it('should handle corrupted storage data', () => {
      storage.setItem('mroute-cost-state', 'invalid-json');

      const newManager = createSessionCostManager(storage);
      const restored = newManager.loadFromStorage('session-123');

      expect(restored).toBe(false);
    });
  });

  describe('Model Usage Persistence', () => {
    it('should persist and restore model usage', () => {
      manager.setSessionId('session-123');
      manager.state.modelUsage = {
        'claude-3-5-sonnet': {
          inputTokens: 5000,
          outputTokens: 2500,
          cacheReadInputTokens: 1000,
          cacheCreationInputTokens: 500,
          webSearchRequests: 10,
          costUSD: 0.05,
          contextWindow: 200000,
          maxOutputTokens: 8192,
        },
        'gpt-4o': {
          inputTokens: 3000,
          outputTokens: 1500,
          cacheReadInputTokens: 0,
          cacheCreationInputTokens: 0,
          webSearchRequests: 0,
          costUSD: 0.03,
          contextWindow: 128000,
          maxOutputTokens: 4096,
        },
      };
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.state.modelUsage).toEqual(manager.state.modelUsage);
    });

    it('should handle empty model usage', () => {
      manager.setSessionId('session-123');
      manager.state.modelUsage = {};
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.state.modelUsage).toEqual({});
    });
  });

  describe('Accumulated Costs Persistence', () => {
    it('should persist line change statistics', () => {
      manager.setSessionId('session-123');
      manager.state.totalLinesAdded = 150;
      manager.state.totalLinesRemoved = 75;
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.state.totalLinesAdded).toBe(150);
      expect(newManager.state.totalLinesRemoved).toBe(75);
    });

    it('should persist duration statistics', () => {
      manager.setSessionId('session-123');
      manager.state.totalAPIDuration = 5000;
      manager.state.totalAPIDurationWithoutRetries = 3500;
      manager.state.totalToolDuration = 2000;
      manager.state.lastDuration = 1000;
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.state.totalAPIDuration).toBe(5000);
      expect(newManager.state.totalAPIDurationWithoutRetries).toBe(3500);
      expect(newManager.state.totalToolDuration).toBe(2000);
      expect(newManager.state.lastDuration).toBe(1000);
    });
  });

  describe('Cost Restoration', () => {
    it('should resume cost tracking after restoration', () => {
      // Initial session
      manager.setSessionId('session-123');
      manager.addCost(1.0);
      manager.saveToStorage();

      // New session, restore and continue
      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');
      newManager.addCost(0.5);

      expect(newManager.getTotalCost()).toBe(1.5);
    });

    it('should not affect other sessions', () => {
      // Save session-123 first
      manager.setSessionId('session-123');
      manager.addCost(1.0);
      manager.saveToStorage();

      // Create new storage instance for session-456 (simulating separate storage)
      const storage2 = new MockStorage();
      const manager2 = createSessionCostManager(storage2);
      manager2.setSessionId('session-456');
      manager2.addCost(2.0);
      manager2.saveToStorage();

      // session-123 should still see only its own cost from original storage
      const manager3 = createSessionCostManager(storage);
      const restored = manager3.loadFromStorage('session-123');

      expect(restored).toBe(true);
      expect(manager3.getTotalCost()).toBe(1.0);
    });
  });

  describe('Reset Functionality', () => {
    it('should reset cost state', () => {
      manager.setSessionId('session-123');
      manager.addCost(5.0);
      manager.state.totalLinesAdded = 100;
      manager.state.modelUsage = { 'model-a': {} as ModelUsage };

      manager.reset();

      expect(manager.getTotalCost()).toBe(0);
      expect(manager.state.totalLinesAdded).toBe(0);
      expect(manager.state.modelUsage).toEqual({});
    });

    it('should maintain session ID after reset', () => {
      manager.setSessionId('session-123');
      manager.reset();

      expect(manager.sessionId).toBe('session-123');
    });
  });

  describe('Export Cost Data', () => {
    it('should export cost state as JSON', () => {
      manager.setSessionId('session-123');
      manager.addCost(3.5);
      manager.state.totalAPIDuration = 2000;
      manager.saveToStorage();

      const exported = manager.getStoredState();
      expect(exported).toBeDefined();
      expect(exported?.totalCostUSD).toBe(3.5);
    });

    it('should include all fields in export', () => {
      manager.setSessionId('session-123');
      manager.state = {
        totalCostUSD: 10.5,
        totalAPIDuration: 5000,
        totalAPIDurationWithoutRetries: 4000,
        totalToolDuration: 2000,
        totalLinesAdded: 300,
        totalLinesRemoved: 150,
        lastDuration: 1000,
        modelUsage: {
          'claude-3-5-sonnet': {
            inputTokens: 10000,
            outputTokens: 5000,
            cacheReadInputTokens: 2000,
            cacheCreationInputTokens: 1000,
            webSearchRequests: 20,
            costUSD: 0.5,
            contextWindow: 200000,
            maxOutputTokens: 8192,
          },
        },
      };
      manager.saveToStorage();

      const exported = manager.getStoredState();
      expect(exported?.totalCostUSD).toBe(10.5);
      expect(exported?.modelUsage['claude-3-5-sonnet'].costUSD).toBe(0.5);
    });
  });

  describe('Edge Cases', () => {
    it('should handle very large cost values', () => {
      manager.setSessionId('session-123');
      manager.addCost(1000000.99);
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.getTotalCost()).toBe(1000000.99);
    });

    it('should handle missing optional fields', () => {
      manager.setSessionId('session-123');
      manager.state.lastDuration = undefined;
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.state.lastDuration).toBeUndefined();
    });

    it('should handle partial model usage data', () => {
      manager.setSessionId('session-123');
      manager.state.modelUsage = {
        'partial-model': {
          inputTokens: 100,
          outputTokens: 0,
          cacheReadInputTokens: 0,
          cacheCreationInputTokens: 0,
          webSearchRequests: 0,
          costUSD: 0,
          contextWindow: 0,
          maxOutputTokens: 0,
        },
      };
      manager.saveToStorage();

      const newManager = createSessionCostManager(storage);
      newManager.loadFromStorage('session-123');

      expect(newManager.state.modelUsage['partial-model'].inputTokens).toBe(100);
    });
  });
});
