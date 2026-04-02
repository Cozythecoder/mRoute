import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import express from "express";
import { createPluginRouter } from "../../src/web/routes/plugins";
import { PluginManager } from "../../src/plugin-system/plugin-manager";
import type { PluginManifest, InstalledPlugin } from "../../src/plugin-system/types";

// Mock fs/promises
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

describe("Web Plugins API", () => {
	let app: express.Application;
	let manager: PluginManager;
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
		const router = createPluginRouter(manager);

		app = express();
		app.use(express.json());
		app.use("/api/plugins", router);
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("GET /api/plugins", () => {
		it("should list all installed plugins", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["test-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));

			await manager.discoverPlugins();

			const response = await request(app).get("/api/plugins");

			expect(response.status).toBe(200);
			expect(response.body).toHaveProperty("plugins");
			expect(response.body.plugins).toHaveLength(1);
			expect(response.body.plugins[0].id).toBe("test-plugin");
		});

		it("should return empty array when no plugins", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue([] as any);

			const response = await request(app).get("/api/plugins");

			expect(response.status).toBe(200);
			expect(response.body.plugins).toHaveLength(0);
		});

		it("should filter by type when query param provided", async () => {
			const fsMock = await import("fs/promises");
			const coworkerPlugin = { ...mockInstalledPlugin, id: "coworker", type: "coworker" };
			const standalonePlugin = { ...mockInstalledPlugin, id: "standalone" };

			vi.mocked(fsMock.readdir).mockResolvedValue(["coworker", "standalone"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile)
				.mockResolvedValueOnce(JSON.stringify(coworkerPlugin))
				.mockResolvedValueOnce(JSON.stringify(standalonePlugin));

			await manager.discoverPlugins();

			const response = await request(app).get("/api/plugins?type=coworker");

			expect(response.status).toBe(200);
			expect(response.body.plugins).toHaveLength(1);
			expect(response.body.plugins[0].type).toBe("coworker");
		});

		it("should include skills for coworker plugins", async () => {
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

			const response = await request(app).get("/api/plugins");

			expect(response.status).toBe(200);
			expect(response.body.plugins[0].skills).toEqual(["skill1", "skill2"]);
		});
	});

	describe("GET /api/plugins/:id", () => {
		it("should get single plugin details", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["test-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockInstalledPlugin));

			await manager.discoverPlugins();

			const response = await request(app).get("/api/plugins/test-plugin");

			expect(response.status).toBe(200);
			expect(response.body.id).toBe("test-plugin");
		});

		it("should return 404 for unknown plugin", async () => {
			const response = await request(app).get("/api/plugins/unknown");

			expect(response.status).toBe(404);
			expect(response.body.error).toBe("Plugin not found");
		});
	});

	describe("POST /api/plugins/install", () => {
		const mockManifest: PluginManifest = {
			id: "install-test",
			name: "Install Test",
			version: "1.0.0",
			description: "Test plugin",
			author: "Test",
			type: "standalone",
			main: "index.js",
		};

		it("should install from GitHub URL", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "https://github.com/user/repo" });

			expect(response.status).toBe(201);
			expect(response.body.id).toBe("install-test");
		});

		it("should install from GitHub shorthand", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "user/repo" });

			expect(response.status).toBe(201);
		});

		it("should install from git URL", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "git@github.com:user/repo.git" });

			expect(response.status).toBe(201);
		});

		it("should install from local path", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.cp).mockResolvedValue(undefined);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "/home/user/my-plugin", type: "local" });

			expect(response.status).toBe(201);
		});

		it("should return 400 for missing source", async () => {
			const response = await request(app).post("/api/plugins/install").send({});

			expect(response.status).toBe(400);
			expect(response.body.error).toBe("Source is required");
		});

		it("should return 400 for invalid source type", async () => {
			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "user/repo", type: "invalid" });

			expect(response.status).toBe(400);
		});

		it("should handle install failure", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.stat).mockRejectedValue(new Error("ENOENT"));

			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "/nonexistent", type: "local" });

			expect(response.status).toBe(400);
		});

		it("should support background installation", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const response = await request(app)
				.post("/api/plugins/install")
				.send({ source: "user/repo", background: true });

			expect(response.status).toBe(202);
			expect(response.body.status).toBe("pending");
			expect(response.body.jobId).toBeDefined();
		});
	});

	describe("POST /api/plugins/uninstall", () => {
		it("should uninstall a plugin", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["uninstall-me"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "uninstall-me" })
			);
			vi.mocked(fsMock.rm).mockResolvedValue(undefined);

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/uninstall")
				.send({ id: "uninstall-me" });

			expect(response.status).toBe(200);
			expect(response.body.success).toBe(true);
		});

		it("should return 404 for unknown plugin", async () => {
			const response = await request(app)
				.post("/api/plugins/uninstall")
				.send({ id: "unknown" });

			expect(response.status).toBe(404);
		});

		it("should return 400 for missing id", async () => {
			const response = await request(app).post("/api/plugins/uninstall").send({});

			expect(response.status).toBe(400);
		});
	});

	describe("POST /api/plugins/enable", () => {
		it("should enable a disabled plugin", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["disabled-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "disabled-plugin", enabled: false })
			);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/enable")
				.send({ id: "disabled-plugin" });

			expect(response.status).toBe(200);
			expect(response.body.enabled).toBe(true);
		});

		it("should disable an enabled plugin", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["enabled-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(
				JSON.stringify({ ...mockInstalledPlugin, id: "enabled-plugin", enabled: true })
			);
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/disable")
				.send({ id: "enabled-plugin" });

			expect(response.status).toBe(200);
			expect(response.body.enabled).toBe(false);
		});

		it("should return 404 for unknown plugin", async () => {
			const response = await request(app)
				.post("/api/plugins/enable")
				.send({ id: "unknown" });

			expect(response.status).toBe(404);
		});
	});

	describe("GET /api/plugins/marketplace", () => {
		const mockMarketplacePlugins = [
			{
				id: "marketplace-1",
				name: "Marketplace Plugin 1",
				version: "1.0.0",
				description: "First marketplace plugin",
				author: "Dev 1",
				type: "standalone",
				downloads: 1000,
				rating: 4.5,
			},
			{
				id: "marketplace-2",
				name: "Marketplace Plugin 2",
				version: "2.0.0",
				description: "Second marketplace plugin",
				author: "Dev 2",
				type: "coworker",
				skills: ["skill1"],
				downloads: 500,
				rating: 4.0,
			},
		];

		it("should list marketplace plugins", async () => {
			// Mock fetch for marketplace
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});
			global.fetch = mockFetch;

			const response = await request(app).get("/api/plugins/marketplace");

			expect(response.status).toBe(200);
			expect(response.body.plugins).toHaveLength(2);
		});

		it("should search marketplace plugins", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: [mockMarketplacePlugins[0]] }),
			});
			global.fetch = mockFetch;

			const response = await request(app).get("/api/plugins/marketplace?q=test");

			expect(response.status).toBe(200);
			expect(response.body.plugins).toHaveLength(1);
		});

		it("should filter by type", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});
			global.fetch = mockFetch;

			const response = await request(app).get("/api/plugins/marketplace?type=coworker");

			expect(response.status).toBe(200);
			expect(response.body.plugins).toHaveLength(1);
			expect(response.body.plugins[0].type).toBe("coworker");
		});

		it("should handle marketplace error", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: false,
				status: 500,
			});
			global.fetch = mockFetch;

			const response = await request(app).get("/api/plugins/marketplace");

			expect(response.status).toBe(503);
			expect(response.body.error).toContain("marketplace");
		});
	});

	describe("POST /api/plugins/marketplace/install", () => {
		const mockManifest: PluginManifest = {
			id: "marketplace-install",
			name: "Marketplace Install",
			version: "1.0.0",
			description: "From marketplace",
			author: "Marketplace",
			type: "standalone",
			main: "index.js",
		};

		it("should install from marketplace", async () => {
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

			const response = await request(app)
				.post("/api/plugins/marketplace/install")
				.send({ id: "marketplace-install" });

			expect(response.status).toBe(201);
			expect(response.body.id).toBe("marketplace-install");
		});

		it("should return 404 if plugin not in marketplace", async () => {
			const mockFetch = vi.fn();
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugin: null }),
			});
			global.fetch = mockFetch;

			const response = await request(app)
				.post("/api/plugins/marketplace/install")
				.send({ id: "unknown" });

			expect(response.status).toBe(404);
		});
	});

	describe("GET /api/plugins/:id/config", () => {
		it("should get plugin config schema", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithConfig = {
				...mockInstalledPlugin,
				config: {
					type: "object",
					properties: {
						apiKey: { type: "string" },
					},
				},
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["config-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithConfig));

			await manager.discoverPlugins();

			const response = await request(app).get("/api/plugins/config-plugin/config");

			expect(response.status).toBe(200);
			expect(response.body.schema).toBeDefined();
			expect(response.body.schema.properties.apiKey).toBeDefined();
		});
	});

	describe("POST /api/plugins/:id/config", () => {
		it("should update plugin config", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithConfig = {
				...mockInstalledPlugin,
				id: "config-update",
				config: {
					type: "object",
					properties: {
						apiKey: { type: "string" },
					},
				},
				configValues: {},
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["config-update"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithConfig));
			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/config-update/config")
				.send({ apiKey: "secret123" });

			expect(response.status).toBe(200);
			expect(response.body.config.apiKey).toBe("secret123");
		});

		it("should validate config against schema", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithConfig = {
				...mockInstalledPlugin,
				id: "config-validate",
				config: {
					type: "object",
					properties: {
						port: { type: "number" },
					},
					required: ["port"],
				},
				configValues: {},
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["config-validate"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithConfig));

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/config-validate/config")
				.send({ port: "not-a-number" });

			expect(response.status).toBe(400);
			expect(response.body.error).toContain("validation");
		});
	});

	describe("GET /api/plugins/:id/readme", () => {
		it("should return plugin README", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["readme-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile)
				.mockResolvedValueOnce(JSON.stringify(mockInstalledPlugin))
				.mockResolvedValueOnce("# Test Plugin\n\nThis is a test plugin.");

			await manager.discoverPlugins();

			const response = await request(app).get("/api/plugins/test-plugin/readme");

			expect(response.status).toBe(200);
			expect(response.body.readme).toContain("Test Plugin");
		});

		it("should return 404 if no README", async () => {
			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readdir).mockResolvedValue(["no-readme"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile)
				.mockResolvedValueOnce(JSON.stringify({ ...mockInstalledPlugin, id: "no-readme" }))
				.mockRejectedValueOnce(new Error("ENOENT"));

			await manager.discoverPlugins();

			const response = await request(app).get("/api/plugins/no-readme/readme");

			expect(response.status).toBe(404);
		});
	});

	describe("POST /api/plugins/:id/execute", () => {
		it("should execute plugin command", async () => {
			const fsMock = await import("fs/promises");
			const execMock = (await import("child_process")).exec as any;

			const pluginWithCommands = {
				...mockInstalledPlugin,
				id: "exec-plugin",
				commands: [
					{
						name: "run",
						description: "Run command",
						args: [],
					},
				],
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["exec-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithCommands));

			execMock.mockImplementation((cmd: string, opts: any, callback: any) => {
				if (callback) callback(null, { stdout: "Command output", stderr: "" });
			});

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/exec-plugin/execute")
				.send({ command: "run", args: [] });

			expect(response.status).toBe(200);
			expect(response.body.output).toBe("Command output");
		});

		it("should return 400 for unknown command", async () => {
			const fsMock = await import("fs/promises");
			const pluginWithCommands = {
				...mockInstalledPlugin,
				id: "cmd-plugin",
				commands: [{ name: "valid", description: "Valid command", args: [] }],
			};

			vi.mocked(fsMock.readdir).mockResolvedValue(["cmd-plugin"] as any);
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(pluginWithCommands));

			await manager.discoverPlugins();

			const response = await request(app)
				.post("/api/plugins/cmd-plugin/execute")
				.send({ command: "invalid", args: [] });

			expect(response.status).toBe(400);
			expect(response.body.error).toContain("Unknown command");
		});
	});
});
