import { describe, it, expect, vi, beforeEach } from "vitest";
import { PluginManager } from "../../src/plugin-system/plugin-manager";
import type { PluginManifest, InstalledPlugin } from "../../src/plugin-system/types";

// Mock fs/promises
vi.mock("fs/promises", () => ({
	mkdir: vi.fn(),
	writeFile: vi.fn(),
	readFile: vi.fn(),
	access: vi.fn(),
	stat: vi.fn(),
	readdir: vi.fn(),
	unlink: vi.fn(),
	rm: vi.fn(),
	symlink: vi.fn(),
}));

// Mock child_process
vi.mock("child_process", () => ({
	exec: vi.fn((cmd, opts, callback) => {
		if (callback) callback(null, { stdout: "", stderr: "" });
	}),
}));

// Mock util
vi.mock("util", () => ({
	promisify: vi.fn((fn) => fn),
}));

describe("PluginManager", () => {
	let manager: PluginManager;
	const mockPluginDir = "/tmp/test-plugins";

	beforeEach(() => {
		manager = new PluginManager(mockPluginDir);
	});

	describe("initialization", () => {
		it("should initialize with correct plugin directory", () => {
			expect(manager).toBeDefined();
			expect(manager.pluginDir).toBe(mockPluginDir);
		});

		it("should have empty registry on initialization", () => {
			expect(manager.getInstalledPlugins()).toEqual([]);
		});

		it("should initialize plugins directory", async () => {
			const { mkdir } = await import("fs/promises");
			await manager.initialize();
			expect(mkdir).toHaveBeenCalledWith(mockPluginDir, { recursive: true });
		});
	});

	describe("plugin discovery", () => {
		it("should discover installed plugins", async () => {
			const { readdir, readFile, stat } = await import("fs/promises");

			const mockPlugin: InstalledPlugin = {
				id: "test-plugin",
				name: "Test Plugin",
				version: "1.0.0",
				description: "A test plugin",
				author: "Test Author",
				type: "standalone",
				main: "index.js",
				path: `${mockPluginDir}/test-plugin`,
				enabled: true,
				installedAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};

			vi.mocked(readdir).mockResolvedValue(["test-plugin"] as any);
			vi.mocked(stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(readFile).mockResolvedValue(JSON.stringify(mockPlugin));

			await manager.discoverPlugins();
			const plugins = manager.getInstalledPlugins();

			expect(plugins).toHaveLength(1);
			expect(plugins[0].id).toBe("test-plugin");
		});

		it("should handle non-directory entries in plugins folder", async () => {
			const { readdir, stat } = await import("fs/promises");

			vi.mocked(readdir).mockResolvedValue(["not-a-plugin.txt"] as any);
			vi.mocked(stat).mockResolvedValue({ isDirectory: () => false } as any);

			await manager.discoverPlugins();
			const plugins = manager.getInstalledPlugins();

			expect(plugins).toHaveLength(0);
		});

		it("should skip plugins with invalid manifest", async () => {
			const { readdir, readFile, stat } = await import("fs/promises");

			vi.mocked(readdir).mockResolvedValue(["invalid-plugin"] as any);
			vi.mocked(stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(readFile).mockResolvedValue("not valid json");

			await manager.discoverPlugins();
			const plugins = manager.getInstalledPlugins();

			expect(plugins).toHaveLength(0);
		});

		it("should handle empty plugins directory", async () => {
			const { readdir } = await import("fs/promises");
			vi.mocked(readdir).mockResolvedValue([] as any);

			await manager.discoverPlugins();
			const plugins = manager.getInstalledPlugins();

			expect(plugins).toHaveLength(0);
		});
	});

	describe("plugin loading", () => {
		it("should load a plugin", async () => {
			const mockManifest: PluginManifest = {
				id: "coworker-plugin",
				name: "Coworker Plugin",
				version: "1.0.0",
				description: "A coworker plugin",
				author: "Test Author",
				type: "coworker",
				main: "index.js",
				skills: ["skill1", "skill2"],
				commands: [
					{
						name: "test-command",
						description: "Test command",
						args: [{ name: "arg1", description: "First arg", required: true }],
					},
				],
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			const plugin = manager.getPlugin("coworker-plugin");

			expect(plugin).toBeDefined();
			expect(plugin?.id).toBe("coworker-plugin");
			expect(plugin?.type).toBe("coworker");
		});

		it("should not load duplicate plugins", async () => {
			const mockManifest: PluginManifest = {
				id: "duplicate-plugin",
				name: "Duplicate Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			await manager.loadPlugin(mockManifest, "/path/to/plugin2");

			const plugins = manager.getInstalledPlugins();
			expect(plugins).toHaveLength(1);
		});

		it("should track loaded skills from coworker plugin", async () => {
			const mockManifest: PluginManifest = {
				id: "skill-plugin",
				name: "Skill Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "coworker",
				main: "index.js",
				skills: ["skill-a", "skill-b", "skill-c"],
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			const skills = manager.getLoadedSkills();

			expect(skills).toContain("skill-a");
			expect(skills).toContain("skill-b");
			expect(skills).toContain("skill-c");
		});
	});

	describe("plugin execution", () => {
		it("should execute plugin command", async () => {
			const { exec } = await import("child_process");

			const mockManifest: PluginManifest = {
				id: "exec-plugin",
				name: "Exec Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
				commands: [
					{
						name: "run",
						description: "Run command",
						args: [],
					},
				],
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			await manager.executeCommand("exec-plugin", "run", []);

			expect(exec).toHaveBeenCalled();
		});

		it("should throw error for unknown plugin", async () => {
			await expect(
				manager.executeCommand("unknown-plugin", "cmd", [])
			).rejects.toThrow("Plugin not found");
		});

		it("should throw error for disabled plugin", async () => {
			const mockManifest: PluginManifest = {
				id: "disabled-plugin",
				name: "Disabled Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			manager.disablePlugin("disabled-plugin");

			await expect(
				manager.executeCommand("disabled-plugin", "cmd", [])
			).rejects.toThrow("Plugin is disabled");
		});
	});

	describe("plugin state management", () => {
		it("should enable plugin", async () => {
			const mockManifest: PluginManifest = {
				id: "enable-test",
				name: "Enable Test",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			manager.disablePlugin("enable-test");
			manager.enablePlugin("enable-test");

			const plugin = manager.getPlugin("enable-test");
			expect(plugin?.enabled).toBe(true);
		});

		it("should disable plugin", async () => {
			const mockManifest: PluginManifest = {
				id: "disable-test",
				name: "Disable Test",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			manager.disablePlugin("disable-test");

			const plugin = manager.getPlugin("disable-test");
			expect(plugin?.enabled).toBe(false);
		});

		it("should throw error enabling unknown plugin", () => {
			expect(() => manager.enablePlugin("unknown")).toThrow("Plugin not found");
		});

		it("should throw error disabling unknown plugin", () => {
			expect(() => manager.disablePlugin("unknown")).toThrow("Plugin not found");
		});
	});

	describe("plugin filtering", () => {
		it("should get only enabled plugins", async () => {
			const enabledPlugin: PluginManifest = {
				id: "enabled",
				name: "Enabled Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			const disabledPlugin: PluginManifest = {
				id: "disabled",
				name: "Disabled Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(enabledPlugin, "/path/enabled");
			await manager.loadPlugin(disabledPlugin, "/path/disabled");
			manager.disablePlugin("disabled");

			const enabledPlugins = manager.getEnabledPlugins();
			expect(enabledPlugins).toHaveLength(1);
			expect(enabledPlugins[0].id).toBe("enabled");
		});

		it("should get only coworker plugins", async () => {
			const coworkerPlugin: PluginManifest = {
				id: "coworker",
				name: "Coworker Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "coworker",
				main: "index.js",
			};

			const standalonePlugin: PluginManifest = {
				id: "standalone",
				name: "Standalone Plugin",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(coworkerPlugin, "/path/coworker");
			await manager.loadPlugin(standalonePlugin, "/path/standalone");

			const coworkerPlugins = manager.getCoworkerPlugins();
			expect(coworkerPlugins).toHaveLength(1);
			expect(coworkerPlugins[0].id).toBe("coworker");
		});
	});

	describe("event handling", () => {
		it("should emit plugin:loaded event", async () => {
			const listener = vi.fn();
			manager.on("plugin:loaded", listener);

			const mockManifest: PluginManifest = {
				id: "event-test",
				name: "Event Test",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");

			expect(listener).toHaveBeenCalledWith(expect.objectContaining({ id: "event-test" }));
		});

		it("should emit plugin:enabled event", async () => {
			const listener = vi.fn();
			manager.on("plugin:enabled", listener);

			const mockManifest: PluginManifest = {
				id: "enable-event",
				name: "Enable Event",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			manager.disablePlugin("enable-event");
			manager.enablePlugin("enable-event");

			expect(listener).toHaveBeenCalledWith(expect.objectContaining({ id: "enable-event" }));
		});

		it("should emit plugin:disabled event", async () => {
			const listener = vi.fn();
			manager.on("plugin:disabled", listener);

			const mockManifest: PluginManifest = {
				id: "disable-event",
				name: "Disable Event",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			manager.disablePlugin("disable-event");

			expect(listener).toHaveBeenCalledWith(expect.objectContaining({ id: "disable-event" }));
		});
	});

	describe("cleanup", () => {
		it("should clear all plugins on cleanup", async () => {
			const mockManifest: PluginManifest = {
				id: "cleanup-test",
				name: "Cleanup Test",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			await manager.loadPlugin(mockManifest, "/path/to/plugin");
			manager.cleanup();

			expect(manager.getInstalledPlugins()).toHaveLength(0);
		});
	});
});
