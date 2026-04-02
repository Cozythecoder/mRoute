/**
 * Plugin API Routes
 * Handles plugin lifecycle management via REST endpoints
 */

import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { homedir } from "node:os";
import type {
  PluginManager,
  PluginSource,
  PluginInstallOptions,
  PluginUninstallOptions,
  PluginUpdateOptions,
  MarketplaceFilters,
} from "@mroute/core";

// Singleton plugin manager instance
let pluginManager: PluginManager | undefined;

export async function getPluginManager(): Promise<PluginManager> {
  if (!pluginManager) {
    const { createPluginManager } = await import("@mroute/core");
    const pluginsDir = join(homedir(), ".mroute", "plugins");
    pluginManager = await createPluginManager(pluginsDir);
  }
  return pluginManager;
}

interface RouteResult {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

function parseBody(body: string): Record<string, unknown> {
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function handlePluginRoutes(
  url: string,
  method: string,
  body: string
): Promise<RouteResult | null> {
  // List installed plugins
  if (url === "/api/plugins" && method === "GET") {
    const pm = await getPluginManager();
    const plugins = pm.getPlugins().map((p) => ({
      id: p.manifest.id,
      name: p.manifest.name,
      version: p.manifest.version,
      description: p.manifest.description,
      author: p.manifest.author,
      category: p.manifest.category,
      tags: p.manifest.tags,
      state: p.state,
      installedAt: p.installation.installedAt,
      updatedAt: p.installation.updatedAt,
      source: p.installation.source,
      capabilities: p.manifest.capabilities,
    }));

    return {
      status: 200,
      body: { plugins, count: plugins.length },
    };
  }

  // Get plugin details
  if (url.match(/^\/api\/plugins\/[^\/]+$/) && method === "GET") {
    const pluginId = url.split("/").pop()!;
    const pm = await getPluginManager();
    const plugin = pm.getPlugin(pluginId);

    if (!plugin) {
      return {
        status: 404,
        body: { error: "Plugin not found" },
      };
    }

    return {
      status: 200,
      body: {
        id: plugin.manifest.id,
        name: plugin.manifest.name,
        version: plugin.manifest.version,
        description: plugin.manifest.description,
        author: plugin.manifest.author,
        homepage: plugin.manifest.homepage,
        license: plugin.manifest.license,
        category: plugin.manifest.category,
        tags: plugin.manifest.tags,
        minMRouteVersion: plugin.manifest.minMRouteVersion,
        capabilities: plugin.manifest.capabilities,
        commands: plugin.manifest.commands,
        hooks: plugin.manifest.hooks,
        dependencies: plugin.manifest.dependencies,
        coworking: plugin.manifest.coworking,
        configSchema: plugin.manifest.configSchema,
        defaultConfig: plugin.manifest.defaultConfig,
        state: plugin.state,
        installedAt: plugin.installation.installedAt,
        updatedAt: plugin.installation.updatedAt,
        source: plugin.installation.source,
        path: plugin.installation.path,
      },
    };
  }

  // Install plugin
  if (url === "/api/plugins/install" && method === "POST") {
    const payload = parseBody(body);
    const pm = await getPluginManager();

    // Build source from payload
    let source: PluginSource;
    const sourceType = payload.source as string | undefined;

    if (!sourceType) {
      return {
        status: 400,
        body: { error: "Source type is required" },
      };
    }

    switch (sourceType) {
      case "github": {
        const url = payload.url as string;
        if (!url) {
          return { status: 400, body: { error: "GitHub URL is required" } };
        }
        source = {
          type: "github",
          url,
          ref: payload.ref as string | undefined,
        };
        break;
      }
      case "git": {
        const url = payload.url as string;
        if (!url) {
          return { status: 400, body: { error: "Git URL is required" } };
        }
        source = {
          type: "git",
          url,
          ref: payload.ref as string | undefined,
        };
        break;
      }
      case "npm": {
        const packageName = payload.package as string;
        if (!packageName) {
          return { status: 400, body: { error: "Package name is required" } };
        }
        source = {
          type: "npm",
          package: packageName,
          version: payload.version as string | undefined,
        };
        break;
      }
      case "url": {
        const url = payload.url as string;
        if (!url) {
          return { status: 400, body: { error: "URL is required" } };
        }
        source = { type: "url", url };
        break;
      }
      case "directory": {
        const path = payload.path as string;
        if (!path) {
          return { status: 400, body: { error: "Directory path is required" } };
        }
        source = { type: "directory", path };
        break;
      }
      case "marketplace": {
        const id = payload.id as string;
        if (!id) {
          return { status: 400, body: { error: "Plugin ID is required" } };
        }
        source = {
          type: "marketplace",
          id,
          version: (payload.version as string | undefined) || "latest",
        };
        break;
      }
      default:
        return {
          status: 400,
          body: { error: `Unknown source type: ${sourceType}` },
        };
    }

    const options: PluginInstallOptions = {
      source,
      force: payload.force === true,
      skipEnable: payload.skipEnable === true,
      installDependencies: payload.installDependencies !== false,
      version: payload.version as string | undefined,
    };

    try {
      const plugin = await pm.installPlugin(options);
      return {
        status: 201,
        body: {
          id: plugin.manifest.id,
          name: plugin.manifest.name,
          version: plugin.manifest.version,
          state: plugin.state,
          installedAt: plugin.installation.installedAt,
        },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to install plugin",
        },
      };
    }
  }

  // Uninstall plugin
  if (url === "/api/plugins/uninstall" && method === "POST") {
    const payload = parseBody(body);
    const pluginId = payload.id as string | undefined;

    if (!pluginId) {
      return {
        status: 400,
        body: { error: "Plugin ID is required" },
      };
    }

    const pm = await getPluginManager();

    if (!pm.isInstalled(pluginId)) {
      return {
        status: 404,
        body: { error: "Plugin not found" },
      };
    }

    const options: PluginUninstallOptions = {
      removeConfig: payload.removeConfig === true,
      keepData: payload.keepData === true,
    };

    try {
      await pm.uninstallPlugin(pluginId, options);
      return {
        status: 200,
        body: { id: pluginId, uninstalled: true },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to uninstall plugin",
        },
      };
    }
  }

