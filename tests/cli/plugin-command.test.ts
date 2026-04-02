import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Command } from "commander";
import { createPluginCommands } from "../../src/cli/commands/plugin";
import { PluginManager } from "../../src/plugin-system/plugin-manager";
import { PluginMarketplace } from "../../src/plugin-system/marketplace";
import type { PluginManifest, InstalledPlugin } from "../../src/plugin-system/types";

// Mock dependencies
vi.mock("fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("fs/promises")>();
	return {
		...actual,
		mkdir: vi.fn(),
		writeFile: vi.fn(),
		readFile: vi.fn(),
		access: vi.fn(),
		stat: vi.fn(),
		readdir: vi.fn(),
		unlink: vi.fn(),
		rm: vi.fn(),
		cp: vi.fn(),
		symlink: vi.fn(),
	};
});

vi.mock("child_process", () => ({
	exec: vi.fn((cmd, opts, callback) => {
		if (callback) callback(null, { stdout: "", stderr: "" });
	}),
}));

vi.mock("util", () => ({
	promisify: vi.fn((fn) => fn),
}));

const mockConsoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
const mockConsoleError = vi.spyOn(console, "error").mockImplementation(() => {});
const mockConsoleTable = vi.spyOn(console, "table").mockImplementation(() => {});

describe("CLI Plugin Commands", () => {
	let program: Command;
	let manager: PluginManager;
	let marketplace: PluginMarketplace;
	const mockPluginDir = "/tmp/test-plugins";

	const mockInstalledPlugin: InstalledPlugin = {
		id: "test-plugin",
		name: "Test Plugin",
		version: "1.0.0",
		description: "A test plugin",
		author: "Test Author",
		type: "standalone",
		main: "index.js",
		path: `${mockPluginDir}/test-plugin`,
		enabled: true,
		installedAt: "2024-01-01T00:00:00Z",
		updatedAt: "2024-01-01T00:00:00Z",
	};

	beforeEach(async () => {
		manager = new PluginManager(mockPluginDir);
		marketplace = new PluginMarketplace(manager);
		program = new Command();
		createPluginCommands(program, manager, marketplace);

		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("mroute plugin list", () => {
		it("should list installed plugins", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["test-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));

			await manager.discoverPlugins();

			await program.parseAsync(["node", "mroute", "plugin", "list"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Test Plugin"));
		});

		it("should show message when no plugins installed", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue([] as any);

			await program.parseAsync(["node", "mroute", "plugin", "list"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("No plugins"));
		});

		it("should show enabled status", async () => {
			const fsMock = await import("fs/promises");
			const disabledPlugin = { ...mockInstalledPlugin, enabled: false };

			vi.mocked(fsMock.readdir).mockResolvedValue(["disabled-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(disabledPlugin));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "list"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("disabled"));
		});

		it("should filter by type with --type flag", async () => {
			const fsMock = await import("fs/promises");
			const coworkerPlugin = { ...mockInstalledPlugin, id: "coworker", type: "coworker" };

			vi.mocked(fsMock.readdir).mockResolvedValue(["test-plugin", "coworker"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile)
				.mockResolvedValueOnce(JSON.stringify(mockInstalledPlugin))
				.mockResolvedValueOnce(JSON.stringify(coworkerPlugin));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "list", "--type", "coworker"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("coworker"));
		});

		it("should show skills for coworker plugins", async () => {
			const fsMock = await import("fs/promises");
			const coworkerPlugin = {
				...mockInstalledPlugin,
				type: "coworker",
				skills: ["skill1", "skill2"],
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["coworker"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(coworkerPlugin));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "list", "--skills"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("skill1"));
		});
	});

	describe("mroute plugin install", () => {
		const mockManifest: PluginManifest = {
			id: "install-test",
			name: "Install Test",
			version: "1.0.0",
			description: "Test plugin",
			author: "Test",
			type: "standalone",
			main: "index.js",
		};

		it("should install from GitHub shorthand", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync(["node", "mroute", "plugin", "install", "user/repo"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installed"));
		});

		it("should install from full GitHub URL", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"https://github.com/user/repo",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installed"));
		});

		it("should install from git URL", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"git@gitlab.com:user/repo.git",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installed"));
		});

		it("should install from local path with --local flag", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.cp).mockResolvedValue(undefined);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"/home/user/my-plugin",
				"--local",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installed"));
		});

		it("should support --branch option for git installs", async () => {
			const fsMock = await import("fs/promises");
			const execMock = (await import("child_process")).exec as any;
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"user/repo",
				"--branch",
				"develop",
			]);

			expect(execMock).toHaveBeenCalledWith(
				expect.stringContaining("-b develop"),
				expect.any(Object),
				expect.any(Function)
			);
		});

		it("should support --symlink for local development", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.symlink).mockResolvedValue(undefined);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"/home/user/my-plugin",
				"--local",
				"--symlink",
			]);

			expect(fsMock.symlink).toHaveBeenCalled();
		});

		it("should support --background flag", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"user/repo",
				"--background",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Background"));
		});

		it("should show progress with --progress flag", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"install",
				"user/repo",
				"--progress",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installing"));
		});

		it("should handle install failure", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.stat).mockRejectedValue(new Error("ENOENT"));

			await expect(
				program.parseAsync([
					"node",
					"mroute",
					"plugin",
					"install",
					"/nonexistent",
					"--local",
				])
			).rejects.toThrow();
		});
	});

	describe("mroute plugin uninstall", () => {
		it("should uninstall a plugin", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["uninstall-me"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "uninstall-me" })
			);
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "uninstall", "uninstall-me"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Uninstalled"));
		});

		it("should require plugin id", async () => {
			await expect(
				program.parseAsync(["node", "mroute", "plugin", "uninstall"])
			).rejects.toThrow("required");
		});

		it("should error for unknown plugin", async () => {
			await expect(
				program.parseAsync(["node", "mroute", "plugin", "uninstall", "unknown"])
			).rejects.toThrow();
		});

		it("should support --force flag", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["protected"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "protected" })
			);
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"uninstall",
				"protected",
				"--force",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Uninstalled"));
		});
	});

	describe("mroute plugin enable/disable", () => {
		it("should enable a disabled plugin", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["disabled"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "disabled", enabled: false })
			);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "enable", "disabled"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Enabled"));
		});

		it("should disable an enabled plugin", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["enabled"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "enabled", enabled: true })
			);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "disable", "enabled"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Disabled"));
		});

		it("should require plugin id for enable", async () => {
			await expect(program.parseAsync(["node", "mroute", "plugin", "enable"])).rejects.toThrow(
				"required"
			);
		});

		it("should require plugin id for disable", async () => {
			await expect(program.parseAsync(["node", "mroute", "plugin", "disable"])).rejects.toThrow(
				"required"
			);
		});
	});

	describe("mroute plugin info", () => {
		it("should show plugin details", async () => {
			const fsMock = await import("fs/promises");
			const detailedPlugin = {
				...mockInstalledPlugin,
				id: "detailed",
				homepage: "https://example.com",
				repository: "https://github.com/user/repo",
				license: "MIT",
				keywords: ["test", "plugin"],
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["detailed"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(detailedPlugin));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "info", "detailed"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Test Plugin"));
			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("1.0.0"));
		});

		it("should show README with --readme flag", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["readme-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile)
				.mockResolvedValueOnce(JSON.stringify(mockInstalledPlugin))
				.mockResolvedValueOnce("# README\n\nThis is the readme.");

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "info", "readme-plugin", "--readme"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("README"));
		});

		it("should show config with --config flag", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithConfig = {
				...mockInstalledPlugin,
				id: "config-plugin",
				config: {
					type: "object",
					properties: {
						apiKey: { type: "string" },
					},
				},
				configValues: { apiKey: "secret" },
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["config-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithConfig));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "info", "config-plugin", "--config"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("apiKey"));
		});
	});

	describe("mroute plugin update", () => {
		it("should check for updates", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithSource = {
				...mockInstalledPlugin,
				id: "updatable",
				source: "https://github.com/user/repo",
				sourceType: "github",
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["updatable"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithSource));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "update", "--check"]);

			expect(mockConsoleLog).toHaveBeenCalled();
		});

		it("should update a specific plugin", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithSource = {
				...mockInstalledPlugin,
				id: "update-me",
				source: "https://github.com/user/repo",
				sourceType: "github",
			};
			const updatedManifest: PluginManifest = {
				id: "update-me",
				name: "Update Me",
				version: "1.1.0",
				description: "Updated",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["update-me"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile)
				.mockResolvedValueOnce(JSON.stringify(pluginWithSource))
				.mockResolvedValueOnce(JSON.stringify(updatedManifest));
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);
			vi.mocked(fsMock.cp).mockResolvedValue(undefined);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "update", "update-me"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Updated"));
		});

		it("should update all plugins with --all flag", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue([] as any);

			await program.parseAsync(["node", "mroute", "plugin", "update", "--all"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("No plugins"));
		});
	});

	describe("mroute marketplace list", () => {
		const mockMarketplacePlugins = [
			{
				id: "marketplace-1",
				name: "Marketplace Plugin 1",
				version: "1.0.0",
				description: "First plugin",
				author: "Dev 1",
				type: "standalone",
				downloads: 1000,
				rating: 4.5,
			},
			{
				id: "marketplace-2",
				name: "Marketplace Plugin 2",
				version: "2.0.0",
				description: "Second plugin",
				author: "Dev 2",
				type: "coworker",
				skills: ["skill1"],
				downloads: 500,
				rating: 4.0,
			},
		];

		it("should list marketplace plugins", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "list"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Marketplace"));
		});

		it("should search marketplace", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: [mockMarketplacePlugins[0]] }),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "list", "--search", "first"]);

			expect(mockConsoleLog).toHaveBeenCalled();
		});

		it("should filter by type", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: [mockMarketplacePlugins[1]] }),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "list", "--type", "coworker"]);

			expect(mockConsoleLog).toHaveBeenCalled();
		});

		it("should show featured plugins", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ featured: [mockMarketplacePlugins[0]] }),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "featured"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Featured"));
		});

		it("should show trending plugins", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ trending: mockMarketplacePlugins }),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "trending"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Trending"));
		});
	});

	describe("mroute marketplace install", () => {
		const mockManifest: PluginManifest = {
			id: "marketplace-install",
			name: "Marketplace Install",
			version: "1.0.0",
			description: "From marketplace",
			author: "Marketplace",
			type: "standalone",
			main: "index.js",
		};

		it("should install from marketplace by ID", async () => {
			const mockFetch = vi.fn();
			mockFetch
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({
						plugin: {
							id: "marketplace-install",
							repository: "https://github.com/user/repo",
						},
					}),
				})
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ success: true }),
				});
			global.fetch = mockFetch;

			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync(["node", "mroute", "marketplace", "install", "marketplace-install"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installed"));
		});

		it("should find and install by search term", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					plugins: [
						{
							id: "found-plugin",
							name: "Found Plugin",
							repository: "https://github.com/user/repo",
						},
					],
				}),
			});
			global.fetch = mockFetch;

			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await program.parseAsync(["node", "mroute", "marketplace", "install", "--search", "found"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Installed"));
		});
	});

	describe("mroute marketplace info", () => {
		it("should show marketplace plugin details", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					plugin: {
						id: "info-plugin",
						name: "Info Plugin",
						version: "1.0.0",
						description: "Detailed info",
						author: "Dev",
						downloads: 5000,
						rating: 4.8,
						readme: "# Info Plugin",
					},
				}),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "info", "info-plugin"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Info Plugin"));
		});

		it("should show versions", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					versions: [
						{ version: "1.0.0", date: "2024-01-01" },
						{ version: "1.1.0", date: "2024-01-15" },
						{ version: "2.0.0", date: "2024-02-01" },
					],
				}),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "info", "versioned", "--versions"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("1.0.0"));
		});
	});

	describe("mroute marketplace reviews", () => {
		it("should show plugin reviews", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					reviews: [
						{ user: "user1", rating: 5, comment: "Great!", date: "2024-01-10" },
						{ user: "user2", rating: 4, comment: "Good", date: "2024-01-05" },
					],
				}),
			});
			global.fetch = mockFetch;

			await program.parseAsync(["node", "mroute", "marketplace", "reviews", "reviewed-plugin"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Reviews"));
		});

		it("should submit a review", async () => {
			const mockFetch = vi.fn();
			mockFetch
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ success: true }),
				})
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ plugin: { id: "reviewed", name: "Reviewed" } }),
				});
			global.fetch = mockFetch;

			await program.parseAsync([
				"node",
				"mroute",
				"marketplace",
				"review",
				"reviewed",
				"--rating",
				"5",
				"--comment",
				"Excellent plugin!",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Review"));
		});
	});

	describe("mroute plugin config", () => {
		it("should show plugin config", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithConfig = {
				...mockInstalledPlugin,
				id: "config-show",
				config: {
					type: "object",
					properties: {
						apiKey: { type: "string", description: "API Key" },
						timeout: { type: "number", default: 30 },
					},
				},
				configValues: { apiKey: "secret123" },
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["config-show"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithConfig));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "config", "config-show"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("apiKey"));
		});

		it("should set config value", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithConfig = {
				...mockInstalledPlugin,
				id: "config-set",
				config: {
					type: "object",
					properties: {
						apiKey: { type: "string" },
					},
				},
				configValues: {},
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["config-set"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithConfig));
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"config",
				"config-set",
				"--set",
				"apiKey=newkey123",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Updated"));
		});
	});

	describe("mroute plugin exec", () => {
		it("should execute plugin command", async () => {
			const fsMock = await import("fs/promises");
			const execMock = (await import("child_process")).exec as any;

			const pluginWithCommands = {
				...mockInstalledPlugin,
				id: "exec-cmd",
				commands: [
					{
						name: "run",
						description: "Run the plugin",
						args: [{ name: "input", description: "Input file", required: true }],
					},
				],
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["exec-cmd"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithCommands));

			execMock.mockImplementation((cmd: string, opts: any, callback: any) => {
				if (callback) callback(null, { stdout: "Success output", stderr: "" });
			});

			await manager.discoverPlugins();
			await program.parseAsync([
				"node",
				"mroute",
				"plugin",
				"exec",
				"exec-cmd",
				"run",
				"--args",
				"input.txt",
			]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("Success"));
		});

		it("should list commands when no command specified", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithCommands = {
				...mockInstalledPlugin,
				id: "list-cmds",
				commands: [
					{ name: "cmd1", description: "First command", args: [] },
					{ name: "cmd2", description: "Second command", args: [] },
				],
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["list-cmds"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithCommands));

			await manager.discoverPlugins();
			await program.parseAsync(["node", "mroute", "plugin", "exec", "list-cmds"]);

			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("cmd1"));
			expect(mockConsoleLog).toHaveBeenCalledWith(expect.stringContaining("cmd2"));
		});
	});
});
