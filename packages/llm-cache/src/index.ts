import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// LMCache bridge configuration
export interface MRouteCacheBridgeConfig {
  /** Bridge kind identifier */
  kind?: string;
  /** The engine type for LMCache (e.g., vllm, sglang) */
  engine?: string;
  /** The bridge mode: kv-offload, kv-proxy, etc. */
  mode?: "kv-offload" | "kv-proxy" | "prefetch";
  /** Optional endpoint URL for the bridge */
  endpoint?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/** Cache configuration options */
export interface MRouteCacheConfig {
  /** Cache backend type */
  backend?: "memory" | "file" | "redis" | "disabled";
  /** Time to live in milliseconds */
  ttlMs?: number;
  /** Namespace for cache keys */
  namespace?: string;
  /** File path for file-based cache */
  filePath?: string;
  /** Redis URL for redis backend */
  redisUrl?: string;
  /** LMCache bridge configuration */
  bridge?: MRouteCacheBridgeConfig;
}

export interface CacheableChatRequest {
  provider: string;
  model: string;
  messages: Array<{
    role: string;
    content: unknown;
  }>;
  params?: Record<string, unknown>;
}

export interface CachedChatResponse<T = unknown> {
  key: string;
  provider: string;
  model: string;
  createdAt: string;
  expiresAt: string;
  backend: string;
  response: T;
}

export interface LlmCacheStatus {
  backend: "memory" | "file" | "redis" | "disabled";
  enabled: boolean;
  namespace: string;
  ttlMs: number;
  bridge?: MRouteCacheBridgeConfig;
}

export interface LlmCacheBackend<T = unknown> {
  name: string;
  get(key: string): Promise<CachedChatResponse<T> | undefined>;
  set(record: CachedChatResponse<T>): Promise<void>;
}

export interface LlmCacheController<T = unknown> {
  status(): LlmCacheStatus;
  createKey(request: CacheableChatRequest): string;
  get(request: CacheableChatRequest): Promise<CachedChatResponse<T> | undefined>;
  set(request: CacheableChatRequest, response: T): Promise<CachedChatResponse<T>>;
}

const DEFAULT_NAMESPACE = "mroute";
const DEFAULT_TTL_MS = 5 * 60 * 1000;

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  }

  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

export function createCacheKey(request: CacheableChatRequest, namespace = DEFAULT_NAMESPACE): string {
  const hash = createHash("sha256");
  hash.update(namespace);
  hash.update(stableStringify(request));
  return hash.digest("hex");
}

function createExpiry(ttlMs: number): string {
  return new Date(Date.now() + ttlMs).toISOString();
}

function isExpired(record: CachedChatResponse): boolean {
  return Date.parse(record.expiresAt) <= Date.now();
}

export class MemoryLlmCacheBackend<T = unknown> implements LlmCacheBackend<T> {
  public readonly name = "memory";
  private readonly entries = new Map<string, CachedChatResponse<T>>();

  public async get(key: string): Promise<CachedChatResponse<T> | undefined> {
    const record = this.entries.get(key);

    if (!record) {
      return undefined;
    }

    if (isExpired(record)) {
      this.entries.delete(key);
      return undefined;
    }

    return record;
  }

  public async set(record: CachedChatResponse<T>): Promise<void> {
    this.entries.set(record.key, record);
  }
}

export class FileLlmCacheBackend<T = unknown> implements LlmCacheBackend<T> {
  public readonly name = "file";

  public constructor(private readonly filePath: string) {}

  private async readStore(): Promise<Record<string, CachedChatResponse<T>>> {
    try {
      const content = await readFile(this.filePath, "utf8");
      return JSON.parse(content) as Record<string, CachedChatResponse<T>>;
    } catch {
      return {};
    }
  }

  private async writeStore(store: Record<string, CachedChatResponse<T>>): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  }

  public async get(key: string): Promise<CachedChatResponse<T> | undefined> {
    const store = await this.readStore();
    const record = store[key];

    if (!record) {
      return undefined;
    }

    if (isExpired(record)) {
      delete store[key];
      await this.writeStore(store);
      return undefined;
    }

    return record;
  }

  public async set(record: CachedChatResponse<T>): Promise<void> {
    const store = await this.readStore();
    store[record.key] = record;
    await this.writeStore(store);
  }
}

export class RedisLlmCacheBackend<T = unknown> implements LlmCacheBackend<T> {
  public readonly name = "redis";

  public constructor(
    private readonly redisUrl: string,
    private readonly namespace = DEFAULT_NAMESPACE
  ) {}

  private async createClient(): Promise<{
    get(key: string): Promise<string | null>;
    set(key: string, value: string, options?: { PX?: number }): Promise<unknown>;
    quit(): Promise<unknown>;
  }> {
    const dynamicImport = new Function("modulePath", "return import(modulePath)") as (
      modulePath: string
    ) => Promise<unknown>;
    const redisModule = (await dynamicImport("redis").catch(() => undefined)) as
      | { createClient?: (options?: { url?: string }) => {
          connect(): Promise<void>;
          get(key: string): Promise<string | null>;
          set(key: string, value: string, options?: { PX?: number }): Promise<unknown>;
          quit(): Promise<unknown>;
        } }
      | undefined;

    if (!redisModule?.createClient) {
      throw new Error('Redis cache backend requires the "redis" package to be installed in the runtime environment.');
    }

    const client = redisModule.createClient({
      url: this.redisUrl
    });
    await client.connect();
    return client;
  }

