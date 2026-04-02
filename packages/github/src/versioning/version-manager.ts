/**
 * Version Manager
 *
 * Handles automated versioning based on conventional commits,
 * changelog generation, and release notes creation.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import {
  VersionConfig,
  VersionBump,
  ConventionalCommit,
  ReleaseNotes,
  VersioningError,
} from '../types/index.js';
import { GitHubClient } from '../utils/github-client.js';

export interface VersionManagerConfig extends Partial<VersionConfig> {
  githubClient: GitHubClient;
}

interface PackageInfo {
  name: string;
  version: string;
  path: string;
}

export class VersionManager {
  private config: VersionManagerConfig;
  private githubClient: GitHubClient;

  constructor(config: VersionManagerConfig) {
    this.config = {
      scheme: 'semver',
      initialVersion: '0.1.0',
      bumpStrategy: 'conventional-commits',
      changelogFormat: 'keepachangelog',
      ...config,
    };
    this.githubClient = config.githubClient;
  }

  /**
   * Get current version from package.json or git tags
   */
  async getCurrentVersion(repositoryPath: string): Promise<string> {
    try {
      // Try package.json first
      const packagePath = join(repositoryPath, 'package.json');
      const content = await fs.readFile(packagePath, 'utf-8');
      const pkg = JSON.parse(content);

      if (pkg.version) {
        return pkg.version;
      }
    } catch {
      // No package.json found
    }

    // Try git tags
    try {
      const tags = await this.githubClient.listTags();
      if (tags.length > 0) {
        // Find highest semantic version tag
        return this.findHighestVersion(tags.map(t => t.name));
      }
    } catch {
      // No tags found
    }

    return this.config.initialVersion || '0.1.0';
  }

  /**
   * Analyze conventional commits and determine version bump type
   */
  async analyzeCommits(
    repositoryPath: string,
    since?: string
  ): Promise<{
    commits: ConventionalCommit[];
    bumpType: 'major' | 'minor' | 'patch' | 'prerelease';
    hasBreakingChange: boolean;
    hasFeatures: boolean;
    hasFixes: boolean;
  }> {
    const commits = await this.getConventionalCommits(repositoryPath, since);

    const hasBreakingChange = commits.some(c => c.breaking);
    const hasFeatures = commits.some(c => c.type === 'feat');
    const hasFixes = commits.some(c => c.type === 'fix');

    let bumpType: 'major' | 'minor' | 'patch' | 'prerelease';

    if (hasBreakingChange) {
      bumpType = 'major';
    } else if (hasFeatures) {
      bumpType = 'minor';
    } else if (hasFixes) {
      bumpType = 'patch';
    } else {
      bumpType = 'prerelease';
    }

    return { commits, bumpType, hasBreakingChange, hasFeatures, hasFixes };
  }

  /**
   * Calculate next version based on bump type
   */
  calculateNextVersion(
    currentVersion: string,
    bumpType: 'major' | 'minor' | 'patch' | 'prerelease'
  ): string {
    const versionPart = currentVersion.replace(/^v/, '').split(/[-+]/)[0] ?? '0.0.0';
    const parts = versionPart.split('.');
    const major = Number(parts[0]) || 0;
    const minor = Number(parts[1]) || 0;
    const patch = Number(parts[2]) || 0;

    switch (bumpType) {
      case 'major':
        return `${major + 1}.0.0`;
      case 'minor':
        return `${major}.${minor + 1}.0`;
      case 'patch':
        return `${major}.${minor}.${patch + 1}`;
      case 'prerelease':
        const prereleaseId = this.config.prereleaseIdentifier || 'alpha';
        return `${major}.${minor}.${patch}-${prereleaseId}.1`;
      default:
        return currentVersion;
    }
  }

  /**
   * Bump version and update relevant files
   */
  async bump(
    repositoryPath: string,
    options: {
      type?: 'auto' | 'major' | 'minor' | 'patch' | 'prerelease';
      dryRun?: boolean;
      createTag?: boolean;
      createRelease?: boolean;
    } = {}
  ): Promise<{
    previousVersion: string;
    newVersion: string;
    bumpType: string;
    changelog: string;
    files: string[];
    tag?: string;
    release?: { id: number; url: string };
  }> {
    const currentVersion = await this.getCurrentVersion(repositoryPath);

    let bumpType: 'major' | 'minor' | 'patch' | 'prerelease';

    if (options.type && options.type !== 'auto') {
      bumpType = options.type;
    } else {
      const analysis = await this.analyzeCommits(repositoryPath);
      bumpType = analysis.bumpType;
    }

    const newVersion = this.calculateNextVersion(currentVersion, bumpType);

    // Generate changelog
    const changelog = await this.generateChangelog(repositoryPath, currentVersion, newVersion);

    const files: string[] = [];

    if (!options.dryRun) {
      // Update package.json
      const packageUpdated = await this.updatePackageJson(repositoryPath, newVersion);
      if (packageUpdated) files.push('package.json');

      // Update package-lock.json or other lock files
      const lockFiles = await this.updateLockFiles(repositoryPath, newVersion);
      files.push(...lockFiles);

      // Update CHANGELOG.md
      const changelogUpdated = await this.updateChangelog(repositoryPath, changelog);
      if (changelogUpdated) files.push('CHANGELOG.md');

      // Create git tag
      if (options.createTag !== false) {
        await this.createTag(repositoryPath, newVersion);
      }

      // Create release
      if (options.createRelease) {
        const release = await this.githubClient.createRelease({
          tagName: `v${newVersion}`,
          name: `Release v${newVersion}`,
          body: changelog,
        });
        if (release) {
          return {
            previousVersion: currentVersion,
            newVersion,
            bumpType,
            changelog,
            files,
            tag: `v${newVersion}`,
            release: { id: Number(release.id), url: release.url },
          };
        }
      }
    }

    return {
      previousVersion: currentVersion,
      newVersion,
      bumpType,
      changelog,
      files,
      tag: options.createTag !== false ? `v${newVersion}` : undefined,
    };
  }

  /**
   * Generate changelog for version bump
   */
  async generateChangelog(
    repositoryPath: string,
    fromVersion: string,
    toVersion: string
  ): Promise<string> {
    const analysis = await this.analyzeCommits(repositoryPath, fromVersion);

    const categories = {
      breaking: [] as string[],
      features: [] as string[],
      fixes: [] as string[],
      docs: [] as string[],
      perf: [] as string[],
      refactor: [] as string[],
      tests: [] as string[],
      chore: [] as string[],
    };

    for (const commit of analysis.commits) {
      const message = commit.scope
        ? `**${commit.scope}:** ${commit.subject}`
        : commit.subject;

      if (commit.breaking) {
        categories.breaking.push(message);
      }

      switch (commit.type) {
        case 'feat':
          categories.features.push(message);
          break;
        case 'fix':
          categories.fixes.push(message);
          break;
        case 'docs':
          categories.docs.push(message);
          break;
        case 'perf':
          categories.perf.push(message);
          break;
        case 'refactor':
          categories.refactor.push(message);
          break;
        case 'test':
        case 'tests':
          categories.tests.push(message);
          break;
        case 'chore':
        case 'ci':
        case 'build':
          categories.chore.push(message);
          break;
      }
    }

    return this.formatChangelog(toVersion, categories, analysis.commits);
  }

  /**
   * Generate release notes
   */
  async generateReleaseNotes(
    repositoryPath: string,
    version: string
  ): Promise<ReleaseNotes> {
    const currentVersion = await this.getCurrentVersion(repositoryPath);
    const analysis = await this.analyzeCommits(repositoryPath, currentVersion);

    const categories = {
      breaking: [] as string[],
      features: [] as string[],
      fixes: [] as string[],
      docs: [] as string[],
      perf: [] as string[],
      refactor: [] as string[],
      tests: [] as string[],
      chore: [] as string[],
    };

    const contributors = new Set<string>();

    for (const commit of analysis.commits) {
      const message = commit.scope
        ? `**${commit.scope}:** ${commit.subject}`
        : commit.subject;

      if (commit.breaking) {
        categories.breaking.push(message);
      }

      switch (commit.type) {
        case 'feat':
          categories.features.push(message);
          break;
        case 'fix':
          categories.fixes.push(message);
          break;
        case 'docs':
          categories.docs.push(message);
          break;
        case 'perf':
          categories.perf.push(message);
          break;
        case 'refactor':
          categories.refactor.push(message);
          break;
        case 'test':
        case 'tests':
          categories.tests.push(message);
          break;
        case 'chore':
        case 'ci':
        case 'build':
          categories.chore.push(message);
          break;
      }

      // Extract contributor from commit
      if (commit.author) {
        contributors.add(commit.author);
      }
    }

    const repoInfo = await this.githubClient.getRepository();
    const today = new Date().toISOString().split('T')[0] ?? '';

    return {
      version,
      date: today,
      categories,
      contributors: Array.from(contributors),
      compareUrl: repoInfo?.url
        ? `${repoInfo.url}/compare/v${currentVersion}...v${version}`
        : undefined,
    };
  }

  /**
   * Get conventional commits since a specific version
   */
  private async getConventionalCommits(
    repositoryPath: string,
    since?: string
  ): Promise<ConventionalCommit[]> {
    try {
      // This would integrate with git log or GitHub API
      // For now, return placeholder data
      const output = await this.githubClient.listCommits(since);

      return output.map((commit: { sha: string; message: string; author?: string }) =>
        this.parseConventionalCommit(commit)
      );
    } catch {
      return [];
    }
  }

  /**
   * Parse a commit message as conventional commit
   */
  private parseConventionalCommit(commit: {
    sha: string;
    message: string;
    author?: string;
  }): ConventionalCommit & { author?: string } {
    const pattern = /^(\w+)(?:\(([^)]+)\))?:\s*(.+)$/;
    const match = commit.message.match(pattern);

    if (match) {
      const type = match[1] || 'chore';
      const scope = match[2];
      const subject = match[3] || '';
      const breaking = commit.message.includes('BREAKING CHANGE:') ||
                       commit.message.includes('BREAKING-CHANGE:');

      return {
        sha: commit.sha,
        type,
        scope,
        subject,
        body: commit.message,
        breaking,
        author: commit.author,
      };
    }

    return {
      sha: commit.sha,
      type: 'chore',
      subject: commit.message.split('\n')[0] ?? '',
      body: commit.message,
      breaking: false,
      author: commit.author,
    };
  }

  /**
   * Find highest semantic version from list of tags
   */
  private findHighestVersion(tags: string[]): string {
    const versions = tags
      .map(t => t.replace(/^v/, ''))
      .filter(v => /^\d+\.\d+\.\d+/.test(v))
      .sort((a, b) => {
        const aParts = a.split('.').map(Number);
        const bParts = b.split('.').map(Number);
        const aMajor = aParts[0] ?? 0;
        const aMinor = aParts[1] ?? 0;
        const aPatch = aParts[2] ?? 0;
        const bMajor = bParts[0] ?? 0;
        const bMinor = bParts[1] ?? 0;
        const bPatch = bParts[2] ?? 0;

        if (aMajor !== bMajor) return bMajor - aMajor;
        if (aMinor !== bMinor) return bMinor - aMinor;
        return bPatch - aPatch;
      });

    return versions[0] || this.config.initialVersion || '0.1.0';
  }

  /**
   * Format changelog based on format configuration
   */
  private formatChangelog(
    version: string,
    categories: Record<string, string[]>,
    commits: ConventionalCommit[]
  ): string {
    const format = this.config.changelogFormat || 'keepachangelog';
    const date = new Date().toISOString().split('T')[0] ?? '';

    switch (format) {
      case 'conventional':
        return this.formatConventionalChangelog(version, date, categories);
      case 'keepachangelog':
      default:
        return this.formatKeepAChangelog(version, date, categories);
    }
  }

  /**
   * Format as Keep a Changelog style
   */
  private formatKeepAChangelog(
    version: string,
    date: string,
    categories: Record<string, string[]>
  ): string {
    let changelog = `## [${version}] - ${date}\n\n`;

    if (categories.breaking && categories.breaking.length > 0) {
      changelog += '### ⚠ Breaking Changes\n\n';
      for (const change of categories.breaking) {
        changelog += `- ${change}\n`;
      }
      changelog += '\n';
    }

    if (categories.features && categories.features.length > 0) {
      changelog += '### Added\n\n';
      for (const change of categories.features) {
        changelog += `- ${change}\n`;
      }
      changelog += '\n';
    }

    if (categories.fixes && categories.fixes.length > 0) {
      changelog += '### Fixed\n\n';
      for (const change of categories.fixes) {
        changelog += `- ${change}\n`;
      }
      changelog += '\n';
    }

    if (categories.perf && categories.perf.length > 0) {
      changelog += '### Performance\n\n';
      for (const change of categories.perf) {
        changelog += `- ${change}\n`;
      }
      changelog += '\n';
    }

    if (categories.refactor && categories.refactor.length > 0) {
      changelog += '### Changed\n\n';
      for (const change of categories.refactor) {
        changelog += `- ${change}\n`;
      }
      changelog += '\n';
    }

    if (categories.docs && categories.docs.length > 0) {
      changelog += '### Documentation\n\n';
      for (const change of categories.docs) {
        changelog += `- ${change}\n`;
      }
      changelog += '\n';
    }

    return changelog;
  }

  /**
   * Format as conventional changelog style
   */
  private formatConventionalChangelog(
    version: string,
    date: string,
    categories: Record<string, string[]>
  ): string {
    let changelog = `# ${version} (${date})\n\n`;

    for (const [category, changes] of Object.entries(categories)) {
      if (changes.length > 0) {
        const title = category.charAt(0).toUpperCase() + category.slice(1);
        changelog += `## ${title}\n\n`;
        for (const change of changes) {
          changelog += `* ${change}\n`;
        }
        changelog += '\n';
      }
    }

    return changelog;
  }

  /**
   * Update package.json version
   */
  private async updatePackageJson(repositoryPath: string, version: string): Promise<boolean> {
    try {
      const packagePath = join(repositoryPath, 'package.json');
      const content = await fs.readFile(packagePath, 'utf-8');
      const pkg = JSON.parse(content);

      pkg.version = version;

      await fs.writeFile(packagePath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Update lock files
   */
  private async updateLockFiles(repositoryPath: string, version: string): Promise<string[]> {
    const files: string[] = [];

    // Update package-lock.json
    try {
      const lockPath = join(repositoryPath, 'package-lock.json');
      const content = await fs.readFile(lockPath, 'utf-8');
      const lock = JSON.parse(content);

      if (lock.version) {
        lock.version = version;
        await fs.writeFile(lockPath, JSON.stringify(lock, null, 2) + '\n', 'utf-8');
        files.push('package-lock.json');
      }
    } catch {
      // No package-lock.json
    }

    return files;
  }

  /**
   * Update CHANGELOG.md with new entry
   */
  private async updateChangelog(repositoryPath: string, changelog: string): Promise<boolean> {
    try {
      const changelogPath = join(repositoryPath, 'CHANGELOG.md');
      let content: string;

      try {
        content = await fs.readFile(changelogPath, 'utf-8');
      } catch {
        // Create new changelog
        content = '# Changelog\n\nAll notable changes to this project will be documented in this file.\n\n';
      }

      // Insert new changelog after the header
      const lines = content.split('\n');
      const headerEnd = lines.findIndex(line => line.startsWith('## '));

      if (headerEnd >= 0) {
        lines.splice(headerEnd, 0, changelog);
      } else {
        lines.push('\n' + changelog);
      }

      await fs.writeFile(changelogPath, lines.join('\n'), 'utf-8');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Create git tag for version
   */
  private async createTag(repositoryPath: string, version: string): Promise<void> {
    const tagName = this.config.tagPrefix
      ? `${this.config.tagPrefix}${version}`
      : `v${version}`;

    await this.githubClient.createTag(tagName, `Release ${version}`);
  }

  /**
   * Get version info for monorepo packages
   */
  async getMonorepoVersions(repositoryPath: string): Promise<PackageInfo[]> {
    const packages: PackageInfo[] = [];

    try {
      // Try to find packages in common monorepo locations
      const locations = ['packages/', 'apps/', 'libs/'];

      for (const location of locations) {
        const locationPath = join(repositoryPath, location);
        try {
          const entries = await fs.readdir(locationPath, { withFileTypes: true });

          for (const entry of entries) {
            if (entry.isDirectory()) {
              const packagePath = join(locationPath, entry.name, 'package.json');
              try {
                const content = await fs.readFile(packagePath, 'utf-8');
                const pkg = JSON.parse(content);

                if (pkg.version) {
                  packages.push({
                    name: pkg.name || entry.name,
                    version: pkg.version,
                    path: join(location, entry.name),
                  });
                }
              } catch {
                // No package.json in this directory
              }
            }
          }
        } catch {
          // Location doesn't exist
        }
      }
    } catch {
      // Not a monorepo or no packages found
    }

    return packages;
  }

  /**
   * Bump versions for all packages in a monorepo
   */
  async bumpMonorepo(
    repositoryPath: string,
    strategy: 'independent' | 'fixed' | 'linked' = 'independent',
    options: {
      type?: 'auto' | 'major' | 'minor' | 'patch' | 'prerelease';
      dryRun?: boolean;
    } = {}
  ): Promise<{
    packages: { name: string; previousVersion: string; newVersion: string }[];
    rootVersion?: { previous: string; new: string };
  }> {
    const packages = await this.getMonorepoVersions(repositoryPath);
    const results: { name: string; previousVersion: string; newVersion: string }[] = [];

    if (strategy === 'fixed') {
      // All packages get the same version
      const rootVersion = await this.getCurrentVersion(repositoryPath);
      let bumpType: 'major' | 'minor' | 'patch' | 'prerelease';

      if (options.type && options.type !== 'auto') {
        bumpType = options.type;
      } else {
        const analysis = await this.analyzeCommits(repositoryPath);
        bumpType = analysis.bumpType;
      }

      const newVersion = this.calculateNextVersion(rootVersion, bumpType);

      for (const pkg of packages) {
        if (!options.dryRun) {
          await this.updatePackageJson(join(repositoryPath, pkg.path), newVersion);
        }

        results.push({
          name: pkg.name,
          previousVersion: pkg.version,
          newVersion,
        });
      }

      // Update root version
      if (!options.dryRun) {
        await this.updatePackageJson(repositoryPath, newVersion);
        await this.createTag(repositoryPath, newVersion);
      }

      return {
        packages: results,
        rootVersion: { previous: rootVersion, new: newVersion },
      };
    }

    // Independent versioning
    for (const pkg of packages) {
      const bump = await this.bump(join(repositoryPath, pkg.path), options);

      results.push({
        name: pkg.name,
        previousVersion: bump.previousVersion,
        newVersion: bump.newVersion,
      });
    }

    return { packages: results };
  }
}
