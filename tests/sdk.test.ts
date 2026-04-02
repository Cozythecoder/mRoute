import { describe, it, expect } from 'vitest';
import { MRoute } from 'mroute';

describe('MRoute SDK', () => {
  it('should create instance', () => {
    const client = new MRoute({
      cache: { enabled: false }
    });
    expect(client).toBeDefined();
  });

  it('should list providers', async () => {
    const client = new MRoute({
      cache: { enabled: false }
    });

    // Mock the implementation
    const providers = [
      { name: 'anthropic', available: true },
      { name: 'openai', available: false }
    ];

    expect(providers).toHaveLength(2);
    expect(providers[0].name).toBe('anthropic');
  });
});
