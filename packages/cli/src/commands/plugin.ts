/**
 * mRoute CLI - Plugin Command
 * Manage plugins: install, uninstall, enable, disable, update, marketplace
 */

import type { Command, CommandContext, CommandResult } from "../types.js";
import { output } from "../output.js";
import { select, confirm, input } from "../prompt.js";
import { join } from "node:path";
import { homedir } from "node:os";
import type {
  PluginManager,
  PluginSource,
  PluginInstance,
  MarketplacePlugin,
  MarketplaceFilters,
} from "@mroute/core";

// Singleton plugin manager
let pluginManager: PluginManager | undefined;

async function getPluginManager(): Promise<PluginManager> {
  if (!pluginManager) {
    const { createPluginManager } = await import("@mroute/core");
    const pluginsDir = join(homedir(), ".mroute", "plugins");
    pluginManager = await createPluginManager(pluginsDir);
  }
  return pluginManager;
}

// =============================================================================
// List Plugins
// =============================================================================

async function listAction(ctx: CommandContext): Promise<CommandResult> {
  const pm = await getPluginManager();
  const plugins = pm.getPlugins();

  if (ctx.flags.json) {
    return {
      success: true,
      data: plugins.map((p) => ({
        id: p.manifest.id,
        name: p.manifest.name,
        version: p.manifest.version,
        description: p.manifest.description,
        author: p.manifest.author,
        category: p.manifest.category,
        state: p.state,
        installedAt: p.installation.installedAt,
      })),
    };
  }

  if (plugins.length === 0) {
    output.printInfo("No plugins installed");
    output.printInfo(`Run ${output.highlight("mroute plugin install <source>")} to install a plugin`);
    output.printInfo(`Run ${output.highlight("mroute plugin marketplace")} to browse available plugins`);
    return { success: true };
  }

  output.writeln();
  output.writeln(output.bold("Installed Plugins:"));
  output.writeln();

  output.printTable({
    columns: [
      { key: "name", header: "Plugin" },
      { key: "version", header: "Version" },
      { key: "category", header: "Category" },
      { key: "state", header: "State" },
    ],
    data: plugins.map((p) => ({
      name: p.manifest.name,
      version: output.dim(p.manifest.version),
      category: output.dim(p.manifest.category),
      state: formatState(p.state),
    })),
  });

  const enabled = plugins.filter((p) => p.state === "enabled").length;
  output.writeln();
  output.printInfo(`${enabled}/${plugins.length} plugins enabled`);

  return { success: true };
}

// =============================================================================
// Install Plugin
// =============================================================================

