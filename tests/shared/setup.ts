/**
 * Test Setup - Global test configuration
 */

import { vi, beforeEach, afterEach } from 'vitest';
import { registerCustomMatchers } from './test-utils';

// Register custom matchers
registerCustomMatchers();

// Global test configuration
beforeEach(() => {
  // Reset all mocks before each test
  vi.clearAllMocks();

  // Reset environment variables
  process.env.NODE_ENV = 'test';

  // Mock console methods to reduce noise in tests
  if (!process.env.DEBUG_TESTS) {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  }
});

afterEach(() => {
  // Clean up after each test
  vi.restoreAllMocks();
});

// Global test utilities
declare global {
  var __TEST_MODE__: boolean;
}

global.__TEST_MODE__ = true;

// Environment variable defaults for testing
process.env.MROUTE_TEST_MODE = 'true';
process.env.MROUTE_CACHE_ENABLED = 'false';
process.env.MROUTE_FALLBACK_ENABLED = 'false';
