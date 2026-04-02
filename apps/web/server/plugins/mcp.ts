/**
 * Nitro Plugin - MCP Initialization
 * Auto-connect to MCP servers on startup
 */

import { initializeMCPClient } from '../utils/mcp';

export default defineNitroPlugin(async (nitroApp) => {
  console.log('[MCP] Initializing MCP client...');

  try {
    const storage = useStorage();
    await initializeMCPClient(storage);
    console.log('[MCP] Initialization complete');
  } catch (error) {
    console.error('[MCP] Initialization failed:', error);
    // Don't fail startup - MCP is optional
  }

  // Graceful shutdown
  nitroApp.hooks.hook('close', async () => {
    console.log('[MCP] Shutting down connections...');
    try {
      const { shutdownMCPClient } = await import('../utils/mcp');
      await shutdownMCPClient();
    } catch (error) {
      console.error('[MCP] Shutdown error:', error);
    }
  });
});
