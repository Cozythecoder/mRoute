/**
 * Circuit Breaker Example
 *
 * Demonstrates production-grade circuit breaker usage with:
 * - 3-state machine (CLOSED, OPEN, HALF_OPEN)
 * - Failure threshold (default 5)
 * - Reset timeout (default 60s)
 * - Anti-drift mechanisms
 * - Cascade prevention
 * - Recovery detection
 */

import {
  CircuitBreaker,
  CircuitBreakerRegistry,
  CircuitState,
  CircuitBreakerOpenError,
  globalCascadePrevention,
} from '../src/resilience/index.js';

// Example 1: Basic Circuit Breaker
async function basicExample() {
  console.log('\n=== Basic Circuit Breaker Example ===\n');

  const breaker = new CircuitBreaker({
    name: 'api-service',
    failureThreshold: 5,
    resetTimeoutMs: 60000,
    successThreshold: 3,
    onStateChange: (transition) => {
      console.log(`State changed: ${transition.from} → ${transition.to} (${transition.reason})`);
    },
    onOpen: (stats) => {
      console.log(`⚠️ Circuit opened! Failures: ${stats.failures}`);
    },
    onClose: (stats) => {
      console.log(`✅ Circuit closed! Successes: ${stats.successes}`);
    },
  });

  try {
    // Normal operation
    const result = await breaker.execute(async () => {
      return 'API response';
    });
    console.log('Result:', result);
  } catch (error) {
    console.error('Error:', error);
  }

  // Check stats
  console.log('Stats:', breaker.getStats());
}

// Example 2: Circuit Breaker with Fallback
async function fallbackExample() {
  console.log('\n=== Fallback Example ===\n');

  const breaker = new CircuitBreaker({
    name: 'payment-service',
    failureThreshold: 3,
    resetTimeoutMs: 30000,
    fallback: async (error, context) => {
      console.log(`Fallback triggered for ${context.name}`);
      return { cached: true, data: 'cached-payment-data' };
    },
  });

  // Simulate failures to open circuit
  for (let i = 0; i < 3; i++) {
    try {
      await breaker.execute(async () => {
        throw new Error('Payment service unavailable');
      });
    } catch {
      // Expected
    }
  }

  console.log('Circuit state:', breaker.getState());

  // Next call will use fallback
  const result = await breaker.execute(async () => 'success');
  console.log('Fallback result:', result);
}

// Example 3: Anti-Drift Configuration
async function antiDriftExample() {
  console.log('\n=== Anti-Drift Example ===\n');

  const breaker = new CircuitBreaker({
    name: 'drift-protected-service',
    failureThreshold: 5,
    resetTimeoutMs: 60000,
    antiDrift: {
      // 60-second rolling window for failure tracking
      rollingWindowMs: 60000,
      // Maximum 100 failures tracked in history
      maxFailureHistory: 100,
      // Minimum 10 requests before circuit can trip
      volumeThreshold: 10,
      // Enable time synchronization
      enableTimeSync: true,
      // 5-second time buckets for aggregation
      timeBucketSizeMs: 5000,
    },
  });

  // Get failure statistics
  const stats = breaker.getStats();
  console.log('Failure stats:', stats.failureStats);
}

// Example 4: Cascade Prevention
async function cascadePreventionExample() {
  console.log('\n=== Cascade Prevention Example ===\n');

  const registry = new CircuitBreakerRegistry();

  // Create service hierarchy
  // auth-service → user-service → database
  //               ↘ order-service → database

  const dbBreaker = registry.getOrCreate('database', {
    failureThreshold: 3,
    resetTimeoutMs: 30000,
    cascadePrevention: {
      enabled: true,
      criticality: 'critical',
    },
  });

  const userServiceBreaker = registry.getOrCreate('user-service', {
    failureThreshold: 3,
    resetTimeoutMs: 30000,
    cascadePrevention: {
      enabled: true,
      dependencies: ['database'],
      criticality: 'high',
    },
  });

  const orderServiceBreaker = registry.getOrCreate('order-service', {
    failureThreshold: 3,
    resetTimeoutMs: 30000,
    cascadePrevention: {
      enabled: true,
      dependencies: ['database'],
      criticality: 'high',
    },
  });

  // Simulate database failure
  try {
    await dbBreaker.execute(() => Promise.reject(new Error('DB connection lost')));
  } catch {
    // Expected
  }

  // Check cascade context
  console.log('Database cascade context:', dbBreaker.getStats().cascadeContext);
  console.log('User service cascade context:', userServiceBreaker.getStats().cascadeContext);

  // Get global status
  const globalStatus = registry.getGlobalCascadeStatus();
  console.log('Global cascade status:', globalStatus);
}