async function installAction(ctx: CommandContext): Promise<CommandResult> {
  const source = ctx.args[0];

  if (!source) {
    // Interactive install
    return await interactiveInstall(ctx);
  }

  // Parse source
  const pluginSource = parseSource(source);
  if (!pluginSource) {
    output.printError(`Invalid source: ${source}`);
    output.printInfo("Supported sources:");
    output.printInfo("  GitHub: github:user/repo or https://github.com/user/repo");
    output.printInfo("  Git: git:https://example.com/repo.git");
    output.printInfo("  NPM: npm:package-name");
    output.printInfo("  URL: https://example.com/plugin.zip");
    output.printInfo("  Directory: /path/to/plugin or ./relative/path");
    return { success: false, exitCode: 1 };
  }

  const pm = await getPluginManager();

  output.writeln();
  output.writeln(`Installing from ${formatSource(pluginSource)}...`);

  try {
    const plugin = await pm.installPlugin({
      source: pluginSource,
      force: ctx.flags.force === true,
      skipEnable: ctx.flags["skip-enable"] === true,
      installDependencies: ctx.flags["no-deps"] !== true,
      version: ctx.flags.version as string | undefined,
    });

    output.printSuccess(`Installed ${plugin.manifest.name} v${plugin.manifest.version}`);

    if (!ctx.flags["skip-enable"]) {
      output.printInfo(`Plugin is now enabled and ready to use`);
    }

    return {
      success: true,
      data: {
        id: plugin.manifest.id,
        name: plugin.manifest.name,
        version: plugin.manifest.version,
        state: plugin.state,
      },
    };
  } catch (error) {
    output.printError(`Installation failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function interactiveInstall(ctx: CommandContext): Promise<CommandResult> {
  output.writeln();
  output.writeln(output.bold("Install Plugin"));
  output.writeln();

  const sourceType = await select({ message: "Source type:", options: [
    { value: "github", label: "GitHub repository" },
    { value: "npm", label: "NPM package" },
    { value: "marketplace", label: "mRoute Marketplace" },
    { value: "directory", label: "Local directory" },
  ]});

  if (!sourceType) {
    return { success: false, exitCode: 1 };
  }

  let pluginSource: PluginSource | null = null;

  switch (sourceType) {
    case "github": {
      const url = await input({ message: "GitHub URL (user/repo or full URL):" });
      if (!url) return { success: false, exitCode: 1 };
      pluginSource = { type: "github", url };
      break;
    }
    case "npm": {
      const packageName = await input({ message: "NPM package name:" });
      if (!packageName) return { success: false, exitCode: 1 };
      const version = await input({ message: "Version (optional, press Enter for latest):" });
      pluginSource = {
        type: "npm",
        package: packageName,
        version: version || undefined,
      };
      break;
    }
    case "marketplace": {
      return await marketplaceInstall(ctx);
    }
    case "directory": {
      const path = await input({ message: "Directory path:" });
      if (!path) return { success: false, exitCode: 1 };
      pluginSource = { type: "directory", path };
      break;
    }
  }

  if (!pluginSource) {
    return { success: false, exitCode: 1 };
  }

  const pm = await getPluginManager();

  output.writeln();
  output.writeln(`Installing from ${formatSource(pluginSource)}...`);

  try {
    const plugin = await pm.installPlugin({
      source: pluginSource,
      installDependencies: true,
    });

    output.printSuccess(`Installed ${plugin.manifest.name} v${plugin.manifest.version}`);
    output.printInfo("Plugin is now enabled and ready to use");

    return { success: true };
  } catch (error) {
    output.printError(`Installation failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Uninstall Plugin
// =============================================================================

async function uninstallAction(ctx: CommandContext): Promise<CommandResult> {
  const pluginId = ctx.args[0];

  if (!pluginId) {
    output.printError("Plugin ID required");
    output.printInfo("Usage: mroute plugin uninstall <plugin-id>");
    return { success: false, exitCode: 1 };
  }

  const pm = await getPluginManager();
  const plugin = pm.getPlugin(pluginId);

  if (!plugin) {
    output.printError(`Plugin not found: ${pluginId}`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.yes || (await confirm({ message: `Uninstall ${plugin.manifest.name}?`, default: false }))) {
    try {
      await pm.uninstallPlugin(pluginId, {
        removeConfig: ctx.flags["remove-config"] === true,
        keepData: ctx.flags["keep-data"] === true,
      });

      output.printSuccess(`Uninstalled ${plugin.manifest.name}`);
      return { success: true };
    } catch (error) {
      output.printError(`Uninstall failed: ${error instanceof Error ? error.message : String(error)}`);
      return { success: false, exitCode: 1 };
    }
  }

  return { success: false };
}

// =============================================================================
// Enable Plugin
// =============================================================================

async function enableAction(ctx: CommandContext): Promise<CommandResult> {
  const pluginId = ctx.args[0];

  if (!pluginId) {
    // Interactive selection
    const pm = await getPluginManager();
    const disabled = pm.getPlugins().filter((p) => p.state === "disabled");

    if (disabled.length === 0) {
      output.printInfo("No disabled plugins");
      return { success: true };
    }

    const selected = await select({
      message: "Select plugin to enable:",
      options: disabled.map((p) => ({
        value: p.manifest.id,
        label: `${p.manifest.name} (${output.dim(p.manifest.version)})`,
      })),
    });

    if (!selected) {
      return { success: false, exitCode: 1 };
    }

    return await enablePlugin(selected);
  }

  return await enablePlugin(pluginId);
}

async function enablePlugin(pluginId: string): Promise<CommandResult> {
  const pm = await getPluginManager();
  const plugin = pm.getPlugin(pluginId);

  if (!plugin) {
    output.printError(`Plugin not found: ${pluginId}`);
    return { success: false, exitCode: 1 };
  }

  if (plugin.state === "enabled") {
    output.printInfo(`${plugin.manifest.name} is already enabled`);
    return { success: true };
  }

  try {
    await pm.enablePlugin(pluginId);
    output.printSuccess(`Enabled ${plugin.manifest.name}`);
    return { success: true };
  } catch (error) {
    output.printError(`Enable failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Disable Plugin
// =============================================================================

async function disableAction(ctx: CommandContext): Promise<CommandResult> {
  const pluginId = ctx.args[0];

  if (!pluginId) {
    // Interactive selection
    const pm = await getPluginManager();
    const enabled = pm.getEnabledPlugins();

    if (enabled.length === 0) {
      output.printInfo("No enabled plugins");
      return { success: true };
    }

    const selected = await select({
      message: "Select plugin to disable:",
      options: enabled.map((p) => ({
        value: p.manifest.id,
        label: `${p.manifest.name} (${output.dim(p.manifest.version)})`,
      })),
    });

    if (!selected) {
      return { success: false, exitCode: 1 };
    }

    return await disablePlugin(selected);
  }

  return await disablePlugin(pluginId);
}

async function disablePlugin(pluginId: string): Promise<CommandResult> {
  const pm = await getPluginManager();
  const plugin = pm.getPlugin(pluginId);

  if (!plugin) {
    output.printError(`Plugin not found: ${pluginId}`);
    return { success: false, exitCode: 1 };
  }

  if (plugin.state !== "enabled") {
    output.printInfo(`${plugin.manifest.name} is not enabled`);
    return { success: true };
  }

  try {
    await pm.disablePlugin(pluginId);
    output.printSuccess(`Disabled ${plugin.manifest.name}`);
    return { success: true };
  } catch (error) {
    output.printError(`Disable failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Update Plugin
// =============================================================================

async function updateAction(ctx: CommandContext): Promise<CommandResult> {
  const pluginId = ctx.args[0];

  if (!pluginId) {
    // Update all plugins
    const pm = await getPluginManager();
    const plugins = pm.getPlugins();

    if (plugins.length === 0) {
      output.printInfo("No plugins installed");
      return { success: true };
    }

    output.writeln();
    output.writeln("Checking for updates...");
    output.writeln();

    let updated = 0;
    for (const plugin of plugins) {
      try {
        const updatedPlugin = await pm.updatePlugin(plugin.manifest.id, {
          backup: true,
          updateDependencies: true,
        });
        output.printSuccess(`Updated ${plugin.manifest.name} to v${updatedPlugin.manifest.version}`);
        updated++;
      } catch {
        output.printWarning(`No update available for ${plugin.manifest.name}`);
      }
    }

    output.writeln();
    output.printInfo(`${updated}/${plugins.length} plugins updated`);
    return { success: true };
  }

  const pm = await getPluginManager();
  const plugin = pm.getPlugin(pluginId);

  if (!plugin) {
    output.printError(`Plugin not found: ${pluginId}`);
    return { success: false, exitCode: 1 };
  }

  try {
    const updated = await pm.updatePlugin(pluginId, {
      version: ctx.flags.version as string | undefined,
      backup: ctx.flags.backup !== false,
      updateDependencies: true,
    });

    output.printSuccess(`Updated ${plugin.manifest.name} to v${updated.manifest.version}`);
    return { success: true };
  } catch (error) {
    output.printError(`Update failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Plugin Info
// =============================================================================

async function infoAction(ctx: CommandContext): Promise<CommandResult> {
  const pluginId = ctx.args[0];

  if (!pluginId) {
    output.printError("Plugin ID required");
    output.printInfo("Usage: mroute plugin info <plugin-id>");
    return { success: false, exitCode: 1 };
  }

  const pm = await getPluginManager();
  const plugin = pm.getPlugin(pluginId);

  if (!plugin) {
    output.printError(`Plugin not found: ${pluginId}`);
    return { success: false, exitCode: 1 };
  }

  if (ctx.flags.json) {
    return {
      success: true,
      data: {
        id: plugin.manifest.id,
        name: plugin.manifest.name,
        version: plugin.manifest.version,
        description: plugin.manifest.description,
        author: plugin.manifest.author,
        homepage: plugin.manifest.homepage,
        license: plugin.manifest.license,
        category: plugin.manifest.category,
        tags: plugin.manifest.tags,
        capabilities: plugin.manifest.capabilities,
        commands: plugin.manifest.commands,
        dependencies: plugin.manifest.dependencies,
        state: plugin.state,
        installedAt: plugin.installation.installedAt,
        updatedAt: plugin.installation.updatedAt,
        source: plugin.installation.source,
      },
    };
  }

  output.writeln();
  output.writeln(output.bold(plugin.manifest.name));
  output.writeln(output.dim("─".repeat(plugin.manifest.name.length)));
  output.writeln();

  output.writeln(`${output.bold("ID:")} ${plugin.manifest.id}`);
  output.writeln(`${output.bold("Version:")} ${plugin.manifest.version}`);
  output.writeln(`${output.bold("Description:")} ${plugin.manifest.description}`);
  output.writeln(`${output.bold("Author:")} ${plugin.manifest.author.name}${plugin.manifest.author.email ? ` <${plugin.manifest.author.email}>` : ""}`);
  output.writeln(`${output.bold("Category:")} ${plugin.manifest.category}`);
  output.writeln(`${output.bold("State:")} ${formatState(plugin.state)}`);

  if (plugin.manifest.homepage) {
    output.writeln(`${output.bold("Homepage:")} ${output.highlight(plugin.manifest.homepage)}`);
  }

  if (plugin.manifest.license) {
    output.writeln(`${output.bold("License:")} ${plugin.manifest.license}`);
  }

  if (plugin.manifest.tags && plugin.manifest.tags.length > 0) {
    output.writeln(`${output.bold("Tags:")} ${plugin.manifest.tags.join(", ")}`);
  }

  if (plugin.manifest.capabilities) {
    const caps = Object.entries(plugin.manifest.capabilities)
      .filter(([, v]) => v === true)
      .map(([k]) => k.replace("provides", "").replace("supports", ""));
    if (caps.length > 0) {
      output.writeln(`${output.bold("Capabilities:")} ${caps.join(", ")}`);
    }
  }

  if (plugin.manifest.commands && plugin.manifest.commands.length > 0) {
    output.writeln();
    output.writeln(output.bold("Commands:"));
    for (const cmd of plugin.manifest.commands) {
      output.writeln(`  ${output.highlight(cmd.name)} - ${cmd.description}`);
    }
  }

  if (plugin.manifest.dependencies && plugin.manifest.dependencies.length > 0) {
    output.writeln();
    output.writeln(output.bold("Dependencies:"));
    for (const dep of plugin.manifest.dependencies) {
      output.writeln(`  ${dep.id}@${dep.version}${dep.optional ? output.dim(" (optional)") : ""}`);
    }
  }

  output.writeln();
  output.writeln(output.bold("Installation:"));
  output.writeln(`  ${output.bold("Source:")} ${formatSource(plugin.installation.source)}`);
  output.writeln(`  ${output.bold("Installed:")} ${plugin.installation.installedAt.toLocaleDateString()}`);
  if (plugin.installation.updatedAt) {
    output.writeln(`  ${output.bold("Updated:")} ${plugin.installation.updatedAt.toLocaleDateString()}`);
  }

  return { success: true };
}

// =============================================================================
// Marketplace
// =============================================================================

async function marketplaceAction(ctx: CommandContext): Promise<CommandResult> {
  const pm = await getPluginManager();

  output.writeln();
  output.writeln("Loading marketplace...");
  output.writeln();

  try {
    const filters: MarketplaceFilters = {};
    if (ctx.flags.category) filters.category = ctx.flags.category as MarketplaceFilters["category"];
    if (ctx.flags.tag) filters.tag = ctx.flags.tag as string;

    const plugins = await pm.listMarketplacePlugins(filters);

    if (ctx.flags.json) {
      return { success: true, data: plugins };
    }

    if (plugins.length === 0) {
      output.printInfo("No plugins found in marketplace");
      return { success: true };
    }

    output.writeln(output.bold("Available Plugins:"));
    output.writeln();

    output.printTable({
      columns: [
        { key: "name", header: "Plugin" },
        { key: "author", header: "Author" },
        { key: "version", header: "Version" },
        { key: "downloads", header: "Downloads" },
        { key: "rating", header: "Rating" },
      ],
      data: plugins.slice(0, 20).map((p) => ({
        name: p.name,
        author: output.dim(p.author.name),
        version: output.dim(p.version),
        downloads: formatNumber(p.downloads),
        rating: p.rating ? `${p.rating.toFixed(1)} ${output.dim(`(${p.ratingCount})`)}` : output.dim("-"),
      })),
    });

    if (plugins.length > 20) {
      output.writeln();
      output.printInfo(`... and ${plugins.length - 20} more plugins`);
    }

    output.writeln();
    output.printInfo(`Run ${output.highlight("mroute plugin marketplace <plugin-id>")} for details`);
    output.printInfo(`Run ${output.highlight("mroute plugin install <plugin-id> --marketplace")} to install`);

    return { success: true };
  } catch (error) {
    output.printError(`Failed to load marketplace: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function marketplaceInstall(ctx: CommandContext): Promise<CommandResult> {
  const pm = await getPluginManager();

  output.writeln();
  output.writeln("Loading marketplace...");

  try {
    const plugins = await pm.listMarketplacePlugins();

    if (plugins.length === 0) {
      output.printInfo("No plugins available in marketplace");
      return { success: false, exitCode: 1 };
    }

    const selected = await select({
      message: "Select plugin to install:",
      options: plugins.map((p) => ({
        value: p.id,
        label: `${p.name} ${output.dim(`by ${p.author.name}`)}`,
        hint: p.description.substring(0, 60) + (p.description.length > 60 ? "..." : ""),
      })),
    });

    if (!selected) {
      return { success: false, exitCode: 1 };
    }

    const plugin = plugins.find((p) => p.id === selected);
    if (!plugin) {
      return { success: false, exitCode: 1 };
    }

    output.writeln();
    output.writeln(output.bold(plugin.name));
    output.writeln(plugin.description);
    output.writeln();

    if (await confirm({ message: `Install ${plugin.name}?`, default: true })) {
      const installed = await pm.installPlugin({
        source: { type: "marketplace", id: plugin.id, version: plugin.version },
        installDependencies: true,
      });

      output.printSuccess(`Installed ${installed.manifest.name} v${installed.manifest.version}`);
      return { success: true };
    }

    return { success: false };
  } catch (error) {
    output.printError(`Failed to install: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

async function marketplaceInfoAction(ctx: CommandContext): Promise<CommandResult> {
  const pluginId = ctx.args[0];

  if (!pluginId) {
    // Show marketplace list
    return await marketplaceAction(ctx);
  }

  const pm = await getPluginManager();

  try {
    const plugin = await pm.getMarketplacePlugin(pluginId);

    if (!plugin) {
      output.printError(`Plugin not found in marketplace: ${pluginId}`);
      return { success: false, exitCode: 1 };
    }

    if (ctx.flags.json) {
      return { success: true, data: plugin };
    }

    output.writeln();
    output.writeln(output.bold(plugin.name));
    output.writeln(output.dim("─".repeat(plugin.name.length)));
    output.writeln();

    output.writeln(plugin.description);
    output.writeln();

    output.writeln(`${output.bold("Author:")} ${plugin.author.name}${plugin.author.email ? ` <${plugin.author.email}>` : ""}`);
    output.writeln(`${output.bold("Version:")} ${plugin.version}`);
    output.writeln(`${output.bold("Category:")} ${plugin.category}`);
    output.writeln(`${output.bold("Downloads:")} ${formatNumber(plugin.downloads)}`);

    if (plugin.rating) {
      output.writeln(`${output.bold("Rating:")} ${plugin.rating.toFixed(1)}/5 (${plugin.ratingCount} ratings)`);
    }

    if (plugin.homepage) {
      output.writeln(`${output.bold("Homepage:")} ${output.highlight(plugin.homepage)}`);
    }

    if (plugin.tags.length > 0) {
      output.writeln(`${output.bold("Tags:")} ${plugin.tags.join(", ")}`);
    }

    output.writeln();
    output.writeln(`${output.bold("Min mRoute Version:")} ${plugin.minMRouteVersion}`);

    const installed = pm.isInstalled(plugin.id);
    if (installed) {
      const localPlugin = pm.getPlugin(plugin.id);
      output.writeln();
      output.printInfo(`Installed: v${localPlugin?.manifest.version}`);
      output.printInfo(`Run ${output.highlight(`mroute plugin update ${plugin.id}`)} to update`);
    } else {
      output.writeln();
      output.printInfo(`Run ${output.highlight(`mroute plugin install ${plugin.id} --marketplace`)} to install`);
    }

    return { success: true };
  } catch (error) {
    output.printError(`Failed to get plugin info: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Search Marketplace
// =============================================================================

async function searchAction(ctx: CommandContext): Promise<CommandResult> {
  const query = ctx.args.join(" ");

  if (!query) {
    output.printError("Search query required");
    output.printInfo("Usage: mroute plugin search <query>");
    return { success: false, exitCode: 1 };
  }

  const pm = await getPluginManager();

  output.writeln();
  output.writeln(`Searching for "${query}"...`);
  output.writeln();

  try {
    const result = await pm.searchMarketplace(query, {
      sort: "relevance",
    });

    if (ctx.flags.json) {
      return { success: true, data: result };
    }

    if (result.plugins.length === 0) {
      output.printInfo("No plugins found matching your search");
      return { success: true };
    }

    output.writeln(output.bold(`Found ${result.total} plugins:`));
    output.writeln();

    output.printTable({
      columns: [
        { key: "name", header: "Plugin" },
        { key: "author", header: "Author" },
        { key: "description", header: "Description" },
      ],
      data: result.plugins.map((p) => ({
        name: p.name,
        author: output.dim(p.author.name),
        description: p.description.substring(0, 50) + (p.description.length > 50 ? "..." : ""),
      })),
    });

    return { success: true };
  } catch (error) {
    output.printError(`Search failed: ${error instanceof Error ? error.message : String(error)}`);
    return { success: false, exitCode: 1 };
  }
}

// =============================================================================
// Main Plugin Action
// =============================================================================

async function pluginAction(ctx: CommandContext): Promise<CommandResult> {
  const pm = await getPluginManager();
  const plugins = pm.getPlugins();

  if (plugins.length === 0) {
    output.writeln();
    output.printInfo("No plugins installed");
    output.writeln();
    output.writeln("Quick commands:");
    output.writeln(`  ${output.highlight("mroute plugin marketplace")} - Browse available plugins`);
    output.writeln(`  ${output.highlight("mroute plugin install <source>")} - Install a plugin`);
    return { success: true };
  }

  const enabled = plugins.filter((p) => p.state === "enabled").length;

  output.writeln();
  output.printInfo(`${enabled}/${plugins.length} plugins enabled`);
  output.writeln();

  output.writeln("Quick commands:");
  output.writeln(`  ${output.highlight("mroute plugin list")} - List all plugins`);
  output.writeln(`  ${output.highlight("mroute plugin marketplace")} - Browse marketplace`);
  output.writeln(`  ${output.highlight("mroute plugin info <id>")} - Show plugin details`);

  return { success: true };
}

// =============================================================================
// Helpers
// =============================================================================

function parseSource(source: string): PluginSource | null {
  // GitHub: github:user/repo or https://github.com/user/repo
  if (source.startsWith("github:")) {
    return { type: "github", url: source.substring(7) };
  }
  if (source.startsWith("https://github.com/") || source.startsWith("http://github.com/")) {
    return { type: "github", url: source };
  }

  // Git: git:<url>
  if (source.startsWith("git:")) {
    return { type: "git", url: source.substring(4) };
  }

  // NPM: npm:package-name
  if (source.startsWith("npm:")) {
    return { type: "npm", package: source.substring(4) };
  }

  // URL: http:// or https://
  if (source.startsWith("http://") || source.startsWith("https://")) {
    return { type: "url", url: source };
  }

  // Directory: starts with / or ./ or ../
  if (source.startsWith("/") || source.startsWith("./") || source.startsWith("../")) {
    return { type: "directory", path: source };
  }

  // Marketplace: just a plugin ID (requires version)
  if (/^[a-z0-9-]+$/i.test(source)) {
    return { type: "marketplace", id: source, version: "latest" };
  }

  return null;
}

function formatSource(source: PluginSource): string {
  switch (source.type) {
    case "github":
      return `github:${source.url}`;
    case "git":
      return `git:${source.url}`;
    case "npm":
      return `npm:${source.package}`;
    case "url":
      return source.url;
    case "directory":
      return source.path;
    case "marketplace":
      return `marketplace:${source.id}`;
  }
}

function formatState(state: string): string {
  switch (state) {
    case "enabled":
      return output.success("enabled");
    case "disabled":
      return output.warning("disabled");
    case "error":
      return output.error("error");
    case "installed":
      return output.dim("installed");
    case "updating":
      return output.dim("updating");
    default:
      return output.dim(state);
  }
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + "M";
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + "K";
  }
  return num.toString();
}

// =============================================================================
// Command Definition
// =============================================================================

export const pluginCommand: Command = {
  name: "plugin",
  description: "Manage mRoute plugins",
  category: "config",
  aliases: ["plugins"],
  options: [
    { name: "json", description: "Output in JSON format", type: "boolean" },
    { name: "yes", description: "Auto-confirm prompts", type: "boolean", short: "y" },
    { name: "force", description: "Force reinstall if already exists", type: "boolean", short: "f" },
    { name: "skip-enable", description: "Don't enable after install", type: "boolean" },
    { name: "no-deps", description: "Don't install dependencies", type: "boolean" },
    { name: "version", description: "Version to install", type: "string", short: "v" },
    { name: "backup", description: "Create backup before update", type: "boolean" },
    { name: "remove-config", description: "Remove configuration on uninstall", type: "boolean" },
    { name: "keep-data", description: "Keep plugin data on uninstall", type: "boolean" },
    { name: "category", description: "Filter by category", type: "string", short: "c" },
    { name: "tag", description: "Filter by tag", type: "string", short: "t" },
  ],
  subcommands: [
    {
      name: "list",
      description: "List installed plugins",
      aliases: ["ls"],
      action: listAction,
    },
    {
      name: "install",
      description: "Install a plugin from source",
      options: [
        { name: "force", description: "Force reinstall", type: "boolean", short: "f" },
        { name: "skip-enable", description: "Don't enable after install", type: "boolean" },
        { name: "no-deps", description: "Skip dependency installation", type: "boolean" },
        { name: "version", description: "Version to install", type: "string", short: "v" },
      ],
      action: installAction,
    },
    {
      name: "uninstall",
      description: "Uninstall a plugin",
      aliases: ["remove", "rm"],
      options: [
        { name: "yes", description: "Auto-confirm", type: "boolean", short: "y" },
        { name: "remove-config", description: "Remove configuration", type: "boolean" },
        { name: "keep-data", description: "Keep plugin data", type: "boolean" },
      ],
      action: uninstallAction,
    },
    {
      name: "enable",
      description: "Enable a plugin",
      action: enableAction,
    },
    {
      name: "disable",
      description: "Disable a plugin",
      action: disableAction,
    },
    {
      name: "update",
      description: "Update plugin(s)",
      options: [
        { name: "version", description: "Target version", type: "string", short: "v" },
        { name: "backup", description: "Create backup", type: "boolean" },
        { name: "no-backup", description: "Don't create backup", type: "boolean" },
      ],
      action: updateAction,
    },
    {
      name: "info",
      description: "Show plugin details",
      aliases: ["show", "details"],
      options: [{ name: "json", description: "Output in JSON", type: "boolean" }],
      action: infoAction,
    },
    {
      name: "marketplace",
      description: "Browse plugin marketplace",
      aliases: ["market", "store"],
      options: [
        { name: "category", description: "Filter by category", type: "string", short: "c" },
        { name: "tag", description: "Filter by tag", type: "string", short: "t" },
        { name: "json", description: "Output in JSON", type: "boolean" },
      ],
      action: marketplaceInfoAction,
    },
    {
      name: "search",
      description: "Search marketplace",
      options: [{ name: "json", description: "Output in JSON", type: "boolean" }],
      action: searchAction,
    },
  ],
  examples: [
    { command: "mroute plugin", description: "Show plugin overview" },
    { command: "mroute plugin list", description: "List installed plugins" },
    { command: "mroute plugin install github:user/repo", description: "Install from GitHub" },
    { command: "mroute plugin install npm:mroute-plugin-name", description: "Install from NPM" },
    { command: "mroute plugin install /path/to/plugin", description: "Install from directory" },
    { command: "mroute plugin uninstall plugin-id --yes", description: "Uninstall without prompt" },
    { command: "mroute plugin enable plugin-id", description: "Enable a plugin" },
    { command: "mroute plugin disable plugin-id", description: "Disable a plugin" },
    { command: "mroute plugin update", description: "Update all plugins" },
    { command: "mroute plugin update plugin-id", description: "Update specific plugin" },
    { command: "mroute plugin marketplace", description: "Browse marketplace" },
    { command: "mroute plugin search search-term", description: "Search marketplace" },
    { command: "mroute plugin info plugin-id", description: "Show plugin details" },
  ],
  action: pluginAction,
};
