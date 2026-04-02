/**
 * NPM Registry Client for querying package versions and update availability
 */

export interface PackageVersionInfo {
  version: string;
  cachedAt: number;
}

export interface UpdateCheckResult {
  updateAvailable: boolean;
  latestVersion: string;
  severity: "major" | "minor" | "patch";
}

export interface PackageInfo {
  name: string;
  latest: string;
  description: string;
  homepage?: string;
}

// Alias for compatibility with existing CLI module
export type NpmPackageInfo = PackageInfo;

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export interface NpmRegistryConfig {
  registry: string;
  cacheTTL: number;
}

export class NPMRegistryError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public packageName?: string
  ) {
    super(message);
    this.name = "NPMRegistryError";
  }
}

export class PackageNotFoundError extends NPMRegistryError {
  constructor(packageName: string) {
    super(`Package "${packageName}" not found in npm registry`, 404, packageName);
    this.name = "PackageNotFoundError";
  }
}

/**
 * Normalize package name for npm registry URL
 * - Regular packages: package-name
 * - Scoped packages: @scope/package-name -> @scope%2Fpackage-name
 */
export function normalizePackageName(name: string): string {
  // Trim whitespace
  let normalized = name.trim();

  // Handle scoped packages (@scope/package)
  if (normalized.startsWith("@")) {
    // Replace / with %2F for URL encoding
    normalized = normalized.replace("/", "%2F");
  }

  return normalized;
}

/**
 * Parse a semver version string into its components
 * Handles: 1.2.3, 1.2.3-alpha, 1.2.3-alpha.1, v1.2.3
 */
export function parseSemver(version: string): SemverParts {
  // Remove 'v' prefix if present
  const cleanVersion = version.startsWith("v") ? version.slice(1) : version;

  // Split by prerelease separator
  const [versionPart = "", prerelease] = cleanVersion.split("-");

  // Parse major.minor.patch
  const parts = versionPart.split(".");

  return {
    major: parseInt(parts[0] || "0", 10),
    minor: parseInt(parts[1] || "0", 10),
    patch: parseInt(parts[2] || "0", 10),
    prerelease: prerelease || null,
  };
}

/**
 * Get the severity of an update based on current and latest versions
 * - major: major version changed
 * - minor: minor version changed (but not major)
 * - patch: only patch version changed
 */
export function getSeverity(
  current: string,
  latest: string
): "major" | "minor" | "patch" {
  const currentParsed = parseSemver(current);
  const latestParsed = parseSemver(latest);

  if (latestParsed.major > currentParsed.major) {
    return "major";
  }

  if (latestParsed.minor > currentParsed.minor) {
    return "minor";
  }

  return "patch";
}

/**
 * NPM Registry Client for querying package versions
 */
export class NPMRegistryClient {
  private registry: string;
  private cache: Map<string, PackageVersionInfo>;
  private cacheTTL: number = 5 * 60 * 1000; // 5 minutes

  constructor(registry = "https://registry.npmjs.org") {
    this.registry = registry.replace(/\/$/, ""); // Remove trailing slash
    this.cache = new Map();
  }

