/**
 * Prime Radiant - Index File
 *
 * Exports all types, engines, and the main PrimeRadiant class
 * for mathematical consensus verification.
 */

// Export types
export * from './types.js';

// Export engines
export { CohomologyEngine } from './engines/CohomologyEngine.js';
export { SpectralEngine } from './engines/SpectralEngine.js';
export { ConsensusEngine } from './engines/ConsensusEngine.js';

// Export main class and factories
export {
  PrimeRadiant,
  createPrimeRadiant,
  createLargeScalePrimeRadiant,
  createStrictPrimeRadiant,
} from './PrimeRadiant.js';

// Default export
export { PrimeRadiant as default } from './PrimeRadiant.js';