  // Enable plugin
  if (url === "/api/plugins/enable" && method === "POST") {
    const payload = parseBody(body);
    const pluginId = payload.id as string | undefined;

    if (!pluginId) {
      return {
        status: 400,
        body: { error: "Plugin ID is required" },
      };
    }

    const pm = await getPluginManager();

    if (!pm.isInstalled(pluginId)) {
      return {
        status: 404,
        body: { error: "Plugin not found" },
      };
    }

    if (pm.isEnabled(pluginId)) {
      return {
        status: 400,
        body: { error: "Plugin is already enabled" },
      };
    }

    try {
      const plugin = await pm.enablePlugin(pluginId);
      return {
        status: 200,
        body: {
          id: plugin.manifest.id,
          name: plugin.manifest.name,
          state: plugin.state,
        },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to enable plugin",
        },
      };
    }
  }

  // Disable plugin
  if (url === "/api/plugins/disable" && method === "POST") {
    const payload = parseBody(body);
    const pluginId = payload.id as string | undefined;

    if (!pluginId) {
      return {
        status: 400,
        body: { error: "Plugin ID is required" },
      };
    }

    const pm = await getPluginManager();

    if (!pm.isInstalled(pluginId)) {
      return {
        status: 404,
        body: { error: "Plugin not found" },
      };
    }

    if (!pm.isEnabled(pluginId)) {
      return {
        status: 400,
        body: { error: "Plugin is not enabled" },
      };
    }

    try {
      await pm.disablePlugin(pluginId);
      return {
        status: 200,
        body: { id: pluginId, disabled: true },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to disable plugin",
        },
      };
    }
  }

  // Update plugin
  if (url === "/api/plugins/update" && method === "POST") {
    const payload = parseBody(body);
    const pluginId = payload.id as string | undefined;

    if (!pluginId) {
      return {
        status: 400,
        body: { error: "Plugin ID is required" },
      };
    }

    const pm = await getPluginManager();

    if (!pm.isInstalled(pluginId)) {
      return {
        status: 404,
        body: { error: "Plugin not found" },
      };
    }

    const options: PluginUpdateOptions = {
      version: payload.version as string | undefined,
      backup: payload.backup === true,
      updateDependencies: payload.updateDependencies === true,
    };

    try {
      const plugin = await pm.updatePlugin(pluginId, options);
      return {
        status: 200,
        body: {
          id: plugin.manifest.id,
          name: plugin.manifest.name,
          version: plugin.manifest.version,
          state: plugin.state,
          updatedAt: plugin.installation.updatedAt,
        },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to update plugin",
        },
      };
    }
  }

  // List marketplace plugins
  if (url === "/api/plugins/marketplace" && method === "GET") {
    const pm = await getPluginManager();

    // Parse query parameters
    const urlObj = new URL(url, "http://localhost");
    const filters: MarketplaceFilters = {};

    const category = urlObj.searchParams.get("category");
    if (category) filters.category = category as MarketplaceFilters["category"];

    const tag = urlObj.searchParams.get("tag");
    if (tag) filters.tag = tag;

    const sort = urlObj.searchParams.get("sort");
    if (sort) filters.sort = sort as MarketplaceFilters["sort"];

    try {
      const plugins = await pm.listMarketplacePlugins(filters);
      return {
        status: 200,
        body: {
          plugins,
          count: plugins.length,
          filters,
        },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to list marketplace plugins",
        },
      };
    }
  }

  // Search marketplace
  if (url === "/api/plugins/marketplace/search" && method === "GET") {
    const pm = await getPluginManager();

    const urlObj = new URL(url, "http://localhost");
    const query = urlObj.searchParams.get("q") ?? "";

    const filters: MarketplaceFilters = {};
    const category = urlObj.searchParams.get("category");
    if (category) filters.category = category as MarketplaceFilters["category"];

    const tag = urlObj.searchParams.get("tag");
    if (tag) filters.tag = tag;

    const sort = urlObj.searchParams.get("sort") ?? "relevance";
    filters.sort = sort as MarketplaceFilters["sort"];

    try {
      const result = await pm.searchMarketplace(query, filters);
      return {
        status: 200,
        body: result,
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to search marketplace",
        },
      };
    }
  }

  // Get marketplace plugin details
  if (url.match(/^\/api\/plugins\/marketplace\/[^\/]+$/) && method === "GET") {
    const pluginId = url.split("/").pop()!;
    const pm = await getPluginManager();

    try {
      const plugin = await pm.getMarketplacePlugin(pluginId);
      if (!plugin) {
        return {
          status: 404,
          body: { error: "Plugin not found in marketplace" },
        };
      }

      return {
        status: 200,
        body: plugin,
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to get marketplace plugin",
        },
      };
    }
  }

  // Get installation progress
  if (url.match(/^\/api\/plugins\/progress\/[^\/]+$/) && method === "GET") {
    const pluginId = url.split("/").pop()!;
    const pm = await getPluginManager();
    const progress = pm.getInstallationProgress(pluginId);

    if (!progress) {
      return {
        status: 404,
        body: { error: "No installation in progress for this plugin" },
      };
    }

    return {
      status: 200,
      body: progress,
    };
  }

  // Get enabled plugins
  if (url === "/api/plugins/enabled" && method === "GET") {
    const pm = await getPluginManager();
    const plugins = pm.getEnabledPlugins().map((p) => ({
      id: p.manifest.id,
      name: p.manifest.name,
      version: p.manifest.version,
      state: p.state,
    }));

    return {
      status: 200,
      body: { plugins, count: plugins.length },
    };
  }

  // Get plugins by category
  if (url.match(/^\/api\/plugins\/category\/[^\/]+$/) && method === "GET") {
    const category = url.split("/").pop()!;
    const pm = await getPluginManager();
    const plugins = pm.getPluginsByCategory(category).map((p) => ({
      id: p.manifest.id,
      name: p.manifest.name,
      version: p.manifest.version,
      category: p.manifest.category,
      state: p.state,
    }));

    return {
      status: 200,
      body: { plugins, count: plugins.length, category },
    };
  }

  // No matching route
  return null;
}

