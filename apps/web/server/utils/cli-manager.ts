/**
 * CLI Binary Manager
 * Downloads, verifies, and manages CLI binaries from official sources
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { createWriteStream, existsSync, mkdirSync, chmodSync, renameSync, unlinkSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, platform, arch } from 'node:os';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const execAsync = promisify(exec);

// ============================================
// Types
// ============================================

export interface CLIBinaryInfo {
  name: string;
  displayName: string;
  description: string;
  githubRepo: string;
  binaryName: string;
  versionFlag: string;
  envVar?: string;
  minVersion?: string;
  capabilities: string[];
  defaultArgs?: string[];
}

export interface BinaryRelease {
  version: string;
  tagName: string;
  publishedAt: string;
  assets: ReleaseAsset[];
  changelog?: string;
  prerelease: boolean;
}

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
  checksum?: string;
  checksumAlgorithm?: 'sha256' | 'sha512' | 'md5';
}

export interface BinaryInstallOptions {
  version?: string;
  force?: boolean;
  skipVerify?: boolean;
  onProgress?: (progress: BinaryProgress) => void;
}

export interface BinaryProgress {
  phase: 'checking' | 'downloading' | 'verifying' | 'installing' | 'complete' | 'error';
  progress: number;
  message: string;
  bytesDownloaded?: number;
  totalBytes?: number;
}

export interface BinaryInstallResult {
  success: boolean;
  cli: string;
  version: string;
  path: string;
  previousVersion?: string;
  isUpdate: boolean;
  error?: string;
  logs: string[];
}

export interface BinaryStatus {
  name: string;
  installed: boolean;
  version?: string;
  latestVersion?: string;
  path?: string;
  installDate?: string;
  lastChecked?: string;
  updateAvailable: boolean;
  healthy: boolean;
  size?: number;
  issues?: string[];
}

export interface HealthCheckResult {
  name: string;
  healthy: boolean;
  version?: string;
  binaryWorks: boolean;
  connectivityTest?: boolean;
  apiKeyValid?: boolean;
  issues: string[];
  recommendations: string[];
  timestamp: string;
}

export interface CLIBinaryConfig {
  customPath?: string;
  autoUpdate: boolean;
  checkOnStartup: boolean;
  customArgs?: string[];
  envOverrides?: Record<string, string>;
}

// ============================================
// CLI Registry
// ============================================

export const CLI_BINARY_REGISTRY: Record<string, CLIBinaryInfo> = {
  claude: {
    name: 'claude',
    displayName: 'Claude CLI',
    description: "Anthropic's official Claude CLI for AI assistance",
    githubRepo: 'anthropics/claude-code',
    binaryName: 'claude',
    versionFlag: '--version',
    envVar: 'ANTHROPIC_API_KEY',
    minVersion: '0.1.0',
    capabilities: ['streaming', 'toolCalling', 'vision', 'multiTurn'],
    defaultArgs: [],
  },
  codex: {
    name: 'codex',
    displayName: 'Codex CLI',
    description: "OpenAI's official Codex CLI for coding assistance",
    githubRepo: 'openai/codex',
    binaryName: 'codex',
    versionFlag: '--version',
    envVar: 'OPENAI_API_KEY',
    minVersion: '0.1.0',
    capabilities: ['streaming', 'toolCalling', 'vision', 'coding'],
    defaultArgs: [],
  },
  ollama: {
    name: 'ollama',
    displayName: 'Ollama',
    description: 'Local LLM runner and model manager',
    githubRepo: 'ollama/ollama',
    binaryName: 'ollama',
    versionFlag: '--version',
    envVar: 'OLLAMA_HOST',
    minVersion: '0.3.0',
    capabilities: ['streaming', 'toolCalling', 'local'],
    defaultArgs: [],
  },
};

// ============================================
// Binary Manager Class
// ============================================

export class CLIBinaryManager extends EventEmitter {
  private binDir: string;
  private configDir: string;
  private config: Map<string, CLIBinaryConfig> = new Map();
  private cache: Map<string, BinaryStatus> = new Map();

  constructor() {
    super();
    this.binDir = join(homedir(), '.mroute', 'bin');
    this.configDir = join(homedir(), '.mroute', 'config');
    this.ensureDirectories();
    this.loadConfig();
  }

  private ensureDirectories(): void {
    if (!existsSync(this.binDir)) {
      mkdirSync(this.binDir, { recursive: true });
    }
    if (!existsSync(this.configDir)) {
      mkdirSync(this.configDir, { recursive: true });
    }
  }

  private getBinaryPath(name: string): string {
    const config = this.config.get(name);
    if (config?.customPath && existsSync(config.customPath)) {
      return config.customPath;
    }
    const binaryName = platform() === 'win32' ? `${name}.exe` : name;
    return join(this.binDir, binaryName);
  }

  private getConfigPath(name: string): string {
    return join(this.configDir, `${name}.json`);
  }

  private loadConfig(): void {
    for (const name of Object.keys(CLI_BINARY_REGISTRY)) {
      const configPath = this.getConfigPath(name);
      if (existsSync(configPath)) {
        try {
          const content = readFileSync(configPath, 'utf-8');
          const config = JSON.parse(content) as CLIBinaryConfig;
          this.config.set(name, config);
        } catch {
          // Invalid config, use defaults
        }
      }
      if (!this.config.has(name)) {
        this.config.set(name, { autoUpdate: true, checkOnStartup: true });
      }
    }
  }

  private saveConfig(name: string): void {
    const config = this.config.get(name);
    if (config) {
      const configPath = this.getConfigPath(name);
      writeFileSync(configPath, JSON.stringify(config, null, 2));
    }
  }

  getConfig(name: string): CLIBinaryConfig | undefined {
    return this.config.get(name);
  }

  setConfig(name: string, config: Partial<CLIBinaryConfig>): void {
    const existing = this.config.get(name) || { autoUpdate: true, checkOnStartup: true };
    this.config.set(name, { ...existing, ...config });
    this.saveConfig(name);
  }

  async fetchLatestRelease(repo: string): Promise<BinaryRelease | null> {
    try {
      const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
      const response = await fetch(apiUrl, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'mRoute-CLI-Manager/1.0',
        },
      });

      if (!response.ok) {
        if (response.status === 403) {
          throw new Error('GitHub API rate limited. Please try again later.');
        }
        throw new Error(`GitHub API error: ${response.status}`);
      }

      const release = await response.json() as {
        tag_name: string;
        published_at: string;
        prerelease: boolean;
        body?: string;
        assets: Array<{ name: string; browser_download_url: string; size: number }>;
      };

      const checksumAsset = release.assets.find(a =>
        a.name.includes('checksum') || a.name.endsWith('.sha256') || a.name.endsWith('.sha256sum')
      );

      const checksums: Record<string, string> = {};
      if (checksumAsset) {
        try {
          const checksumResponse = await fetch(checksumAsset.browser_download_url);
          const checksumContent = await checksumResponse.text();
          checksumContent.split('\n').forEach(line => {
            const parts = line.trim().split(/\s+/);
            if (parts.length >= 2) {
              checksums[parts[1].replace(/^\*/, '')] = parts[0];
            }
          });
        } catch {
          // Ignore checksum fetch errors
        }
      }

      return {
        version: release.tag_name.replace(/^v/, ''),
        tagName: release.tag_name,
        publishedAt: release.published_at,
        prerelease: release.prerelease,
        changelog: release.body,
        assets: release.assets.map(asset => ({
          name: asset.name,
          url: asset.browser_download_url,
          size: asset.size,
          checksum: checksums[asset.name],
          checksumAlgorithm: checksums[asset.name] ? 'sha256' : undefined,
        })),
      };
    } catch (error) {
      this.emit('error', { repo, error: error instanceof Error ? error.message : String(error) });
      return null;
    }
  }

  private getPlatformAsset(assets: ReleaseAsset[], binaryName: string): ReleaseAsset | null {
    const currentPlatform = platform();
    const currentArch = arch();

    const platformMap: Record<string, string[]> = {
      darwin: ['darwin', 'macos', 'mac', 'osx'],
      linux: ['linux', 'ubuntu', 'debian'],
      win32: ['windows', 'win32', 'win'],
    };

    const archMap: Record<string, string[]> = {
      x64: ['x64', 'amd64', 'x86_64', '64bit', '64'],
      arm64: ['arm64', 'aarch64', 'arm'],
      ia32: ['x86', '386', '32bit', '32'],
    };

    const platformNames = platformMap[currentPlatform] || [];
    const archNames = archMap[currentArch] || [];

    const scored = assets.map(asset => {
      const nameLower = asset.name.toLowerCase();
      let score = 0;
      for (const plat of platformNames) if (nameLower.includes(plat)) score += 10;
      for (const a of archNames) if (nameLower.includes(a)) score += 5;
      if (nameLower.includes(binaryName.toLowerCase())) score += 3;
      if (nameLower.endsWith('.tar.gz') || nameLower.endsWith('.tgz')) score += 2;
      if (nameLower.endsWith('.zip')) score += 1;
      if (nameLower.includes('checksum') || nameLower.includes('.sha')) score -= 100;
      return { asset, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored[0]?.score > 0 ? scored[0].asset : null;
  }

  private async downloadWithProgress(
    url: string,
    destPath: string,
    onProgress?: (progress: BinaryProgress) => void,
    expectedChecksum?: string,
    checksumAlgorithm: 'sha256' | 'sha512' | 'md5' = 'sha256'
  ): Promise<{ success: boolean; error?: string }> {
    try {
      onProgress?.({ phase: 'downloading', progress: 0, message: 'Starting download...' });

      const response = await fetch(url);
      if (!response.ok) {
        return { success: false, error: `Download failed: ${response.status}` };
      }

      const totalBytes = parseInt(response.headers.get('content-length') || '0');
      let bytesDownloaded = 0;
      const hash = createHash(checksumAlgorithm);
      const tempPath = `${destPath}.tmp`;
      const fileStream = createWriteStream(tempPath);

      if (!response.body) return { success: false, error: 'No response body' };
      const reader = response.body.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytesDownloaded += value.length;
        hash.update(value);
        fileStream.write(value);
        if (totalBytes > 0) {
          onProgress?.({
            phase: 'downloading',
            progress: Math.round((bytesDownloaded / totalBytes) * 100),
            message: `Downloading... ${(bytesDownloaded / 1024 / 1024).toFixed(1)} MB / ${(totalBytes / 1024 / 1024).toFixed(1)} MB`,
            bytesDownloaded,
            totalBytes,
          });
        }
      }

      fileStream.end();
      await new Promise<void>((resolve, reject) => {
        fileStream.on('finish', resolve);
        fileStream.on('error', reject);
      });

      if (expectedChecksum) {
        onProgress?.({ phase: 'verifying', progress: 95, message: 'Verifying checksum...' });
        const calculatedHash = hash.digest('hex');
        if (calculatedHash.toLowerCase() !== expectedChecksum.toLowerCase()) {
          unlinkSync(tempPath);
          return { success: false, error: `Checksum verification failed` };
        }
      }

      renameSync(tempPath, destPath);
      onProgress?.({ phase: 'downloading', progress: 100, message: 'Download complete', bytesDownloaded, totalBytes });
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  private async extractArchive(archivePath: string, destDir: string, binaryName: string): Promise<{ success: boolean; extractedPath?: string; error?: string }> {
    try {
      const ext = archivePath.toLowerCase();
      if (ext.endsWith('.zip')) {
        await execAsync(`unzip -o "${archivePath}" -d "${destDir}"`);
      } else if (ext.endsWith('.tar.gz') || ext.endsWith('.tgz')) {
        await execAsync(`tar -xzf "${archivePath}" -C "${destDir}"`);
      } else if (ext.endsWith('.tar')) {
        await execAsync(`tar -xf "${archivePath}" -C "${destDir}"`);
      } else {
        return { success: true, extractedPath: archivePath };
      }

      const { stdout } = await execAsync(`find "${destDir}" -type f -name "${binaryName}*" 2>/dev/null | head -1`);
      const foundPath = stdout.trim();
      return { success: true, extractedPath: foundPath || destDir };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  async install(name: string, options: BinaryInstallOptions = {}): Promise<BinaryInstallResult> {
    const logs: string[] = [];
    const log = (msg: string) => { logs.push(msg); this.emit('log', { cli: name, message: msg }); };
    const info = CLI_BINARY_REGISTRY[name];

    if (!info) {
      return { success: false, cli: name, version: 'unknown', path: '', error: `Unknown CLI: ${name}`, logs: [`Error: ${name} is not a supported CLI`], isUpdate: false };
    }

    const onProgress = options.onProgress;
    const isUpdate = this.isInstalled(name);
    const previousVersion = isUpdate ? await this.getInstalledVersion(name) : undefined;

    try {
      onProgress?.({ phase: 'checking', progress: 5, message: 'Fetching release information...' });
      log(`Starting installation of ${info.displayName}`);

      const release = await this.fetchLatestRelease(info.githubRepo);
      if (!release) {
        return { success: false, cli: name, version: 'unknown', path: '', error: 'Failed to fetch release information', logs, previousVersion, isUpdate };
      }

      const version = options.version || release.version;
      log(`Target version: ${version}`);

      const asset = this.getPlatformAsset(release.assets, info.binaryName);
      if (!asset) {
        return { success: false, cli: name, version, path: '', error: `No compatible binary for ${platform()}-${arch()}`, logs, previousVersion, isUpdate };
      }

      log(`Selected asset: ${asset.name} (${(asset.size / 1024 / 1024).toFixed(2)} MB)`);

      const tempDir = join(homedir(), '.mroute', 'tmp');
      if (!existsSync(tempDir)) mkdirSync(tempDir, { recursive: true });
      const downloadPath = join(tempDir, asset.name);

      const downloadResult = await this.downloadWithProgress(asset.url, downloadPath, onProgress, asset.checksum, asset.checksumAlgorithm);
      if (!downloadResult.success) {
        return { success: false, cli: name, version, path: '', error: downloadResult.error || 'Download failed', logs, previousVersion, isUpdate };
      }

      log('Download completed successfully');
      onProgress?.({ phase: 'installing', progress: 80, message: 'Extracting and installing...' });

      const binaryName = platform() === 'win32' ? `${info.binaryName}.exe` : info.binaryName;

      if (asset.name.endsWith('.zip') || asset.name.endsWith('.tar.gz') || asset.name.endsWith('.tgz') || asset.name.endsWith('.tar')) {
        const extractResult = await this.extractArchive(downloadPath, tempDir, info.binaryName);
        if (!extractResult.success) {
          return { success: false, cli: name, version, path: '', error: extractResult.error || 'Extraction failed', logs, previousVersion, isUpdate };
        }
        if (extractResult.extractedPath && extractResult.extractedPath !== tempDir) {
          const targetPath = join(this.binDir, binaryName);
          renameSync(extractResult.extractedPath, targetPath);
          chmodSync(targetPath, 0o755);
        }
        try { unlinkSync(downloadPath); } catch { /* ignore */ }
      } else {
        const finalPath = join(this.binDir, binaryName);
        renameSync(downloadPath, finalPath);
        chmodSync(finalPath, 0o755);
      }

      onProgress?.({ phase: 'verifying', progress: 95, message: 'Verifying installation...' });
      const installedVersion = await this.getInstalledVersion(name);
      if (!installedVersion) {
        return { success: false, cli: name, version, path: join(this.binDir, binaryName), error: 'Installation verification failed', logs, previousVersion, isUpdate };
      }

      log(`Installation verified: version ${installedVersion}`);
      this.saveBinaryMetadata(name, { version: installedVersion, path: join(this.binDir, binaryName), installedAt: new Date().toISOString(), source: asset.url });

      onProgress?.({ phase: 'complete', progress: 100, message: `Successfully installed ${info.displayName} v${installedVersion}` });
      this.emit('installed', { cli: name, version: installedVersion, path: join(this.binDir, binaryName) });

      return { success: true, cli: name, version: installedVersion, path: join(this.binDir, binaryName), logs, previousVersion, isUpdate };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      log(`Error: ${errorMsg}`);
      onProgress?.({ phase: 'error', progress: 0, message: `Installation failed: ${errorMsg}` });
      return { success: false, cli: name, version: options.version || 'unknown', path: '', error: errorMsg, logs, previousVersion, isUpdate };
    }
  }

  async uninstall(name: string): Promise<{ success: boolean; error?: string }> {
    try {
      const binaryPath = this.getBinaryPath(name);
      if (existsSync(binaryPath)) unlinkSync(binaryPath);
      const metadataPath = join(this.configDir, `${name}-metadata.json`);
      if (existsSync(metadataPath)) unlinkSync(metadataPath);
      this.cache.delete(name);
      this.emit('uninstalled', { cli: name });
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  isInstalled(name: string): boolean {
    return existsSync(this.getBinaryPath(name));
  }

  async getInstalledVersion(name: string): Promise<string | undefined> {
    const info = CLI_BINARY_REGISTRY[name];
    if (!info) return undefined;
    const binaryPath = this.getBinaryPath(name);
    if (!existsSync(binaryPath)) return undefined;

    try {
      const { stdout } = await execAsync(`"${binaryPath}" ${info.versionFlag}`, { timeout: 10000 });
      return this.parseVersion(stdout);
    } catch {
      for (const cmd of [`"${binaryPath}" -v`, `"${binaryPath}" -V`, `"${binaryPath}" version`]) {
        try {
          const { stdout } = await execAsync(cmd, { timeout: 10000 });
          return this.parseVersion(stdout);
        } catch { /* continue */ }
      }
      return undefined;
    }
  }

  private parseVersion(output: string): string {
    for (const pattern of [/v?(\d+\.\d+\.\d+(?:[-+.\w]+)?)/i, /version[:\s]+v?(\d+\.\d+\.\d+)/i]) {
      const match = output.match(pattern);
      if (match?.[1]) return match[1];
    }
    return output.trim().split('\n')[0]?.slice(0, 50) || 'unknown';
  }

  async getStatus(name: string, checkForUpdates = true): Promise<BinaryStatus> {
    const info = CLI_BINARY_REGISTRY[name];
    if (!info) {
      return { name, installed: false, updateAvailable: false, healthy: false, issues: ['Unknown CLI'] };
    }

    const installed = this.isInstalled(name);
    const version = installed ? await this.getInstalledVersion(name) : undefined;
    const path = installed ? this.getBinaryPath(name) : undefined;
    let latestVersion: string | undefined;
    let updateAvailable = false;

    if (checkForUpdates && installed) {
      const release = await this.fetchLatestRelease(info.githubRepo);
      if (release) {
        latestVersion = release.version;
        updateAvailable = version ? this.compareVersions(release.version, version) > 0 : false;
      }
    }

    const status: BinaryStatus = { name, installed, version, latestVersion, path, updateAvailable, healthy: installed, lastChecked: new Date().toISOString() };
    const metadata = this.loadBinaryMetadata(name);
    if (metadata) status.installDate = metadata.installedAt;
    this.cache.set(name, status);
    return status;
  }

  async getAllStatuses(checkForUpdates = true): Promise<BinaryStatus[]> {
    return Promise.all(Object.keys(CLI_BINARY_REGISTRY).map(name => this.getStatus(name, checkForUpdates)));
  }

  async healthCheck(name: string): Promise<HealthCheckResult> {
    const info = CLI_BINARY_REGISTRY[name];
    const issues: string[] = [];
    const recommendations: string[] = [];

    if (!info) {
      return { name, healthy: false, binaryWorks: false, issues: ['Unknown CLI'], recommendations: ['Check CLI name'], timestamp: new Date().toISOString() };
    }

    const binaryPath = this.getBinaryPath(name);
    const installed = existsSync(binaryPath);

    if (!installed) {
      issues.push(`${info.displayName} is not installed`);
      recommendations.push(`Install ${info.displayName}`);
      return { name, healthy: false, binaryWorks: false, issues, recommendations, timestamp: new Date().toISOString() };
    }

    let version: string | undefined;
    let binaryWorks = false;
    try {
      version = await this.getInstalledVersion(name);
      binaryWorks = true;
    } catch (error) {
      issues.push(`Version check failed: ${error instanceof Error ? error.message : String(error)}`);
      recommendations.push(`Try reinstalling ${info.displayName}`);
    }

    if (version && info.minVersion && this.compareVersions(version, info.minVersion) < 0) {
      issues.push(`Version ${version} is below minimum ${info.minVersion}`);
      recommendations.push(`Update ${info.displayName}`);
    }

    let connectivityTest: boolean | undefined;
    if (info.name !== 'ollama') {
      try {
        await execAsync(`"${binaryPath}" --help`, { timeout: 10000 });
        connectivityTest = true;
      } catch {
        connectivityTest = false;
      }
    }

    let apiKeyValid: boolean | undefined;
    if (info.envVar) {
      const apiKey = process.env[info.envVar];
      if (!apiKey) {
        issues.push(`Environment variable ${info.envVar} is not set`);
        recommendations.push(`Set ${info.envVar}`);
        apiKeyValid = false;
      } else {
        apiKeyValid = apiKey.length > 10;
      }
    }

    const status = await this.getStatus(name, true);
    if (status.updateAvailable) {
      issues.push(`Update available: ${status.version} -> ${status.latestVersion}`);
      recommendations.push('Update to latest version');
    }

    const healthy = issues.length === 0 || (binaryWorks && issues.every(i => i.includes('update')));
    return { name, healthy, version, binaryWorks, connectivityTest, apiKeyValid, issues, recommendations, timestamp: new Date().toISOString() };
  }

  async healthCheckAll(): Promise<HealthCheckResult[]> {
    return Promise.all(Object.keys(CLI_BINARY_REGISTRY).map(name => this.healthCheck(name)));
  }

  async update(name: string, onProgress?: (progress: BinaryProgress) => void): Promise<BinaryInstallResult> {
    const status = await this.getStatus(name, true);
    if (!status.installed) {
      return { success: false, cli: name, version: 'unknown', path: '', error: `${name} is not installed`, logs: [], isUpdate: false };
    }
    if (!status.updateAvailable) {
      return { success: true, cli: name, version: status.version || 'unknown', path: status.path || '', isUpdate: false, logs: [`${name} is up to date (${status.version})`] };
    }
    await this.uninstall(name);
    return this.install(name, { onProgress });
  }

  async updateAll(onProgress?: (cli: string, progress: BinaryProgress) => void): Promise<BinaryInstallResult[]> {
    const statuses = await this.getAllStatuses(true);
    const toUpdate = statuses.filter(s => s.updateAvailable);
    const results: BinaryInstallResult[] = [];
    for (const status of toUpdate) {
      results.push(await this.update(status.name, (progress) => onProgress?.(status.name, progress)));
    }
    return results;
  }

  registerCustomCLI(info: CLIBinaryInfo): void {
    CLI_BINARY_REGISTRY[info.name] = info;
    this.saveConfig(info.name);
  }

  private saveBinaryMetadata(name: string, metadata: { version: string; path: string; installedAt: string; source: string }): void {
    writeFileSync(join(this.configDir, `${name}-metadata.json`), JSON.stringify(metadata, null, 2));
  }

  private loadBinaryMetadata(name: string): { version: string; path: string; installedAt: string; source: string } | null {
    const path = join(this.configDir, `${name}-metadata.json`);
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf-8'));
    } catch {
      return null;
    }
  }

  private compareVersions(a: string, b: string): number {
    const parse = (v: string) => v.replace(/^v/, '').split(/[-+]/)[0].split('.').map(Number);
    const aParts = parse(a);
    const bParts = parse(b);
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      if ((aParts[i] || 0) > (bParts[i] || 0)) return 1;
      if ((aParts[i] || 0) < (bParts[i] || 0)) return -1;
    }
    return 0;
  }

  getSupportedCLIs(): CLIBinaryInfo[] {
    return Object.values(CLI_BINARY_REGISTRY);
  }

  getInstallDir(): string {
    return this.binDir;
  }
}

let globalManager: CLIBinaryManager | null = null;

export function getCLIBinaryManager(): CLIBinaryManager {
  if (!globalManager) globalManager = new CLIBinaryManager();
  return globalManager;
}

export function resetCLIBinaryManager(): void {
  globalManager = null;
}
