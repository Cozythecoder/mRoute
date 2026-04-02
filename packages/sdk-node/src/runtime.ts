import { exec as execCallback } from "node:child_process";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { access, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";

import {
  type LLMProvider,
  type LLMMessage,
  type LLMTool,
  type LLMRequest,
  type LLMResponse,
  type LLMStreamEvent,
  type LLMProviderConfig,
  type ProviderManagerConfig,
  type ModelInfo,
  ProviderManager,
  createProviderManagerFromEnv,
} from "@mroute/core";

// Legacy type aliases for backward compatibility
/** @deprecated Use LLMProvider instead */
export type ProviderId = LLMProvider;

/** @deprecated Use ModelInfo instead */
export type NormalizedModel = ModelInfo;

// Legacy config types (defined locally since they don't exist in core)
export interface MRoutePermissionRule {
  id: string;
  type: "allow" | "deny" | "ask";
  name: string;
  description?: string;
  enabled: boolean;
  priority: number;
  effect?: "allow" | "deny" | "ask";
  target?: string;
  pattern?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MRouteAgentConfig {
  id: string;
  name: string;
  description?: string;
  provider?: string;
  model?: string;
  systemPrompt?: string;
  enabled?: boolean;
  tools?: string[];
  [key: string]: unknown;
}

export interface MRouteCommandConfig {
  id: string;
  name: string;
  description?: string;
  command: string;
  args?: string[];
  cwd?: string;
  enabled?: boolean;
  [key: string]: unknown;
}

export interface MRouteSecurityConfig {
  mode?: "standard" | "secure";
  policyFile?: string;
  policy?: {
    allowedHosts: string[];
    allowedPaths: string[];
    blockedShellPatterns: string[];
    allowedShellCommands: string[];
  };
}

export interface MRouteConfig {
  version?: number;
  defaultProvider?: string;
  defaultModel?: string;
  agents?: MRouteAgentConfig[];
  commands?: MRouteCommandConfig[];
  permissions?: MRoutePermissionRule[];
  security?: MRouteSecurityConfig;
  plugins?: Array<{
    id: string;
    path?: string;
    package?: string;
    enabled?: boolean;
  }>;
  channels?: Array<{
    id: string;
    type: string;
    label?: string;
    endpoint?: string;
    enabled?: boolean;
  }>;
  nodes?: Array<{
    id: string;
    label?: string;
    transport?: string;
    capabilities?: string[];
    enabled?: boolean;
  }>;
  [key: string]: unknown;
}

// Legacy config functions
export function getDefaultConfigPath(cwd?: string): string {
  if (cwd) {
    return join(cwd, ".mroute", "config.json");
  }
  return join(process.env.HOME || process.env.USERPROFILE || ".", ".mroute", "config.json");
}

export function getDefaultStateRoot(): string {
  return join(process.env.HOME || process.env.USERPROFILE || ".", ".mroute");
}

export function createMRouteConfigTemplate(): MRouteConfig {
  return {
    version: 1,
    defaultProvider: "anthropic",
    defaultModel: "claude-3-5-sonnet-20241022",
    agents: [],
    commands: [],
    permissions: [],
    security: {
      mode: "standard",
      policy: {
        allowedHosts: [],
        allowedPaths: [],
        blockedShellPatterns: ["rm -rf", "sudo"],
        allowedShellCommands: []
      }
    }
  };
}

export async function readMRouteConfig(path: string): Promise<MRouteConfig> {
  try {
    const content = await readFile(path, "utf8");
    return JSON.parse(content) as MRouteConfig;
  } catch {
    return createMRouteConfigTemplate();
  }
}

export async function writeMRouteConfig(path: string, config: MRouteConfig): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(config, null, 2) + "\n", "utf8");
}

// Provider catalog entry (legacy)
export interface ProviderCatalogEntry {
  id: string;
  name: string;
  description?: string;
  provider: string;
  models: string[];
  enabled: boolean;
}

export interface RuntimeChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | Array<Record<string, unknown>>;
  name?: string;
  tool_call_id?: string;
}

export interface RuntimeChatRequest {
  messages: RuntimeChatMessage[];
  model?: string;
  provider?: ProviderId;
  modality?: "text" | "vision";
  tools?: boolean;
  minContext?: number;
  stream?: boolean;
  [key: string]: unknown;
}

export interface RuntimeChatResponse {
  id: string;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: unknown;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  [key: string]: unknown;
}

export interface RuntimeOperations {
  chat(request: RuntimeChatRequest): Promise<RuntimeChatResponse>;
  pickModel(options?: {
    provider?: ProviderId;
    modality?: "text" | "vision";
    tools?: boolean;
    minContext?: number;
  }): Promise<NormalizedModel | undefined>;
  listProviders(options?: { refresh?: boolean; executableOnly?: boolean }): Promise<ProviderCatalogEntry[]>;
}

export type ApprovalEffect = "allow" | "ask" | "deny";
export type ApprovalKind = "network" | "filesystem" | "shell" | "plugin" | "channel" | "node";

