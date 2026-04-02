import { initJobSystem } from '../utils/job-system';

export default defineNitroPlugin(() => {
  // Initialize the background job system when Nitro starts
  initJobSystem();
});