/**
 * Handle plugin installation progress SSE stream
 */
export async function handlePluginProgressStream(
  req: IncomingMessage,
  res: ServerResponse,
  pluginId: string
): Promise<boolean> {
  if (req.url !== `/api/plugins/progress/${pluginId}/stream` || req.method !== "GET") {
    return false;
  }

  const pm = await getPluginManager();

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  // Send initial progress
  const progress = pm.getInstallationProgress(pluginId);
  if (progress) {
    res.write(`data: ${JSON.stringify(progress)}\n\n`);
  }

  // Subscribe to progress events
  const onProgress = (p: { pluginId: string; phase: string; progress: number; message: string }) => {
    if (p.pluginId === pluginId) {
      res.write(`data: ${JSON.stringify(p)}\n\n`);

      // Close connection if complete or error
      if (p.phase === "complete" || p.phase === "error") {
        res.write("data: [DONE]\n\n");
        res.end();
        pm.off("plugin:progress", onProgress);
      }
    }
  };

  pm.on("plugin:progress", onProgress);

  // Handle client disconnect
  req.on("close", () => {
    pm.off("plugin:progress", onProgress);
  });

  return true;
}

/**
 * Handle coworking state sync
 */
export async function handlePluginCoworkingRoutes(
  url: string,
  method: string,
  body: string
): Promise<RouteResult | null> {
  // Get coworking state for all plugins
  if (url === "/api/plugins/coworking/state" && method === "GET") {
    const pm = await getPluginManager();
    const states = pm.getCoworkingStates();
    const serialized: Record<string, Record<string, unknown>> = {};

    for (const [id, state] of states) {
      serialized[id] = state;
    }

    return {
      status: 200,
      body: { states: serialized },
    };
  }

  // Get coworking state for specific plugin
  if (url.match(/^\/api\/plugins\/[^\/]+\/coworking\/state$/) && method === "GET") {
    const pluginId = url.split("/")[3]!;
    const pm = await getPluginManager();
    const states = pm.getCoworkingStates();
    const state = states.get(pluginId);

    if (!state) {
      return {
        status: 404,
        body: { error: "No coworking state found for this plugin" },
      };
    }

    return {
      status: 200,
      body: { pluginId, state },
    };
  }

  // Update coworking state
  if (url.match(/^\/api\/plugins\/[^\/]+\/coworking\/state$/) && method === "POST") {
    const pluginId = url.split("/")[3]!;
    const payload = parseBody(body);
    const state = payload.state as Record<string, unknown> | undefined;

    if (!state || typeof state !== "object") {
      return {
        status: 400,
        body: { error: "State object is required" },
      };
    }

    const pm = await getPluginManager();

    try {
      await pm.syncCoworkingState(pluginId, state);
      return {
        status: 200,
        body: { pluginId, state },
      };
    } catch (error) {
      return {
        status: 500,
        body: {
          error: error instanceof Error ? error.message : "Failed to sync coworking state",
        },
      };
    }
  }

  return null;
}