// Example 5: Recovery Detection
async function recoveryDetectionExample() {
  console.log('\n=== Recovery Detection Example ===\n');

  const breaker = new CircuitBreaker({
    name: 'recovery-test',
    failureThreshold: 2,
    resetTimeoutMs: 5000, // 5 seconds for demo
    successThreshold: 3,
    recovery: {
      // Need 3 consecutive successes to close
      successThreshold: 3,
      // Minimum 80% success rate in half-open
      minSuccessRate: 0.8,
      // Maximum 1 second latency during recovery
      maxLatencyMs: 1000,
      // Gradually increase load during recovery
      gradualRecovery: true,
      // Start with 10% load in half-open
      initialLoadPercentage: 0.1,
      // Increase by 20% per success
      loadIncrementPerSuccess: 0.2,
    },
  });

  // Open circuit
  for (let i = 0; i < 2; i++) {
    try {
      await breaker.execute(() => Promise.reject(new Error('fail')));
    } catch {
      // Expected
    }
  }

  console.log('Circuit state after failures:', breaker.getState());

  // Wait for half-open
  await new Promise(resolve => setTimeout(resolve, 5500));

  console.log('Circuit state after timeout:', breaker.getState());

  // Check recovery metrics
  const stats = breaker.getStats();
  console.log('Recovery metrics:', stats.recoveryMetrics);
}

// Example 6: Event-Based Monitoring
async function eventMonitoringExample() {
  console.log('\n=== Event Monitoring Example ===\n');

  const breaker = new CircuitBreaker({
    name: 'monitored-service',
    failureThreshold: 2,
    resetTimeoutMs: 30000,
  });

  // Listen to all events
  breaker.on('stateChange', (transition) => {
    console.log(`📊 State transition: ${transition.from} → ${transition.to}`);
  });

  breaker.on('open', (event) => {
    console.log(`🚨 Circuit opened! Rejected: ${event.stats.rejectedRequests}`);
  });

  breaker.on('close', (event) => {
    console.log(`✅ Circuit closed! Total requests: ${event.stats.totalRequests}`);
  });

  breaker.on('reset', (event) => {
    console.log(`🔄 Circuit reset! Previous: ${event.from}`);
  });

  // Trigger events
  for (let i = 0; i < 2; i++) {
    try {
      await breaker.execute(() => Promise.reject(new Error('fail')));
    } catch {
      // Expected
    }
  }

  // Reset
  breaker.reset();
}

// Example 7: Custom Failure Detection
async function customFailureExample() {
  console.log('\n=== Custom Failure Detection Example ===\n');

  // Only count certain errors as failures
  const breaker = new CircuitBreaker({
    name: 'selective-service',
    failureThreshold: 3,
    resetTimeoutMs: 30000,
    isFailure: (error) => {
      // Don't count 404s as failures
      if (error.message.includes('404')) {
        return false;
      }
      // Don't count network timeouts
      if (error.name === 'AbortError') {
        return false;
      }
      return true;
    },
  });

  // 404s won't count toward threshold
  try {
    await breaker.execute(() => {
      throw new Error('404 Not Found');
    });
  } catch {
    // Expected
  }

  console.log('Circuit still closed after 404:', breaker.getState());

  // Real failures will count
  try {
    await breaker.execute(() => {
      throw new Error('500 Internal Server Error');
    });
  } catch {
    // Expected
  }

  console.log('Stats after error:', breaker.getStats());
}

// Run examples
async function main() {
  await basicExample();
  await fallbackExample();
  await antiDriftExample();
  await cascadePreventionExample();
  await recoveryDetectionExample();
  await eventMonitoringExample();
  await customFailureExample();

  console.log('\n=== All Examples Complete ===\n');
}

main().catch(console.error);

// Export for testing
export { main };
