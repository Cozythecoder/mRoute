import { describe, it, expect } from "vitest";
import { validateManifest, validateManifestStrict, type ValidationResult } from "../../src/plugin-system/manifest-validator";
import type { PluginManifest } from "../../src/plugin-system/types";

describe("Plugin Manifest Validation", () => {
	describe("basic validation", () => {
		const validManifest: PluginManifest = {
			id: "valid-plugin",
			name: "Valid Plugin",
			version: "1.0.0",
			description: "A valid plugin",
			author: "Test Author",
			type: "standalone",
			main: "index.js",
		};

		it("should validate a correct manifest", () => {
			const result = validateManifest(validManifest);
			expect(result.valid).toBe(true);
			expect(result.errors).toHaveLength(0);
		});

		describe("required fields", () => {
			it("should require id field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).id;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors).toContainEqual(
					expect.objectContaining({ field: "id", message: expect.stringContaining("required") })
				);
			});

			it("should require name field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).name;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "name")).toBe(true);
			});

			it("should require version field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).version;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "version")).toBe(true);
			});

			it("should require description field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).description;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "description")).toBe(true);
			});

			it("should require author field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).author;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "author")).toBe(true);
			});

			it("should require type field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).type;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "type")).toBe(true);
			});

			it("should require main field", () => {
				const manifest = { ...validManifest };
				delete (manifest as any).main;

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "main")).toBe(true);
			});
		});

		describe("id validation", () => {
			it("should reject id with spaces", () => {
				const manifest = { ...validManifest, id: "invalid id" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "id" && e.message.includes("format"))).toBe(true);
			});

			it("should reject id with special characters", () => {
				const manifest = { ...validManifest, id: "invalid@id!" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
			});

			it("should accept valid kebab-case id", () => {
				const manifest = { ...validManifest, id: "valid-kebab-case-id" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should accept valid snake_case id", () => {
				const manifest = { ...validManifest, id: "valid_snake_case_id" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should reject id starting with number", () => {
				const manifest = { ...validManifest, id: "1-invalid-id" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
			});

			it("should reject empty id", () => {
				const manifest = { ...validManifest, id: "" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
			});
		});

		describe("version validation", () => {
			it("should accept valid semver", () => {
				const manifest = { ...validManifest, version: "1.2.3" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should accept semver with pre-release", () => {
				const manifest = { ...validManifest, version: "1.0.0-beta.1" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should accept semver with build metadata", () => {
				const manifest = { ...validManifest, version: "1.0.0+build.123" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should reject invalid version format", () => {
				const manifest = { ...validManifest, version: "v1.0" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "version")).toBe(true);
			});

			it("should reject version with leading v", () => {
				const manifest = { ...validManifest, version: "v1.0.0" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
			});

			it("should reject version with spaces", () => {
				const manifest = { ...validManifest, version: "1.0 0" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
			});
		});

		describe("type validation", () => {
			it("should accept 'standalone' type", () => {
				const manifest = { ...validManifest, type: "standalone" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should accept 'coworker' type", () => {
				const manifest = { ...validManifest, type: "coworker" };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(true);
			});

			it("should reject invalid type", () => {
				const manifest = { ...validManifest, type: "invalid-type" as any };

				const result = validateManifest(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "type")).toBe(true);
			});
		});
	});

	describe("strict validation", () => {
		const validManifest: PluginManifest = {
			id: "strict-test",
			name: "Strict Test",
			version: "1.0.0",
			description: "A test plugin",
			author: "Test Author",
			type: "standalone",
			main: "index.js",
		};

		it("should validate with all optional fields", () => {
			const manifest: PluginManifest = {
				...validManifest,
				homepage: "https://example.com",
				repository: "https://github.com/user/repo",
				bugs: "https://github.com/user/repo/issues",
				license: "MIT",
				keywords: ["test", "plugin"],
				engines: { mroute: ">=1.0.0" },
				os: ["darwin", "linux"],
				cpu: ["x64", "arm64"],
				dependencies: { "some-dep": "^1.0.0" },
				peerDependencies: { mroute: ">=1.0.0" },
				commands: [
					{
						name: "test-cmd",
						description: "Test command",
						args: [{ name: "arg1", description: "First arg", required: true }],
					},
				],
				config: {
					type: "object",
					properties: {
						setting1: { type: "string" },
					},
				},
			};

			const result = validateManifestStrict(manifest);
			expect(result.valid).toBe(true);
			expect(result.errors).toHaveLength(0);
		});

		describe("URL validation", () => {
			it("should validate homepage URL", () => {
				const manifest = { ...validManifest, homepage: "not-a-url" };

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "homepage")).toBe(true);
			});

			it("should validate repository URL", () => {
				const manifest = { ...validManifest, repository: "ftp://invalid-protocol.com" };

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "repository")).toBe(true);
			});

			it("should accept valid https URLs", () => {
				const manifest = {
					...validManifest,
					homepage: "https://example.com",
					repository: "https://github.com/user/repo",
					bugs: "https://github.com/user/repo/issues",
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});
		});

		describe("license validation", () => {
			it("should accept SPDX license identifier", () => {
				const manifest = { ...validManifest, license: "MIT" };

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});

			it("should accept common licenses", () => {
				const licenses = ["MIT", "Apache-2.0", "BSD-3-Clause", "GPL-3.0", "ISC"];

				for (const license of licenses) {
					const manifest = { ...validManifest, license };
					const result = validateManifestStrict(manifest);
					expect(result.valid).toBe(true);
				}
			});

			it("should warn on uncommon license", () => {
				const manifest = { ...validManifest, license: "Custom-License" };

				const result = validateManifestStrict(manifest);
				expect(result.warnings?.some((w) => w.field === "license")).toBe(true);
			});
		});

		describe("engines validation", () => {
			it("should validate mroute engine version", () => {
				const manifest = {
					...validManifest,
					engines: { mroute: ">=1.0.0" },
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});

			it("should require mroute in engines", () => {
				const manifest = {
					...validManifest,
					engines: { node: ">=18.0.0" },
				};

				const result = validateManifestStrict(manifest);
				expect(result.warnings?.some((w) => w.field === "engines")).toBe(true);
			});

			it("should validate engine version format", () => {
				const manifest = {
					...validManifest,
					engines: { mroute: "invalid" },
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "engines.mroute")).toBe(true);
			});
		});

		describe("keywords validation", () => {
			it("should accept array of keywords", () => {
				const manifest = { ...validManifest, keywords: ["test", "plugin", "mroute"] };

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});

			it("should limit keyword length", () => {
				const manifest = {
					...validManifest,
					keywords: ["a".repeat(50)], // Too long
				};

				const result = validateManifestStrict(manifest);
				expect(result.warnings?.some((w) => w.field === "keywords")).toBe(true);
			});

			it("should limit number of keywords", () => {
				const manifest = {
					...validManifest,
					keywords: Array(25).fill("keyword"), // Too many
				};

				const result = validateManifestStrict(manifest);
				expect(result.warnings?.some((w) => w.field === "keywords")).toBe(true);
			});
		});

		describe("commands validation", () => {
			it("should validate command structure", () => {
				const manifest = {
					...validManifest,
					commands: [
						{
							name: "valid-cmd",
							description: "A valid command",
							args: [
								{
									name: "arg1",
									description: "First arg",
									required: true,
									type: "string",
								},
							],
						},
					],
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});

			it("should require command name", () => {
				const manifest = {
					...validManifest,
					commands: [{ description: "Missing name" } as any],
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field.includes("commands"))).toBe(true);
			});

			it("should validate command name format", () => {
				const manifest = {
					...validManifest,
					commands: [{ name: "Invalid Command", description: "Test" }],
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field.includes("name"))).toBe(true);
			});

			it("should validate argument types", () => {
				const manifest = {
					...validManifest,
					commands: [
						{
							name: "cmd",
							description: "Test",
							args: [{ name: "arg1", description: "Test", type: "invalid" }],
						},
					],
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field.includes("type"))).toBe(true);
			});
		});

		describe("coworker-specific validation", () => {
			it("should require skills for coworker type", () => {
				const manifest: PluginManifest = {
					id: "coworker-no-skills",
					name: "Coworker No Skills",
					version: "1.0.0",
					description: "Test",
					author: "Test",
					type: "coworker",
					main: "index.js",
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "skills")).toBe(true);
			});

			it("should validate skills array for coworker type", () => {
				const manifest: PluginManifest = {
					id: "coworker-with-skills",
					name: "Coworker With Skills",
					version: "1.0.0",
					description: "Test",
					author: "Test",
					type: "coworker",
					main: "index.js",
					skills: ["skill1", "skill2"],
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});

			it("should validate permissions for coworker type", () => {
				const manifest: PluginManifest = {
					id: "coworker-perms",
					name: "Coworker Permissions",
					version: "1.0.0",
					description: "Test",
					author: "Test",
					type: "coworker",
					main: "index.js",
					skills: ["skill1"],
					permissions: ["read:files", "write:files", "invalid:permission"],
				};

				const result = validateManifestStrict(manifest);
				expect(result.warnings?.some((w) => w.field === "permissions")).toBe(true);
			});
		});

		describe("config schema validation", () => {
			it("should validate JSON schema for config", () => {
				const manifest = {
					...validManifest,
					config: {
						type: "object",
						properties: {
							apiKey: { type: "string" },
							timeout: { type: "number" },
							enabled: { type: "boolean" },
						},
						required: ["apiKey"],
					},
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(true);
			});

			it("should reject invalid JSON schema", () => {
				const manifest = {
					...validManifest,
					config: {
						type: "invalid-type",
					},
				};

				const result = validateManifestStrict(manifest);
				expect(result.valid).toBe(false);
				expect(result.errors.some((e) => e.field === "config")).toBe(true);
			});
		});
	});

	describe("JSON parsing", () => {
		it("should parse valid JSON string", () => {
			const json = JSON.stringify({
				id: "json-test",
				name: "JSON Test",
				version: "1.0.0",
				description: "Test",
				author: "Test",
				type: "standalone",
				main: "index.js",
			});

			const result = validateManifest(json);
			expect(result.valid).toBe(true);
		});

		it("should reject invalid JSON string", () => {
			const json = "not valid json";

			const result = validateManifest(json);
			expect(result.valid).toBe(false);
			expect(result.errors[0].field).toBe("_parse");
		});

		it("should reject null", () => {
			const result = validateManifest(null as any);
			expect(result.valid).toBe(false);
		});

		it("should reject non-object", () => {
			const result = validateManifest("string" as any);
			expect(result.valid).toBe(false);
		});
	});
});
