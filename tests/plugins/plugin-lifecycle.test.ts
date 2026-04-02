import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PluginManager } from "../../src/plugin-system/plugin-manager";
import type { PluginManifest, InstallOptions } from "../../src/plugin-system/types";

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
		rename: vi.fn(),
		symlink: vi.fn(),
		cp: vi.fn(),
	};
});

vi.mock("child_process", () => ({
	exec: vi.fn(),
}));

vi.mock("util", () => ({
	promisify: vi.fn((fn) => fn),
}));

vi.mock("node:stream/web", () => ({
	ReadableStream: class MockReadableStream {
		constructor(private source: any) {}
		getReader() {
			return {
				read: vi.fn(),
				releaseLock: vi.fn(),
			};
		}
	},
}));

describe("Plugin Lifecycle", () => {
	let manager: PluginManager;
	const mockPluginDir = "/tmp/test-plugins";
	let fsMock: typeof import("fs/promises");
	let execMock: any;

	beforeEach(async () => {
		manager = new PluginManager(mockPluginDir);
		fsMock = await import("fs/promises");
		execMock = (await import("child_process")).exec;
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("install from GitHub", () => {
		const githubUrl = "https://github.com/user/repo";
		const mockManifest: PluginManifest = {
			id: "github-plugin",
			name: "GitHub Plugin",
			version: "1.0.0",
			description: "A plugin from GitHub",
			author: "GitHub User",
			type: "standalone",
			main: "index.js",
		};

		it("should install plugin from GitHub URL", async () => {
			// Mock successful clone
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			// Mock manifest read
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));

			// Mock stat for directory check
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await manager.installFromGitHub(githubUrl, { branch: "main" });

			expect(execMock).toHaveBeenCalledWith(
				expect.stringContaining("git clone"),
				expect.any(Object),
				expect.any(Function)
			);
			expect(result).toBeDefined();
			expect(result.id).toBe("github-plugin");
		});

		it("should install from GitHub shorthand (user/repo)", async () => {
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await manager.installFromGitHub("user/repo", { branch: "main" });

			expect(execMock).toHaveBeenCalledWith(
				expect.stringContaining("https://github.com/user/repo"),
				expect.any(Object),
				expect.any(Function)
			);
		});

		it("should handle clone failure", async () => {
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(new Error("Clone failed"), { stdout: "", stderr: "" });
			});

			await expect(
				manager.installFromGitHub(githubUrl, { branch: "main" })
			).rejects.toThrow("Clone failed");
		});

		it("should handle missing plugin.json", async () => {
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockRejectedValue(new Error("File not found"));

			await expect(
				manager.installFromGitHub(githubUrl, { branch: "main" })
			).rejects.toThrow("Invalid plugin");
		});

		it("should support background installation", async () => {
			const options: InstallOptions = {
				background: true,
				onProgress: vi.fn(),
			};

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await manager.installFromGitHub(githubUrl, options);

			expect(result).toBeDefined();
		});

		it("should run npm install after clone", async () => {
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.access).mockResolvedValue(undefined);

			await manager.installFromGitHub(githubUrl, { branch: "main" });

			// Should call npm install
			expect(execMock).toHaveBeenCalledWith(
				expect.stringContaining("npm install"),
				expect.any(Object),
				expect.any(Function)
			);
		});
	});

	describe("install from git URL", () => {
		const gitUrl = "git@gitlab.com:user/repo.git";
		const mockManifest: PluginManifest = {
			id: "gitlab-plugin",
			name: "GitLab Plugin",
			version: "1.0.0",
			description: "A plugin from GitLab",
			author: "GitLab User",
			type: "standalone",
			main: "index.js",
		};

		it("should install from SSH git URL", async () => {
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await manager.installFromGit(gitUrl);

			expect(execMock).toHaveBeenCalledWith(
				expect.stringContaining("git clone"),
				expect.any(Object),
				expect.any(Function)
			);
			expect(result.id).toBe("gitlab-plugin");
		});

		it("should install from HTTPS git URL", async () => {
			const httpsGitUrl = "https://gitlab.com/user/repo.git";

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await manager.installFromGit(httpsGitUrl);

			expect(result.id).toBe("gitlab-plugin");
		});

		it("should handle invalid git URL", async () => {
			await expect(manager.installFromGit("not-a-git-url")).rejects.toThrow();
		});
	});

	describe("install from local directory", () => {
		const localPath = "/home/user/my-plugin";
		const mockManifest: PluginManifest = {
			id: "local-plugin",
			name: "Local Plugin",
			version: "1.0.0",
			description: "A local plugin",
			author: "Local User",
			type: "standalone",
			main: "index.js",
		};

		it("should install from local directory", async () => {
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.cp).mockResolvedValue(undefined);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			const result = await manager.installFromLocal(localPath);

			expect(fsMock.cp).toHaveBeenCalledWith(
				localPath,
				expect.stringContaining("local-plugin"),
				{ recursive: true }
			);
			expect(result.id).toBe("local-plugin");
		});

		it("should handle non-existent local path", async () => {
			vi.mocked(fsMock.stat).mockRejectedValue(new Error("ENOENT"));

			await expect(manager.installFromLocal("/nonexistent")).rejects.toThrow();
		});

		it("should handle missing plugin.json in local directory", async () => {
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockRejectedValue(new Error("ENOENT"));

			await expect(manager.installFromLocal(localPath)).rejects.toThrow("Invalid plugin");
		});

		it("should use symlink for local development", async () => {
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.symlink).mockResolvedValue(undefined);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.installFromLocal(localPath, { symlink: true });

			expect(fsMock.symlink).toHaveBeenCalledWith(
				localPath,
				expect.stringContaining("local-plugin"),
				"dir"
			);
		});
	});

	describe("uninstall plugin", () => {
		const mockInstalledPlugin = {
			id: "uninstall-test",
			name: "Uninstall Test",
			version: "1.0.0",
			description: "Test",
			author: "Test",
			type: "standalone",
			main: "index.js",
			path: `${mockPluginDir}/uninstall-test`,
			enabled: true,
			installedAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
		};

		it("should uninstall a plugin", async () => {
			// Setup: Add plugin to registry
			vi.mocked(fsMock.readdir).mockResolvedValue(["uninstall-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);

			await manager.discoverPlugins();

			await manager.uninstall("uninstall-test");

			expect(fsMock.rm).toHaveBeenCalledWith(
				expect.stringContaining("uninstall-test"),
				{ recursive: true, force: true }
			);
		});

		it("should throw error for unknown plugin", async () => {
			await expect(manager.uninstall("unknown-plugin")).rejects.toThrow("Plugin not found");
		});

		it("should emit plugin:uninstalled event", async () => {
			const listener = vi.fn();
			manager.on("plugin:uninstalled", listener);

			vi.mocked(fsMock.readdir).mockResolvedValue(["uninstall-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await manager.uninstall("uninstall-test");

			expect(listener).toHaveBeenCalledWith(expect.objectContaining({ id: "uninstall-test" }));
		});
	});

	describe("enable/disable plugin", () => {
		const mockInstalledPlugin = {
			id: "toggle-test",
			name: "Toggle Test",
			version: "1.0.0",
			description: "Test",
			author: "Test",
			type: "standalone",
			main: "index.js",
			path: `${mockPluginDir}/toggle-test`,
			enabled: true,
			installedAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
		};

		it("should disable and re-enable plugin", async () => {
			vi.mocked(fsMock.readdir).mockResolvedValue(["toggle-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();

			// Disable
			await manager.disable("toggle-test");
			let plugin = manager.getPlugin("toggle-test");
			expect(plugin?.enabled).toBe(false);

			// Enable
			await manager.enable("toggle-test");
			plugin = manager.getPlugin("toggle-test");
			expect(plugin?.enabled).toBe(true);
		});

		it("should persist disabled state to disk", async () => {
			vi.mocked(fsMock.readdir).mockResolvedValue(["toggle-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			await manager.disable("toggle-test");

			expect(fsMock.writeFile).toHaveBeenCalledWith(
				expect.stringContaining("plugin.json"),
				expect.stringContaining('"enabled":false'),
				"utf-8"
			);
		});
	});

	describe("plugin update", () => {
		const mockInstalledPlugin = {
			id: "update-test",
			name: "Update Test",
			version: "1.0.0",
			description: "Test",
			author: "Test",
			type: "standalone",
			main: "index.js",
			path: `${mockPluginDir}/update-test`,
			enabled: true,
			installedAt: new Date().toISOString(),
			updatedAt: new Date().toISOString(),
			source: "https://github.com/user/repo",
			sourceType: "github",
		};

		const updatedManifest: PluginManifest = {
			id: "update-test",
			name: "Update Test",
			version: "1.1.0",
			description: "Updated plugin",
			author: "Test",
			type: "standalone",
			main: "index.js",
		};

		it("should update plugin from source", async () => {
			vi.mocked(fsMock.readdir).mockResolvedValue(["update-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);
			vi.mocked(fsMock.cp).mockResolvedValue(undefined);

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			await manager.discoverPlugins();

			// Mock reading updated manifest
			vi.mocked(fsMock.readFile).mockResolvedValueOnce(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.readFile).mockResolvedValueOnce(JSON.stringify(updatedManifest));

			const result = await manager.update("update-test");

			expect(result.version).toBe("1.1.0");
			expect(result.updatedAt).not.toBe(mockInstalledPlugin.updatedAt);
		});

		it("should check for updates without applying", async () => {
			vi.mocked(fsMock.readdir).mockResolvedValue(["update-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));
			vi.mocked(fsMock.access).mockResolvedValue(undefined);

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "1.1.0", stderr: "" });
			});

			await manager.discoverPlugins();
			const updateInfo = await manager.checkUpdate("update-test");

			expect(updateInfo).toBeDefined();
			expect(updateInfo?.currentVersion).toBe("1.0.0");
			expect(updateInfo?.latestVersion).toBe("1.1.0");
			expect(updateInfo?.hasUpdate).toBe(true);
		});

		it("should throw error if no update source", async () => {
			const noSourcePlugin = { ...mockInstalledPlugin, source: undefined };

			vi.mocked(fsMock.readdir).mockResolvedValue(["update-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(noSourcePlugin));

			await manager.discoverPlugins();

			await expect(manager.checkUpdate("update-test")).rejects.toThrow("No update source");
		});
	});

	describe("coworking plugin support", () => {
		const mockCoworkerManifest: PluginManifest = {
			id: "coworker-test",
			name: "Coworker Test",
			version: "1.0.0",
			description: "A coworker plugin",
			author: "Test",
			type: "coworker",
			main: "index.js",
			skills: ["custom-skill-1", "custom-skill-2"],
			permissions: ["read:files", "write:files"],
		};

		it("should install coworker plugin with skills", async () => {
			const githubUrl = "https://github.com/user/coworker-plugin";

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockCoworkerManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await manager.installFromGitHub(githubUrl);

			expect(result.type).toBe("coworker");
			expect(result.skills).toEqual(["custom-skill-1", "custom-skill-2"]);
		});

		it("should load coworker skills on install", async () => {
			const githubUrl = "https://github.com/user/coworker-plugin";

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockCoworkerManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await manager.installFromGitHub(githubUrl);

			const skills = manager.getLoadedSkills();
			expect(skills).toContain("custom-skill-1");
			expect(skills).toContain("custom-skill-2");
		});

		it("should track coworker plugin permissions", async () => {
			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockCoworkerManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await manager.installFromGitHub("https://github.com/user/coworker-plugin");

			expect(result.permissions).toEqual(["read:files", "write:files"]);
		});

		it("should unload coworker skills on uninstall", async () => {
			const installedCoworker = {
				...mockCoworkerManifest,
				path: `${mockPluginDir}/coworker-test`,
				enabled: true,
				installedAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["coworker-test"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(installedCoworker));
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);

			await manager.discoverPlugins();
			expect(manager.getLoadedSkills()).toContain("custom-skill-1");

			await manager.uninstall("coworker-test");
			expect(manager.getLoadedSkills()).not.toContain("custom-skill-1");
		});
	});

	describe("installation progress tracking", () => {
		it("should report progress during background install", async () => {
			const onProgress = vi.fn();
			const mockManifest: PluginManifest = {
				id: "progress-test",
				name: "Progress Test",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			};

			execMock.mockImplementation((cmd, opts, callback) => {
				if (callback) callback(null, { stdout: "", stderr: "" });
			});

			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			await manager.installFromGitHub("user/repo", {
				background: true,
				onProgress,
			});

			expect(onProgress).toHaveBeenCalled();
		});
	});
});
