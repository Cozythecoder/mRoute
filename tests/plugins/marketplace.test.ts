import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PluginManager } from "../../src/plugin-system/plugin-manager";
import { PluginMarketplace } from "../../src/plugin-system/marketplace";
import type { PluginManifest, MarketplacePlugin, MarketplaceSource } from "../../src/plugin-system/types";

// Mock fetch for HTTP requests
const mockFetch = vi.fn();
global.fetch = mockFetch;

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

describe("Plugin Marketplace", () => {
	let manager: PluginManager;
	let marketplace: PluginMarketplace;
	const mockPluginDir = "/tmp/test-plugins";

	// Mock marketplace data
	const mockMarketplacePlugins: MarketplacePlugin[] = [
		{
			id: "awesome-plugin",
			name: "Awesome Plugin",
			version: "2.0.0",
			description: "An awesome plugin for mRoute",
			author: "Awesome Dev",
			type: "standalone",
			repository: "https://github.com/awesomedev/awesome-plugin",
			downloads: 5000,
			rating: 4.8,
			tags: ["utility", "productivity"],
			lastUpdated: "2024-01-15T00:00:00Z",
		},
		{
			id: "coworker-helper",
			name: "Coworker Helper",
			version: "1.5.0",
			description: "Helper plugin for coworking with Claude",
			author: "Helper Dev",
			type: "coworker",
			repository: "https://github.com/helperdev/coworker-helper",
			downloads: 1200,
			rating: 4.5,
			tags: ["coworker", "claude"],
			skills: ["helper-skill"],
			lastUpdated: "2024-01-10T00:00:00Z",
		},
		{
			id: "anthropic-toolkit",
			name: "Anthropic Toolkit",
			version: "3.0.1",
			description: "Official Anthropic toolkit",
			author: "Anthropic",
			type: "standalone",
			repository: "https://github.com/anthropics/anthropic-toolkit",
			downloads: 10000,
			rating: 4.9,
			tags: ["official", "anthropic"],
			lastUpdated: "2024-01-20T00:00:00Z",
		},
	];

	beforeEach(async () => {
		manager = new PluginManager(mockPluginDir);
		marketplace = new PluginMarketplace(manager);
		mockFetch.mockReset();
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("marketplace listing", () => {
		it("should list plugins from marketplace", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const plugins = await marketplace.listPlugins();

			expect(plugins).toHaveLength(3);
			expect(plugins[0].id).toBe("awesome-plugin");
		});

		it("should search plugins by keyword", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const plugins = await marketplace.searchPlugins("coworker");

			expect(plugins).toHaveLength(1);
			expect(plugins[0].id).toBe("coworker-helper");
		});

		it("should filter plugins by type", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const plugins = await marketplace.listPlugins({ type: "coworker" });

			expect(plugins).toHaveLength(1);
			expect(plugins[0].type).toBe("coworker");
		});

		it("should filter plugins by tags", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const plugins = await marketplace.listPlugins({ tags: ["official"] });

			expect(plugins).toHaveLength(1);
			expect(plugins[0].id).toBe("anthropic-toolkit");
		});

		it("should sort plugins by downloads", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const plugins = await marketplace.listPlugins({ sortBy: "downloads" });

			expect(plugins[0].id).toBe("anthropic-toolkit"); // Most downloads
			expect(plugins[2].id).toBe("coworker-helper"); // Least downloads
		});

		it("should sort plugins by rating", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const plugins = await marketplace.listPlugins({ sortBy: "rating" });

			expect(plugins[0].id).toBe("anthropic-toolkit"); // Highest rating
		});

		it("should handle marketplace fetch failure", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: false,
				status: 500,
				statusText: "Internal Server Error",
			});

			await expect(marketplace.listPlugins()).rejects.toThrow("Failed to fetch marketplace");
		});

		it("should handle network errors", async () => {
			mockFetch.mockRejectedValueOnce(new Error("Network error"));

			await expect(marketplace.listPlugins()).rejects.toThrow("Network error");
		});
	});

	describe("marketplace sources", () => {
		const defaultSource: MarketplaceSource = {
			id: "default",
			name: "Official mRoute Marketplace",
			url: "https://marketplace.mroute.dev/api/plugins",
			enabled: true,
			priority: 0,
		};

		const customSource: MarketplaceSource = {
			id: "custom",
			name: "Custom Registry",
			url: "https://custom.registry.dev/api/plugins",
			enabled: true,
			priority: 1,
		};

		it("should have default marketplace source", () => {
			const sources = marketplace.getSources();
			expect(sources).toHaveLength(1);
			expect(sources[0].id).toBe("default");
		});

		it("should add custom marketplace source", () => {
			marketplace.addSource(customSource);

			const sources = marketplace.getSources();
			expect(sources).toHaveLength(2);
			expect(sources[1].id).toBe("custom");
		});

		it("should remove marketplace source", () => {
			marketplace.addSource(customSource);
			marketplace.removeSource("custom");

			const sources = marketplace.getSources();
			expect(sources).toHaveLength(1);
			expect(sources[0].id).toBe("default");
		});

		it("should not remove default source", () => {
			expect(() => marketplace.removeSource("default")).toThrow("Cannot remove default source");
		});

		it("should enable/disable source", () => {
			marketplace.addSource(customSource);
			marketplace.disableSource("custom");

			const source = marketplace.getSource("custom");
			expect(source?.enabled).toBe(false);
		});

		it("should fetch from multiple enabled sources", async () => {
			marketplace.addSource({
				...customSource,
				url: "https://custom.registry.dev/api/plugins",
			});

			mockFetch
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ plugins: [mockMarketplacePlugins[0]] }),
				})
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ plugins: [mockMarketplacePlugins[1]] }),
				});

			const plugins = await marketplace.listPluginsFromAllSources();

			expect(mockFetch).toHaveBeenCalledTimes(2);
			expect(plugins).toHaveLength(2);
		});

		it("should merge plugins from multiple sources", async () => {
			marketplace.addSource(customSource);

			mockFetch
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ plugins: [mockMarketplacePlugins[0]] }),
				})
				.mockResolvedValueOnce({
					ok: true,
					json: async () => ({ plugins: [{ ...mockMarketplacePlugins[0], version: "2.1.0" }] }),
				});

			const plugins = await marketplace.listPluginsFromAllSources();

			// Should prefer higher version
			expect(plugins).toHaveLength(1);
			expect(plugins[0].version).toBe("2.1.0");
		});
	});

	describe("plugin details", () => {
		it("should get plugin details from marketplace", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugin: mockMarketplacePlugins[0] }),
			});

			const details = await marketplace.getPluginDetails("awesome-plugin");

			expect(details).toBeDefined();
			expect(details.id).toBe("awesome-plugin");
			expect(details.downloads).toBe(5000);
		});

		it("should get README for plugin", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				text: async () => "# Awesome Plugin\n\nThis is awesome!",
			});

			const readme = await marketplace.getPluginReadme("awesome-plugin");

			expect(readme).toContain("Awesome Plugin");
		});

		it("should get versions for plugin", async () => {
			const versions = [
				{ version: "1.0.0", date: "2024-01-01" },
				{ version: "1.1.0", date: "2024-01-10" },
				{ version: "2.0.0", date: "2024-01-15" },
			];

			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ versions }),
			});

			const result = await marketplace.getPluginVersions("awesome-plugin");

			expect(result).toHaveLength(3);
			expect(result[2].version).toBe("2.0.0");
		});
	});

	describe("install from marketplace", () => {
		const mockManifest: PluginManifest = {
			id: "marketplace-plugin",
			name: "Marketplace Plugin",
			version: "1.0.0",
			description: "From marketplace",
			author: "Marketplace Dev",
			type: "standalone",
			main: "index.js",
		};

		it("should install plugin from marketplace", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugin: mockMarketplacePlugins[0] }),
			});

			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			const result = await marketplace.installPlugin("awesome-plugin");

			expect(result.id).toBe("marketplace-plugin");
		});

		it("should find plugin by partial name match", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			const fsMock = await import("fs/promises");
			vi.mocked(fsMock.readFile).mockResolvedValue(JSON.stringify(mockManifest));
			vi.mocked(fsMock.stat).mockResolvedValue({ isDirectory: () => true } as any);

			// Search for "awesome" should match "awesome-plugin"
			const result = await marketplace.findAndInstall("awesome");

			expect(result).toBeDefined();
		});

		it("should throw error if plugin not found in marketplace", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: [] }),
			});

			await expect(marketplace.findAndInstall("nonexistent")).rejects.toThrow("Plugin not found");
		});

		it("should handle ambiguous matches", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					plugins: [mockMarketplacePlugins[0], mockMarketplacePlugins[2]], // Both have "toolkit" or "awesome"
				}),
			});

			// Searching "tool" would match multiple
			await expect(marketplace.findAndInstall("tool")).rejects.toThrow("Multiple plugins found");
		});
	});

	describe("featured and trending", () => {
		it("should get featured plugins", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					featured: [mockMarketplacePlugins[2]], // Anthropic toolkit
				}),
			});

			const featured = await marketplace.getFeaturedPlugins();

			expect(featured).toHaveLength(1);
			expect(featured[0].id).toBe("anthropic-toolkit");
		});

		it("should get trending plugins", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					trending: [mockMarketplacePlugins[0], mockMarketplacePlugins[1]],
				}),
			});

			const trending = await marketplace.getTrendingPlugins();

			expect(trending).toHaveLength(2);
		});

		it("should get new plugins", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({
					new: [mockMarketplacePlugins[2]], // Most recent
				}),
			});

			const newPlugins = await marketplace.getNewPlugins();

			expect(newPlugins).toHaveLength(1);
		});
	});

	describe("reviews and ratings", () => {
		const mockReviews = [
			{ user: "user1", rating: 5, comment: "Great plugin!", date: "2024-01-10" },
			{ user: "user2", rating: 4, comment: "Good but needs work", date: "2024-01-05" },
		];

		it("should get plugin reviews", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ reviews: mockReviews }),
			});

			const reviews = await marketplace.getPluginReviews("awesome-plugin");

			expect(reviews).toHaveLength(2);
			expect(reviews[0].rating).toBe(5);
		});

		it("should submit plugin review", async () => {
			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ success: true }),
			});

			const result = await marketplace.submitReview("awesome-plugin", {
				rating: 5,
				comment: "Excellent!",
			});

			expect(result).toBe(true);
			expect(mockFetch).toHaveBeenCalledWith(
				expect.stringContaining("/reviews"),
				expect.objectContaining({
					method: "POST",
					body: expect.stringContaining("rating"),
				})
			);
		});
	});

	describe("offline mode", () => {
		it("should use cached data when offline", async () => {
			const fsMock = await import("fs/promises");
			const cachedData = JSON.stringify({ plugins: mockMarketplacePlugins });

			vi.mocked(fsMock.readFile).mockResolvedValue(cachedData);
			mockFetch.mockRejectedValueOnce(new Error("Network error"));

			const plugins = await marketplace.listPlugins({ useCache: true });

			expect(plugins).toHaveLength(3);
		});

		it("should cache marketplace data on successful fetch", async () => {
			const fsMock = await import("fs/promises");

			mockFetch.mockResolvedValueOnce({
				ok: true,
				json: async () => ({ plugins: mockMarketplacePlugins }),
			});

			vi.mocked(fsMock.writeFile).mockResolvedValue(undefined);

			await marketplace.listPlugins({ cache: true });

			expect(fsMock.writeFile).toHaveBeenCalledWith(
				expect.stringContaining("marketplace-cache.json"),
				expect.any(String),
				"utf-8"
			);
		});
	});
});