export interface ApprovalRecord {
  id: string;
  sessionId?: string;
  kind: ApprovalKind;
  status: "pending" | "approved" | "denied";
  effect: ApprovalEffect;
  target: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionMessageRecord {
  id: string;
  role: RuntimeChatMessage["role"];
  content: RuntimeChatMessage["content"];
  createdAt: string;
  meta?: Record<string, unknown>;
}

export interface SessionEventRecord {
  id: string;
  type: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

export interface SessionRecord {
  id: string;
  title: string;
  agentId: string;
  status: "idle" | "running" | "blocked" | "error";
  provider?: ProviderId;
  model?: string;
  createdAt: string;
  updatedAt: string;
  messages: SessionMessageRecord[];
  events: SessionEventRecord[];
  attachments: string[];
}

export interface PluginManifest {
  name: string;
  version: string;
  description?: string;
  tools?: string[];
  commands?: string[];
  channels?: string[];
  nodes?: string[];
  panels?: string[];
}

export interface PluginRecord {
  id: string;
  source: string;
  sourceType: "path" | "package";
  enabled: boolean;
  installedAt: string;
  manifest?: PluginManifest;
  error?: string;
}

export interface ChannelRecord {
  id: string;
  type: string;
  label: string;
  status: "connected" | "paused";
  createdAt: string;
  updatedAt: string;
  metadata?: Record<string, unknown>;
}

export interface NodeRecord {
  id: string;
  label: string;
  transport: string;
  status: "paired" | "online" | "offline";
  pairCode: string;
  capabilities: string[];
  createdAt: string;
  updatedAt: string;
}

export interface MediaRecord {
  id: string;
  sessionId?: string;
  kind: "attachment" | "transcript" | "speech";
  name: string;
  contentType: string;
  text?: string;
  createdAt: string;
}

export interface CredentialRecord {
  provider: string;
  apiKey: string;
  baseUrl?: string;
  updatedAt: string;
}

export interface ShellCommandResult {
  command: string;
  cwd: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface RuntimeRegistry {
  version: 1;
  approvals: ApprovalRecord[];
  plugins: PluginRecord[];
  channels: ChannelRecord[];
  nodes: NodeRecord[];
}

export interface BootstrapOptions {
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  configPath?: string;
}

export interface BootstrapResult {
  configPath: string;
  stateRoot: string;
  provider?: string;
  authStored: boolean;
  sessionApiUrl: string;
}

export interface MRouteRuntimeOptions {
  config?: MRouteConfig;
  configPath?: string;
  cwd?: string;
  stateRoot?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeLabel(value: string): string {
  return value
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (segment) => segment.toUpperCase());
}

function defaultRegistry(): RuntimeRegistry {
  return {
    version: 1,
    approvals: [],
    plugins: [],
    channels: [],
    nodes: []
  };
}

const exec = promisify(execCallback);
const LOCK_WAIT_MS = 25;
const LOCK_TIMEOUT_MS = 5_000;
const LOCK_STALE_MS = 15_000;

function uniqueStrings(values: Iterable<string | undefined>): string[] {
  return [...new Set([...values].filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
}

function defaultPolicy(
  cwd: string,
  stateRoot?: string,
  configPath?: string
): NonNullable<MRouteSecurityConfig["policy"]> {
  return {
    allowedHosts: ["openrouter.ai", "models.dev"],
    allowedPaths: uniqueStrings([cwd, stateRoot, configPath ? dirname(configPath) : undefined]),
    blockedShellPatterns: ["rm -rf", "sudo", "mkfs", "dd if="],
    allowedShellCommands: []
  };
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const content = await readFile(filePath, "utf8");
    return JSON.parse(content) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath: string, payload: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await rename(tempPath, filePath);
}

async function readSecurityPolicyFile(
  filePath: string,
  cwd: string,
  fallback?: NonNullable<MRouteSecurityConfig["policy"]>
): Promise<NonNullable<MRouteSecurityConfig["policy"]>> {
  return readJsonFile(filePath, fallback ?? defaultPolicy(cwd));
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function loadPluginManifest(sourcePath: string): Promise<PluginManifest> {
  const manifestPath = resolve(sourcePath, "mroute.plugin.json");
  const manifest = await readJsonFile<PluginManifest | undefined>(manifestPath, undefined);

  if (!manifest || typeof manifest.name !== "string" || typeof manifest.version !== "string") {
    throw new Error(`Missing or invalid plugin manifest at ${manifestPath}`);
  }

  return manifest;
}

function createSessionTitle(agent: MRouteAgentConfig): string {
  return `${agent.name} Session`;
}

export class MRouteRuntime {
  private readonly emitter = new EventEmitter();
  private readonly configPath: string;
  private readonly cwd: string;
  private readonly stateRoot: string;
  private readonly sessionsRoot: string;
  private readonly registryPath: string;
  private readonly credentialsPath: string;
  private readonly mediaRoot: string;
  private readonly securityPolicyPath: string;
  private loadedConfig: MRouteConfig | undefined;

  public constructor(
    private readonly operations: RuntimeOperations,
    options: MRouteRuntimeOptions = {}
  ) {
    this.cwd = options.cwd ?? process.cwd();
    this.configPath = options.configPath ?? getDefaultConfigPath(this.cwd);
    this.stateRoot = options.stateRoot ?? process.env.MROUTE_STATE_DIR ?? getDefaultStateRoot();
    this.sessionsRoot = join(this.stateRoot, "sessions");
    this.registryPath = join(this.stateRoot, "registry.json");
    this.credentialsPath = join(this.stateRoot, "credentials.json");
    this.mediaRoot = join(this.stateRoot, "media");
    this.securityPolicyPath = join(this.stateRoot, "security-policy.json");
    this.loadedConfig = options.config;
    this.emitter.setMaxListeners(100);
  }

  public getPaths(): {
    configPath: string;
    stateRoot: string;
    sessionsRoot: string;
    registryPath: string;
    credentialsPath: string;
    mediaRoot: string;
    securityPolicyPath: string;
  } {
    return {
      configPath: this.configPath,
      stateRoot: this.stateRoot,
      sessionsRoot: this.sessionsRoot,
      registryPath: this.registryPath,
      credentialsPath: this.credentialsPath,
      mediaRoot: this.mediaRoot,
      securityPolicyPath: this.securityPolicyPath
    };
  }

  public async bootstrap(options: BootstrapOptions = {}): Promise<BootstrapResult> {
    const config = (await this.readConfig()) ?? createMRouteConfigTemplate();

    if (!(await exists(this.configPath))) {
      await writeMRouteConfig(this.configPath, config);
    }

    if (options.provider && options.apiKey) {
      await this.connectAuth(options.provider, options.apiKey, options.baseUrl);
    }

    await this.ensureFilesystem();
    await this.secureOnboard();

    const apiServer = (config as Record<string, unknown>).server as { api?: { host?: string; port?: number } } | undefined;
    const sessionApiUrl = `http://${apiServer?.api?.host ?? "127.0.0.1"}:${apiServer?.api?.port ?? 8787}`;

    return {
      configPath: this.configPath,
      stateRoot: this.stateRoot,
      ...(options.provider ? { provider: options.provider } : {}),
      authStored: Boolean(options.provider && options.apiKey),
      sessionApiUrl
    };
  }

  public async readConfig(): Promise<MRouteConfig> {
    if (this.loadedConfig) {
      return this.loadedConfig;
    }

    this.loadedConfig = (await readMRouteConfig(this.configPath)) ?? createMRouteConfigTemplate();
    return this.loadedConfig;
  }

  public async writeConfig(config: MRouteConfig): Promise<void> {
    this.loadedConfig = config;
    await this.ensureFilesystemPathAllowed(this.configPath, undefined, "mRoute runtime config");
    await writeMRouteConfig(this.configPath, config);
  }

  public async ensureFilesystem(): Promise<void> {
    await Promise.all([
      mkdir(this.stateRoot, { recursive: true }),
      mkdir(this.sessionsRoot, { recursive: true }),
      mkdir(this.mediaRoot, { recursive: true })
    ]);
  }

  private async readRegistry(): Promise<RuntimeRegistry> {
    await this.ensureFilesystem();
    return readJsonFile(this.registryPath, defaultRegistry());
  }

  private async writeRegistry(registry: RuntimeRegistry): Promise<void> {
    await writeJsonFile(this.registryPath, registry);
  }

  private async withFileLock<T>(lockPath: string, action: () => Promise<T>): Promise<T> {
    await mkdir(dirname(lockPath), { recursive: true });
    const startedAt = Date.now();

    while (true) {
      try {
        await mkdir(lockPath);
        break;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException | undefined)?.code;

        if (code !== "EEXIST") {
          throw error;
        }

        if (Date.now() - startedAt > LOCK_TIMEOUT_MS) {
          throw new Error(`Timed out waiting for lock "${lockPath}".`);
        }

        try {
          const details = await stat(lockPath);

          if (Date.now() - details.mtimeMs > LOCK_STALE_MS) {
            await rm(lockPath, { recursive: true, force: true });
            continue;
          }
        } catch {
          continue;
        }

        await sleep(LOCK_WAIT_MS);
      }
    }

    try {
      return await action();
    } finally {
      await rm(lockPath, { recursive: true, force: true });
    }
  }

  private async mutateRegistry<T>(mutate: (registry: RuntimeRegistry) => Promise<T> | T): Promise<T> {
    return this.withFileLock(`${this.registryPath}.lock`, async () => {
      const registry = await this.readRegistry();
      const result = await mutate(registry);
      await this.writeRegistry(registry);
      return result;
    });
  }

  private getEssentialAllowedPaths(): string[] {
    return uniqueStrings([this.cwd, dirname(this.configPath), this.stateRoot]);
  }

  private async normalizePolicyPath(targetPath: string): Promise<string> {
    const resolvedPath = resolve(targetPath);

    try {
      return await realpath(resolvedPath);
    } catch {
      const parentPath = dirname(resolvedPath);

      if (parentPath === resolvedPath) {
        return resolvedPath;
      }

      const normalizedParent = await this.normalizePolicyPath(parentPath);
      return join(normalizedParent, basename(resolvedPath));
    }
  }

  private async readEffectiveSecurityPolicy(): Promise<{
    allowedHosts: string[];
    allowedPaths: string[];
    blockedShellPatterns: string[];
    allowedShellCommands: string[];
  }> {
    const config = await this.readConfig();
    const fallback = defaultPolicy(this.cwd, this.stateRoot, this.configPath);
    const policy = await readSecurityPolicyFile(this.securityPolicyPath, this.cwd, config.security?.policy ?? fallback);

    return {
      allowedHosts: uniqueStrings(policy.allowedHosts ?? fallback.allowedHosts ?? []),
      allowedPaths: uniqueStrings([...(policy.allowedPaths ?? fallback.allowedPaths ?? []), ...this.getEssentialAllowedPaths()]),
      blockedShellPatterns: uniqueStrings(policy.blockedShellPatterns ?? fallback.blockedShellPatterns ?? []),
      allowedShellCommands: uniqueStrings(policy.allowedShellCommands ?? [])
    };
  }

  private async persistSecurityPolicy(
    update: (
      policy: NonNullable<MRouteSecurityConfig["policy"]>
    ) => NonNullable<MRouteSecurityConfig["policy"]>
  ): Promise<void> {
    const config = await this.readConfig();
    const fallback = defaultPolicy(this.cwd, this.stateRoot, this.configPath);
    const current = await readSecurityPolicyFile(this.securityPolicyPath, this.cwd, config.security?.policy ?? fallback);
    const next = update(current);
    await writeJsonFile(this.securityPolicyPath, next);
  }

  private async isPathAllowed(targetPath: string, allowedRoots: string[]): Promise<boolean> {
    const normalizedTarget = await this.normalizePolicyPath(targetPath);

    for (const root of allowedRoots) {
      const normalizedRoot = await this.normalizePolicyPath(root);
      const delta = relative(normalizedRoot, normalizedTarget);

      if (delta === "" || (!delta.startsWith("..") && !isAbsolute(delta))) {
        return true;
      }
    }

    return false;
  }

  private async ensureFilesystemPathAllowed(
    targetPath: string,
    sessionId?: string,
    reasonLabel = "filesystem path"
  ): Promise<void> {
    const secure = await this.getSecureStatus();

    if (secure.mode !== "secure") {
      return;
    }

    const policy = await this.readEffectiveSecurityPolicy();
    const normalizedTarget = await this.normalizePolicyPath(targetPath);

    if (await this.isPathAllowed(normalizedTarget, policy.allowedPaths)) {
      return;
    }

    const approval = await this.createApproval({
      ...(sessionId ? { sessionId } : {}),
      kind: "filesystem",
      target: normalizedTarget,
      reason: `Secure mode blocked access to ${reasonLabel} "${normalizedTarget}" until it is approved or added to the policy.`
    });

    throw new Error(`Approval required for filesystem path "${normalizedTarget}" (approval ${approval.id}).`);
  }

  private async ensureShellCommandAllowed(command: string, sessionId?: string): Promise<string> {
    const secure = await this.getSecureStatus();
    const normalizedCommand = command.trim().replace(/\s+/g, " ");

    if (secure.mode !== "secure") {
      return normalizedCommand;
    }

    const policy = await this.readEffectiveSecurityPolicy();

    if (policy.blockedShellPatterns.some((pattern) => normalizedCommand.toLowerCase().includes(pattern.toLowerCase()))) {
      throw new Error(`Secure mode denied shell command "${normalizedCommand}" because it matched a blocked shell pattern.`);
    }

    if (policy.allowedShellCommands.includes(normalizedCommand)) {
      return normalizedCommand;
    }

    const approval = await this.createApproval({
      ...(sessionId ? { sessionId } : {}),
      kind: "shell",
      target: normalizedCommand,
      reason: `Secure mode blocked shell command "${normalizedCommand}" until it is approved or added to the policy.`
    });

    throw new Error(`Approval required for shell command "${normalizedCommand}" (approval ${approval.id}).`);
  }

  private async sessionPath(sessionId: string): Promise<string> {
    await this.ensureFilesystem();
    return join(this.sessionsRoot, `${sessionId}.json`);
  }

  private emitSessionEvent(sessionId: string, event: SessionEventRecord): void {
    this.emitter.emit(`session:${sessionId}`, event);
  }

  public subscribeToSession(
    sessionId: string,
    listener: (event: SessionEventRecord) => void
  ): () => void {
    const key = `session:${sessionId}`;
    this.emitter.on(key, listener);
    return () => {
      this.emitter.off(key, listener);
    };
  }

  public async listAgents(): Promise<MRouteAgentConfig[]> {
    const config = await this.readConfig();
    return config.agents && config.agents.length > 0 ? config.agents : createMRouteConfigTemplate().agents ?? [];
  }

  public async listCommands(): Promise<MRouteCommandConfig[]> {
    const config = await this.readConfig();
    return config.commands && config.commands.length > 0 ? config.commands : createMRouteConfigTemplate().commands ?? [];
  }

  public async listPermissions(): Promise<MRoutePermissionRule[]> {
    const config = await this.readConfig();
    return config.permissions && config.permissions.length > 0
      ? config.permissions
      : createMRouteConfigTemplate().permissions ?? [];
  }

  public async createSession(
    options: {
      title?: string;
      agentId?: string;
      provider?: ProviderId;
      model?: string;
    } = {}
  ): Promise<SessionRecord> {
    const agents = await this.listAgents();
    const agent = agents.find((entry) => entry.id === options.agentId) ?? agents[0];

    if (!agent) {
      throw new Error("No agent configuration is available.");
    }

    const now = nowIso();
    const session: SessionRecord = {
      id: randomUUID(),
      title: options.title ?? createSessionTitle(agent),
      agentId: agent.id,
      status: "idle",
      ...(options.provider ? { provider: options.provider } : agent.provider ? { provider: agent.provider as ProviderId } : {}),
      ...(options.model ? { model: options.model } : agent.model ? { model: agent.model } : {}),
      createdAt: now,
      updatedAt: now,
      messages: [],
      events: [],
      attachments: []
    };

    await this.saveSession(session);
    await this.pushSessionEvent(session.id, "session.created", {
      title: session.title,
      agentId: session.agentId
    });
    return session;
  }

  private async saveSession(session: SessionRecord): Promise<void> {
    const filePath = await this.sessionPath(session.id);
    await this.ensureFilesystemPathAllowed(filePath, session.id, "session file");
    await writeJsonFile(filePath, session);
  }

  public async getSession(sessionId: string): Promise<SessionRecord | undefined> {
    const filePath = await this.sessionPath(sessionId);
    await this.ensureFilesystemPathAllowed(filePath, sessionId, "session file");
    return readJsonFile<SessionRecord | undefined>(filePath, undefined);
  }

  public async listSessions(): Promise<SessionRecord[]> {
    await this.ensureFilesystem();
    await this.ensureFilesystemPathAllowed(this.sessionsRoot, undefined, "session storage");
    const entries = await readdir(this.sessionsRoot, { withFileTypes: true });
    const files = entries.filter((entry) => entry.isFile() && extname(entry.name) === ".json");
    const sessions = await Promise.all(
      files.map(async (entry) =>
        readJsonFile<SessionRecord | undefined>(join(this.sessionsRoot, entry.name), undefined)
      )
    );

    return sessions
      .filter((entry): entry is SessionRecord => Boolean(entry))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  public async pushSessionEvent(
    sessionId: string,
    type: string,
    payload: Record<string, unknown>
  ): Promise<SessionEventRecord> {
    const session = await this.getSession(sessionId);

    if (!session) {
      throw new Error(`Session "${sessionId}" was not found.`);
    }

    const event: SessionEventRecord = {
      id: randomUUID(),
      type,
      createdAt: nowIso(),
      payload
    };
    session.events.push(event);
    session.updatedAt = event.createdAt;
    await this.saveSession(session);
    this.emitSessionEvent(sessionId, event);
    return event;
  }

  public async listApprovals(filters: { sessionId?: string; status?: ApprovalRecord["status"] } = {}): Promise<ApprovalRecord[]> {
    const registry = await this.readRegistry();
    return registry.approvals.filter((approval) => {
      if (filters.sessionId && approval.sessionId !== filters.sessionId) {
        return false;
      }

      if (filters.status && approval.status !== filters.status) {
        return false;
      }

      return true;
    });
  }

  public async createApproval(input: {
    sessionId?: string;
    kind: ApprovalKind;
    effect?: ApprovalEffect;
    target: string;
    reason: string;
  }): Promise<ApprovalRecord> {
    const approval = await this.mutateRegistry((registry) => {
      const record: ApprovalRecord = {
        id: randomUUID(),
        kind: input.kind,
        status: "pending",
        effect: input.effect ?? "ask",
        target: input.target,
        reason: input.reason,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        ...(input.sessionId ? { sessionId: input.sessionId } : {})
      };

      registry.approvals.push(record);
      return record;
    });

    if (input.sessionId) {
      await this.pushSessionEvent(input.sessionId, "approval.created", {
        approvalId: approval.id,
        kind: approval.kind,
        target: approval.target
      });
    }

    return approval;
  }

  public async resolveApproval(id: string, status: "approved" | "denied"): Promise<ApprovalRecord> {
    const approval = await this.mutateRegistry((registry) => {
      const record = registry.approvals.find((entry) => entry.id === id);

      if (!record) {
        throw new Error(`Approval "${id}" was not found.`);
      }

      record.status = status;
      record.updatedAt = nowIso();
      return { ...record };
    });

    if (status === "approved") {
      await this.persistSecurityPolicy((policy) => {
        if (approval.kind === "network") {
          return {
            ...policy,
            allowedHosts: uniqueStrings([...(policy.allowedHosts ?? []), approval.target]).sort()
          };
        }

        if (approval.kind === "filesystem") {
          return {
            ...policy,
            allowedPaths: uniqueStrings([...(policy.allowedPaths ?? []), approval.target]).sort()
          };
        }

        if (approval.kind === "shell") {
          return {
            ...policy,
            allowedShellCommands: uniqueStrings([...(policy.allowedShellCommands ?? []), approval.target]).sort()
          };
        }

        return policy;
      });
    }

    if (approval.sessionId) {
      await this.pushSessionEvent(approval.sessionId, "approval.resolved", {
        approvalId: approval.id,
        status
      });
    }

    return approval;
  }

  public async ensureOutboundHostAllowed(host: string, sessionId?: string): Promise<void> {
    const secure = await this.getSecureStatus();

    if (secure.mode !== "secure") {
      return;
    }

    if (secure.allowedHosts.includes(host)) {
      return;
    }

    const approval = await this.createApproval({
      ...(sessionId ? { sessionId } : {}),
      kind: "network",
      target: host,
      reason: `Secure mode blocked outbound access to ${host} until it is approved or added to the policy.`
    });

    throw new Error(`Approval required for outbound host "${host}" (approval ${approval.id}).`);
  }

  public async sendSessionMessage(
    sessionId: string,
    input: {
      content: string;
      model?: string;
      provider?: ProviderId;
      modality?: "text" | "vision";
      tools?: boolean;
      minContext?: number;
      attachments?: string[];
    }
  ): Promise<{
    session: SessionRecord;
    response: RuntimeChatResponse;
  }> {
    const session = await this.getSession(sessionId);

    if (!session) {
      throw new Error(`Session "${sessionId}" was not found.`);
    }

    const userMessage: SessionMessageRecord = {
      id: randomUUID(),
      role: "user",
      content: input.content,
      createdAt: nowIso()
    };
    session.messages.push(userMessage);
    session.status = "running";
    session.updatedAt = userMessage.createdAt;

    if (input.attachments) {
      session.attachments.push(...input.attachments);
    }

    await this.saveSession(session);
    await this.pushSessionEvent(sessionId, "message.user", {
      messageId: userMessage.id,
      content: input.content
    });

    try {
      const response = await this.operations.chat({
        messages: session.messages.map((message) => ({
          role: message.role,
          content: message.content
        })),
        ...(input.model ? { model: input.model } : session.model ? { model: session.model } : {}),
        ...(input.provider ? { provider: input.provider } : session.provider ? { provider: session.provider } : {}),
        ...(input.modality ? { modality: input.modality } : {}),
        ...(typeof input.tools === "boolean" ? { tools: input.tools } : {}),
        ...(typeof input.minContext === "number" ? { minContext: input.minContext } : {})
      });

      const assistantContent = response.choices[0]?.message.content;
      const assistantMessage: SessionMessageRecord = {
        id: randomUUID(),
        role: "assistant",
        content:
          typeof assistantContent === "string"
            ? assistantContent
            : JSON.stringify(assistantContent ?? "", null, 2),
        createdAt: nowIso()
      };

      session.messages.push(assistantMessage);
      session.status = "idle";
      session.updatedAt = assistantMessage.createdAt;
      await this.saveSession(session);
      await this.pushSessionEvent(sessionId, "message.assistant", {
        messageId: assistantMessage.id,
        model: response.model
      });

      return {
        session,
        response
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      session.status = "error";
      session.updatedAt = nowIso();
      await this.saveSession(session);
      await this.pushSessionEvent(sessionId, "message.error", {
        error: message
      });
      throw error;
    }
  }

  public async connectAuth(provider: string, apiKey: string, baseUrl?: string): Promise<CredentialRecord> {
    await this.ensureFilesystem();
    await this.ensureFilesystemPathAllowed(this.credentialsPath, undefined, "credential store");
    const credentials = await readJsonFile<Record<string, CredentialRecord>>(this.credentialsPath, {});
    const record: CredentialRecord = {
      provider,
      apiKey,
      ...(baseUrl ? { baseUrl } : {}),
      updatedAt: nowIso()
    };
    credentials[provider] = record;
    await writeJsonFile(this.credentialsPath, credentials);
    return record;
  }

  public async listAuth(): Promise<Array<Omit<CredentialRecord, "apiKey"> & { hasApiKey: boolean }>> {
    await this.ensureFilesystemPathAllowed(this.credentialsPath, undefined, "credential store");
    const credentials = await readJsonFile<Record<string, CredentialRecord>>(this.credentialsPath, {});
    return Object.values(credentials).map((credential) => ({
      provider: credential.provider,
      ...(credential.baseUrl ? { baseUrl: credential.baseUrl } : {}),
      updatedAt: credential.updatedAt,
      hasApiKey: Boolean(credential.apiKey)
    }));
  }

  public async getCredential(provider: string): Promise<CredentialRecord | undefined> {
    await this.ensureFilesystemPathAllowed(this.credentialsPath, undefined, "credential store");
    const credentials = await readJsonFile<Record<string, CredentialRecord>>(this.credentialsPath, {});
    return credentials[provider];
  }

  public async logoutProvider(provider: string): Promise<boolean> {
    await this.ensureFilesystemPathAllowed(this.credentialsPath, undefined, "credential store");
    const credentials = await readJsonFile<Record<string, CredentialRecord>>(this.credentialsPath, {});

    if (!credentials[provider]) {
      return false;
    }

    delete credentials[provider];
    await writeJsonFile(this.credentialsPath, credentials);
    return true;
  }

  public async listPlugins(): Promise<PluginRecord[]> {
    const config = await this.readConfig();
    const registry = await this.readRegistry();
    const configured = await Promise.all(
      (config.plugins ?? []).map(async (entry) => {
        try {
          if (entry.path) {
            await this.ensureFilesystemPathAllowed(resolve(this.cwd, entry.path), undefined, "plugin path");
            return {
              id: entry.id,
              source: resolve(this.cwd, entry.path),
              sourceType: "path" as const,
              enabled: entry.enabled !== false,
              installedAt: nowIso(),
              manifest: await loadPluginManifest(resolve(this.cwd, entry.path))
            };
          }

          return {
            id: entry.id,
            source: entry.package ?? entry.id,
            sourceType: "package" as const,
            enabled: entry.enabled !== false,
            installedAt: nowIso()
          };
        } catch (error) {
          return {
            id: entry.id,
            source: entry.path ?? entry.package ?? entry.id,
            sourceType: entry.path ? ("path" as const) : ("package" as const),
            enabled: entry.enabled !== false,
            installedAt: nowIso(),
            error: error instanceof Error ? error.message : String(error)
          };
        }
      })
    );

    const merged = new Map<string, PluginRecord>();

    for (const plugin of [...configured, ...registry.plugins]) {
      merged.set(plugin.id, plugin);
    }

    return [...merged.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  public async installPlugin(source: string): Promise<PluginRecord> {
    const resolvedSource = isAbsolute(source) ? source : resolve(this.cwd, source);
    const isPathSource = await exists(resolvedSource);

    if (isPathSource) {
      await this.ensureFilesystemPathAllowed(resolvedSource, undefined, "plugin path");
    }

    return this.mutateRegistry(async (registry) => {
      const record: PluginRecord = {
        id: normalizeLabel(isPathSource ? resolvedSource.split("/").pop() ?? source : source).replace(/\s+/g, "-").toLowerCase(),
        source: isPathSource ? resolvedSource : source,
        sourceType: isPathSource ? "path" : "package",
        enabled: true,
        installedAt: nowIso()
      };

      if (isPathSource) {
        record.manifest = await loadPluginManifest(resolvedSource);
        record.id = record.manifest.name;
      }

      registry.plugins = [...registry.plugins.filter((entry) => entry.id !== record.id), record];
      return record;
    });
  }

  public async listChannels(): Promise<ChannelRecord[]> {
    const config = await this.readConfig();
    const registry = await this.readRegistry();
    const configured = (config.channels ?? []).map<ChannelRecord>((entry) => ({
      id: entry.id,
      type: entry.type,
      label: entry.label ?? normalizeLabel(entry.id),
      status: entry.enabled === false ? "paused" : "connected",
      createdAt: nowIso(),
      updatedAt: nowIso(),
      ...(entry.endpoint ? { metadata: { endpoint: entry.endpoint } } : {})
    }));
    const merged = new Map<string, ChannelRecord>();

    for (const channel of [...configured, ...registry.channels]) {
      merged.set(channel.id, channel);
    }

    return [...merged.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  public async connectChannel(type: string, label?: string): Promise<ChannelRecord> {
    return this.mutateRegistry((registry) => {
      const channel: ChannelRecord = {
        id: `${type}-${randomUUID().slice(0, 8)}`,
        type,
        label: label ?? normalizeLabel(type),
        status: "connected",
        createdAt: nowIso(),
        updatedAt: nowIso()
      };

      registry.channels.push(channel);
      return channel;
    });
  }

  public async listNodes(): Promise<NodeRecord[]> {
    const config = await this.readConfig();
    const registry = await this.readRegistry();
    const configured = (config.nodes ?? []).map<NodeRecord>((entry) => ({
      id: entry.id,
      label: entry.label ?? normalizeLabel(entry.id),
      transport: entry.transport ?? "local",
      status: entry.enabled === false ? "offline" : "paired",
      pairCode: "static",
      capabilities: entry.capabilities ?? [],
      createdAt: nowIso(),
      updatedAt: nowIso()
    }));
    const merged = new Map<string, NodeRecord>();

    for (const node of [...configured, ...registry.nodes]) {
      merged.set(node.id, node);
    }

    return [...merged.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  public async pairNode(label: string, transport = "local"): Promise<NodeRecord> {
    return this.mutateRegistry((registry) => {
      const node: NodeRecord = {
        id: `${transport}-${randomUUID().slice(0, 8)}`,
        label,
        transport,
        status: "paired",
        pairCode: randomUUID().slice(0, 6).toUpperCase(),
        capabilities: ["chat", "attachments", "voice"],
        createdAt: nowIso(),
        updatedAt: nowIso()
      };

      registry.nodes.push(node);
      return node;
    });
  }

  public async storeMedia(input: {
    sessionId?: string;
    kind: MediaRecord["kind"];
    name: string;
    contentType?: string;
    text?: string;
  }): Promise<MediaRecord> {
    await this.ensureFilesystem();
    const media: MediaRecord = {
      id: randomUUID(),
      kind: input.kind,
      name: input.name,
      contentType: input.contentType ?? "text/plain",
      ...(input.text ? { text: input.text } : {}),
      createdAt: nowIso(),
      ...(input.sessionId ? { sessionId: input.sessionId } : {})
    };
    const mediaPath = join(this.mediaRoot, `${media.id}.json`);
    await this.ensureFilesystemPathAllowed(mediaPath, input.sessionId, "media file");
    await writeJsonFile(mediaPath, media);

    if (input.sessionId) {
      const session = await this.getSession(input.sessionId);

      if (session) {
        session.attachments.push(media.id);
        session.updatedAt = media.createdAt;
        await this.saveSession(session);
        await this.pushSessionEvent(input.sessionId, "media.stored", {
          mediaId: media.id,
          kind: media.kind
        });
      }
    }

    return media;
  }

  public async handleVoiceEntry(input: { transcript: string; sessionId?: string; title?: string }): Promise<{
    session: SessionRecord;
    response: RuntimeChatResponse;
    media: MediaRecord;
  }> {
    const session = input.sessionId ? await this.getSession(input.sessionId) : undefined;
    const ensuredSession = session ?? (await this.createSession({ title: input.title ?? "Voice Session" }));
    const media = await this.storeMedia({
      sessionId: ensuredSession.id,
      kind: "transcript",
      name: "voice-transcript.txt",
      text: input.transcript
    });
    const result = await this.sendSessionMessage(ensuredSession.id, {
      content: input.transcript,
      attachments: [media.id]
    });

    return {
      session: result.session,
      response: result.response,
      media
    };
  }

  public async secureOnboard(): Promise<{
    mode: "standard" | "secure";
    supported: boolean;
    policyPath: string;
  }> {
    await this.ensureFilesystem();
    const config = await this.readConfig();
    const policy = config.security?.policy ?? defaultPolicy(this.cwd, this.stateRoot, this.configPath);

    if (!(await exists(this.securityPolicyPath))) {
      await writeJsonFile(this.securityPolicyPath, policy);
    }

    return {
      mode: config.security?.mode ?? "standard",
      supported: process.platform === "linux" || Boolean(process.env.WSL_DISTRO_NAME),
      policyPath: this.securityPolicyPath
    };
  }

  public async getSecureStatus(): Promise<{
    mode: "standard" | "secure";
    supported: boolean;
    platform: NodeJS.Platform;
    policyPath: string;
    allowedHosts: string[];
    allowedPaths: string[];
    allowedShellCommands: string[];
  }> {
    const config = await this.readConfig();
    const policy = await this.readEffectiveSecurityPolicy();

    return {
      mode: config.security?.mode ?? "standard",
      supported: process.platform === "linux" || Boolean(process.env.WSL_DISTRO_NAME),
      platform: process.platform,
      policyPath: this.securityPolicyPath,
      allowedHosts: [...policy.allowedHosts],
      allowedPaths: [...policy.allowedPaths],
      allowedShellCommands: [...policy.allowedShellCommands]
    };
  }

  public async setSecureMode(mode: "standard" | "secure"): Promise<MRouteConfig> {
    const config = await this.readConfig();
    const nextConfig: MRouteConfig = {
      ...config,
      security: {
        ...(config.security ?? {}),
        mode,
        policyFile: this.securityPolicyPath
      }
    };
    await this.writeConfig(nextConfig);
    return nextConfig;
  }

  public async updateSecurityPolicy(policy: NonNullable<MRouteSecurityConfig["policy"]>): Promise<void> {
    await writeJsonFile(this.securityPolicyPath, policy);
    const config = await this.readConfig();
    await this.writeConfig({
      ...config,
      security: {
        ...(config.security ?? {}),
        policy,
        policyFile: this.securityPolicyPath
      }
    });
  }

  public async runShellCommand(
    command: string,
    options: {
      cwd?: string;
      sessionId?: string;
      env?: Record<string, string>;
    } = {}
  ): Promise<ShellCommandResult> {
    const normalizedCommand = await this.ensureShellCommandAllowed(command, options.sessionId);
    const cwd = options.cwd ? resolve(options.cwd) : this.cwd;
    await this.ensureFilesystemPathAllowed(cwd, options.sessionId, "shell working directory");

    try {
      const result = await exec(normalizedCommand, {
        cwd,
        env: {
          ...process.env,
          ...(options.env ?? {})
        }
      });

      return {
        command: normalizedCommand,
        cwd,
        exitCode: 0,
        stdout: result.stdout,
        stderr: result.stderr
      };
    } catch (error) {
      const details = error as Error & {
        code?: number;
        stdout?: string;
        stderr?: string;
      };

      return {
        command: normalizedCommand,
        cwd,
        exitCode: typeof details.code === "number" ? details.code : 1,
        stdout: details.stdout ?? "",
        stderr: details.stderr ?? details.message
      };
    }
  }

  public async resolveCommand(
    name: string
  ): Promise<MRouteCommandConfig | undefined> {
    return (await this.listCommands()).find((command) => command.name === name);
  }

  public async pickRuntimeModel(options: {
    provider?: ProviderId;
    modality?: "text" | "vision";
    tools?: boolean;
    minContext?: number;
  } = {}): Promise<NormalizedModel | undefined> {
    return this.operations.pickModel(options);
  }
}

export async function resolveAuthFromRuntime(
  runtime: MRouteRuntime,
  provider: string
): Promise<CredentialRecord | undefined> {
  return runtime.getCredential(provider);
}