  /**
   * Get the latest version of a package
   * Returns null if package not found
   */
  async getLatestVersion(packageName: string): Promise<string | null> {
    try {
      const info = await this.getPackageInfo(packageName);
      return info.latest;
    } catch (error) {
      if (error instanceof PackageNotFoundError) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Get all versions of a package
   * Returns sorted array of version strings (oldest to newest)
   */
  async getVersions(packageName: string): Promise<string[]> {
    const normalized = normalizePackageName(packageName);
    const cacheKey = `versions:${normalized}`;

    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < this.cacheTTL) {
      // Parse cached versions from string
      return cached.version.split(",");
    }

    const url = `${this.registry}/${normalized}`;

    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
        },
      });

      if (response.status === 404) {
        throw new PackageNotFoundError(packageName);
      }

      if (!response.ok) {
        throw new NPMRegistryError(
          `Failed to fetch package info: ${response.statusText}`,
          response.status,
          packageName
        );
      }

      const data = await response.json();

      if (!data.versions || typeof data.versions !== "object") {
        throw new NPMRegistryError(
          "Invalid package data: versions field missing",
          undefined,
          packageName
        );
      }

      // Get all version keys and sort them semantically
      const versions = Object.keys(data.versions).sort((a, b) =>
        this.compareVersions(a, b)
      );

      // Cache the result
      this.cache.set(cacheKey, {
        version: versions.join(","),
        cachedAt: Date.now(),
      });

      return versions;
    } catch (error) {
      if (error instanceof NPMRegistryError) {
        throw error;
      }

      // Handle network errors
      if (error instanceof Error) {
        if (
          error.message.includes("ECONNREFUSED") ||
          error.message.includes("ENOTFOUND") ||
          error.message.includes("getaddrinfo")
        ) {
          throw new NPMRegistryError(
            "Unable to connect to npm registry",
            undefined,
            packageName
          );
        }
      }

      throw new NPMRegistryError(
        `Failed to fetch versions: ${String(error)}`,
        undefined,
        packageName
      );
    }
  }

  /**
   * Check if an update is available for a package
   */
  async checkUpdate(
    packageName: string,
    currentVersion: string
  ): Promise<UpdateCheckResult> {
    const latestVersion = await this.getLatestVersion(packageName);

    if (!latestVersion) {
      return {
        updateAvailable: false,
        latestVersion: currentVersion,
        severity: "patch",
      };
    }

    const comparison = this.compareVersions(currentVersion, latestVersion);

    return {
      updateAvailable: comparison < 0,
      latestVersion,
      severity: getSeverity(currentVersion, latestVersion),
    };
  }

  /**
   * Compare two semver versions
   * Returns: negative if v1 < v2, 0 if equal, positive if v1 > v2
   */
  compareVersions(v1: string, v2: string): number {
    const p1 = parseSemver(v1);
    const p2 = parseSemver(v2);

    // Compare major
    if (p1.major !== p2.major) {
      return p1.major - p2.major;
    }

    // Compare minor
    if (p1.minor !== p2.minor) {
      return p1.minor - p2.minor;
    }

    // Compare patch
    if (p1.patch !== p2.patch) {
      return p1.patch - p2.patch;
    }

    // Handle prerelease versions (e.g., 1.0.0-alpha vs 1.0.0)
    // A version with prerelease is considered less than without
    if (p1.prerelease && !p2.prerelease) {
      return -1;
    }
    if (!p1.prerelease && p2.prerelease) {
      return 1;
    }

    // Both have prerelease or neither does
    if (p1.prerelease && p2.prerelease) {
      return p1.prerelease.localeCompare(p2.prerelease);
    }

    return 0;
  }

  /**
   * Get package information from registry
   */
  async getPackageInfo(packageName: string): Promise<PackageInfo> {
    const normalized = normalizePackageName(packageName);
    const cacheKey = `info:${normalized}`;

    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < this.cacheTTL) {
      const parsed = JSON.parse(cached.version) as PackageInfo;
      return parsed;
    }

    const url = `${this.registry}/${normalized}`;

    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
        },
      });

      if (response.status === 404) {
        throw new PackageNotFoundError(packageName);
      }

      if (!response.ok) {
        throw new NPMRegistryError(
          `Failed to fetch package info: ${response.statusText}`,
          response.status,
          packageName
        );
      }

      const data = await response.json();

      const info: PackageInfo = {
        name: data.name || packageName,
        latest: data["dist-tags"]?.latest || "",
        description: data.description || "",
        homepage: data.homepage,
      };

      // Cache the result
      this.cache.set(cacheKey, {
        version: JSON.stringify(info),
        cachedAt: Date.now(),
      });

      return info;
    } catch (error) {
      if (error instanceof NPMRegistryError) {
        throw error;
      }

      // Handle network errors
      if (error instanceof Error) {
        if (
          error.message.includes("ECONNREFUSED") ||
          error.message.includes("ENOTFOUND") ||
          error.message.includes("getaddrinfo")
        ) {
          throw new NPMRegistryError(
            "Unable to connect to npm registry",
            undefined,
            packageName
          );
        }
      }

      throw new NPMRegistryError(
        `Failed to fetch package info: ${String(error)}`,
        undefined,
        packageName
      );
    }
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }

  /**
   * Set cache TTL (in milliseconds)
   */
  setCacheTTL(ttlMs: number): void {
    this.cacheTTL = ttlMs;
  }

  /**
   * Get current registry URL
   */
  getRegistry(): string {
    return this.registry;
  }
}

// Type alias for compatibility with existing CLI module
export type NpmRegistryClient = NPMRegistryClient;

/**
 * Create a new NPM Registry Client instance
 * Factory function for compatibility with existing CLI module
 */
export function createNpmRegistryClient(
  registry?: string
): NPMRegistryClient {
  return new NPMRegistryClient(registry);
}

/**
 * Get default NPM registry configuration
 */
export function getNpmRegistryConfig(): NpmRegistryConfig {
  return {
    registry: "https://registry.npmjs.org",
    cacheTTL: 5 * 60 * 1000, // 5 minutes
  };
}

/**
 * Singleton instance of the NPM Registry Client
 */
export const npmRegistryClient = new NPMRegistryClient();

// Default export
export default NPMRegistryClient;