  private namespaced(key: string): string {
    return `${this.namespace}:${key}`;
  }

  public async get(key: string): Promise<CachedChatResponse<T> | undefined> {
    const client = await this.createClient();

    try {
      const value = await client.get(this.namespaced(key));

      if (!value) {
        return undefined;
      }

      const record = JSON.parse(value) as CachedChatResponse<T>;

      if (isExpired(record)) {
        return undefined;
      }

      return record;
    } finally {
      await client.quit();
    }
  }

  public async set(record: CachedChatResponse<T>): Promise<void> {
    const client = await this.createClient();

    try {
      const ttlMs = Math.max(Date.parse(record.expiresAt) - Date.now(), 1);
      await client.set(this.namespaced(record.key), JSON.stringify(record), {
        PX: ttlMs
      });
    } finally {
      await client.quit();
    }
  }
}

class DisabledCacheController<T = unknown> implements LlmCacheController<T> {
  public constructor(private readonly config: Required<Pick<MRouteCacheConfig, "ttlMs" | "namespace">> & {
    bridge?: MRouteCacheBridgeConfig;
  }) {}

  public status(): LlmCacheStatus {
    return {
      backend: "disabled",
      enabled: false,
      namespace: this.config.namespace,
      ttlMs: this.config.ttlMs,
      ...(this.config.bridge ? { bridge: this.config.bridge } : {})
    };
  }

  public createKey(request: CacheableChatRequest): string {
    return createCacheKey(request, this.config.namespace);
  }

  public async get(): Promise<CachedChatResponse<T> | undefined> {
    return undefined;
  }

  public async set(request: CacheableChatRequest, response: T): Promise<CachedChatResponse<T>> {
    return {
      key: this.createKey(request),
      provider: request.provider,
      model: request.model,
      createdAt: new Date().toISOString(),
      expiresAt: createExpiry(this.config.ttlMs),
      backend: "disabled",
      response
    };
  }
}

class DefaultLlmCacheController<T = unknown> implements LlmCacheController<T> {
  public constructor(
    private readonly backend: LlmCacheBackend<T>,
    private readonly config: Required<Pick<MRouteCacheConfig, "ttlMs" | "namespace">> & {
      bridge?: MRouteCacheBridgeConfig;
    }
  ) {}

  public status(): LlmCacheStatus {
    return {
      backend: this.backend.name as LlmCacheStatus["backend"],
      enabled: true,
      namespace: this.config.namespace,
      ttlMs: this.config.ttlMs,
      ...(this.config.bridge ? { bridge: this.config.bridge } : {})
    };
  }

  public createKey(request: CacheableChatRequest): string {
    return createCacheKey(request, this.config.namespace);
  }

  public async get(request: CacheableChatRequest): Promise<CachedChatResponse<T> | undefined> {
    return this.backend.get(this.createKey(request));
  }

  public async set(request: CacheableChatRequest, response: T): Promise<CachedChatResponse<T>> {
    const record: CachedChatResponse<T> = {
      key: this.createKey(request),
      provider: request.provider,
      model: request.model,
      createdAt: new Date().toISOString(),
      expiresAt: createExpiry(this.config.ttlMs),
      backend: this.backend.name,
      response
    };
    await this.backend.set(record);
    return record;
  }
}

export function createLlmCacheController<T = unknown>(
  config: MRouteCacheConfig = {}
): LlmCacheController<T> {
  const backend = config.backend ?? "memory";
  const ttlMs = config.ttlMs ?? DEFAULT_TTL_MS;
  const namespace = config.namespace ?? DEFAULT_NAMESPACE;
  const shared = {
    ttlMs,
    namespace,
    ...(config.bridge ? { bridge: config.bridge } : {})
  };

  if (backend === "disabled") {
    return new DisabledCacheController(shared);
  }

  if (backend === "file") {
    return new DefaultLlmCacheController(
      new FileLlmCacheBackend(config.filePath ?? ".mroute-cache/chat-cache.json"),
      shared
    );
  }

  if (backend === "redis") {
    return new DefaultLlmCacheController(
      new RedisLlmCacheBackend(config.redisUrl ?? "redis://127.0.0.1:6379", namespace),
      shared
    );
  }

  return new DefaultLlmCacheController(new MemoryLlmCacheBackend<T>(), shared);
}

export function createLmcacheBridge(
  bridge: MRouteCacheBridgeConfig | undefined
): {
  enabled: boolean;
  summary: string;
} {
  if (!bridge) {
    return {
      enabled: false,
      summary: "No LMCache bridge configured."
    };
  }

  return {
    enabled: true,
    summary: `LMCache bridge configured for ${bridge.engine ?? "vllm"} in ${bridge.mode ?? "kv-offload"} mode${bridge.endpoint ? ` via ${bridge.endpoint}` : ""}.`
  };
}
