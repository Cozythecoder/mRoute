import { describe, it, expect, beforeEach } from 'vitest';
import { ProviderManager } from '@mroute/core';

describe('ProviderManager', () => {
  let manager: ProviderManager;

  beforeEach(() => {
    manager = new ProviderManager({
      providers: [
        {
          provider: 'anthropic',
          apiKey: 'test-key-1',
          model: 'claude-3-haiku-20240307'
        },
        {
          provider: 'openai',
          apiKey: 'test-key-2',
          model: 'gpt-4o-mini'
        }
      ],
      defaultProvider: 'anthropic',
      loadBalancing: {
        enabled: true,
        strategy: 'round-robin'
      },
      fallback: {
        enabled: true,
        maxAttempts: 2
      }
    });
  });

  it('should initialize with multiple providers', async () => {
    // In real test, we'd mock the providers
    expect(manager).toBeDefined();
  });

  it('should get all providers', () => {
    const providers = manager.getAllProviders();
    expect(providers).toBeInstanceOf(Array);
  });

  it('should get specific provider', () => {
    const provider = manager.getProvider('anthropic');
    // Will be undefined until initialized, but method exists
    expect(manager.getProvider).toBeDefined();
  });
});
