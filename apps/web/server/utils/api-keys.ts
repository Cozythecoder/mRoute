/**
 * API Key Management System for mRoute Web
 *
 * Features:
 * - Secure key generation with crypto.randomBytes
 * - Prefix-based key identification (mroute_...)
 * - Only key hashes stored in database
 * - Scope-based permissions (read, write, admin)
 * - Rate limiting per key
 * - Expiration dates
 * - Usage statistics tracking
 * - Last used tracking
 */

import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';

// =============================================================================
// Types
// =============================================================================

export type ApiKeyScope = 'read' | 'write' | 'admin';

export interface ApiKeyRateLimit {
  requestsPerMinute: number;
  requestsPerHour: number;
  requestsPerDay: number;
}

export interface ApiKeyResourceRestriction {
  allowedEndpoints?: string[];  // Wildcard patterns supported, e.g., "/api/chat/*"
  blockedEndpoints?: string[];
  allowedProviders?: string[];  // e.g., ["anthropic", "openai"]
}

export interface ApiKeyUsageStats {
  totalRequests: number;
  lastUsedAt: Date | null;
  requestsThisMinute: number;
  requestsThisHour: number;
  requestsToday: number;
  windowStartMinute: Date;
  windowStartHour: Date;
  windowStartDay: Date;
}

export interface ApiKeyData {
  id: string;
  name: string;
  // The actual key is ONLY returned once on creation, never stored
  keyHash: string;           // SHA-256 hash of the key
  keyPrefix: string;         // First 12 chars of key for identification
  userId: string;
  scopes: ApiKeyScope[];
  restrictions: ApiKeyResourceRestriction;
  rateLimit: ApiKeyRateLimit;
  expiresAt: Date | null;
  createdAt: Date;
  revokedAt: Date | null;
  usage: ApiKeyUsageStats;
  metadata?: {
    description?: string;
    createdByIp?: string;
    userAgent?: string;
  };
}

// The full key with prefix - only returned once on creation
export interface CreatedApiKey extends ApiKeyData {
  fullKey: string;  // The complete key (mroute_...), shown ONLY ONCE
}

export interface ApiKeyValidationResult {
  valid: boolean;
  keyData?: ApiKeyData;
  error?: string;
  statusCode: number;
}

export interface ApiKeyAuditLogEntry {
  id: string;
  keyId: string;
  userId: string;
  action: 'created' | 'used' | 'revoked' | 'rate_limited' | 'expired';
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
  endpoint?: string;
  details?: Record<string, unknown>;
}

// =============================================================================
// Configuration
// =============================================================================

const KEY_PREFIX = 'mroute_';
const KEY_LENGTH = 48; // Length of random part (after prefix)
const HASH_ALGORITHM = 'sha256';

// Default rate limits
const DEFAULT_RATE_LIMIT: ApiKeyRateLimit = {
  requestsPerMinute: 60,
  requestsPerHour: 1000,
  requestsPerDay: 10000,
};

// Admin rate limits (higher)
const ADMIN_RATE_LIMIT: ApiKeyRateLimit = {
  requestsPerMinute: 120,
  requestsPerHour: 5000,
  requestsPerDay: 50000,
};

// =============================================================================
// Storage Paths
// =============================================================================

function getStorageDir(): string {
  const xdgData = process.env.XDG_DATA_HOME;
  if (xdgData) {
    return join(xdgData, 'mroute', 'api-keys');
  }
  return join(homedir(), '.mroute', 'api-keys');
}

function getKeysFilePath(): string {
  return join(getStorageDir(), 'keys.json');
}

function getAuditLogPath(): string {
  return join(getStorageDir(), 'audit.jsonl');
}

// =============================================================================
// Storage Management
// =============================================================================

class ApiKeyStorage {
  private keys: Map<string, ApiKeyData> = new Map(); // keyHash -> ApiKeyData
  private idIndex: Map<string, string> = new Map();   // id -> keyHash
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    const dir = getStorageDir();
    try {
      await mkdir(dir, { recursive: true });
    } catch {
      // Directory may already exist
    }

    await this.loadKeys();
    this.initialized = true;
  }

  private async loadKeys(): Promise<void> {
    const filePath = getKeysFilePath();
    try {
      await access(filePath);
      const content = await readFile(filePath, 'utf-8');
      const keysArray = JSON.parse(content) as ApiKeyData[];

      for (const key of keysArray) {
        // Convert date strings back to Date objects
        key.createdAt = new Date(key.createdAt);
        if (key.expiresAt) key.expiresAt = new Date(key.expiresAt);
        if (key.revokedAt) key.revokedAt = new Date(key.revokedAt);
        if (key.usage.lastUsedAt) key.usage.lastUsedAt = new Date(key.usage.lastUsedAt);
        key.usage.windowStartMinute = new Date(key.usage.windowStartMinute);
        key.usage.windowStartHour = new Date(key.usage.windowStartHour);
        key.usage.windowStartDay = new Date(key.usage.windowStartDay);

        this.keys.set(key.keyHash, key);
        this.idIndex.set(key.id, key.keyHash);
      }
    } catch {
      // File doesn't exist or is corrupted, start fresh
      this.keys.clear();
      this.idIndex.clear();
    }
  }

  async saveKeys(): Promise<void> {
    const filePath = getKeysFilePath();
    const dir = dirname(filePath);
    await mkdir(dir, { recursive: true });

    const keysArray = Array.from(this.keys.values());
    await writeFile(filePath, JSON.stringify(keysArray, null, 2) + '\n', 'utf-8');
  }

  getByHash(keyHash: string): ApiKeyData | undefined {
    return this.keys.get(keyHash);
  }

  getById(id: string): ApiKeyData | undefined {
    const keyHash = this.idIndex.get(id);
    if (!keyHash) return undefined;
    return this.keys.get(keyHash);
  }

  getAllForUser(userId: string): ApiKeyData[] {
    return Array.from(this.keys.values())
      .filter(k => k.userId === userId && !k.revokedAt);
  }

  set(keyData: ApiKeyData): void {
    this.keys.set(keyData.keyHash, keyData);
    this.idIndex.set(keyData.id, keyData.keyHash);
  }

  async appendAuditLog(entry: ApiKeyAuditLogEntry): Promise<void> {
    const filePath = getAuditLogPath();
    const dir = dirname(filePath);
    await mkdir(dir, { recursive: true });

    const line = JSON.stringify(entry) + '\n';
    await writeFile(filePath, line, { flag: 'a', encoding: 'utf-8' });
  }
}

// Singleton storage instance
const storage = new ApiKeyStorage();

// =============================================================================
// Key Generation
// =============================================================================

/**
 * Generate a cryptographically secure API key
 * Format: mroute_<48 random base64url chars>
 * Example: mroute_aB3x9K2mPqRsTuVwXyZaBcDeFgHiJkLmNoPqRsTuVwX
 */
function generateSecureKey(): string {
  const randomBytesBuffer = randomBytes(KEY_LENGTH);
  const randomPart = randomBytesBuffer.toString('base64url');
  return `${KEY_PREFIX}${randomPart}`;
}

/**
 * Hash a key using SHA-256
 * Used for storing key references (we never store the full key)
 */
function hashKey(key: string): string {
  return createHash(HASH_ALGORITHM).update(key).digest('hex');
}

/**
 * Extract prefix from a key (first 12 characters after prefix)
 * Used for displaying key identification without exposing the full key
 */
function extractPrefix(key: string): string {
  return key.slice(0, KEY_PREFIX.length + 8); // mroute_ + 8 chars
}

/**
 * Generate unique ID
 */
function generateId(): string {
  return `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}`;
}

// =============================================================================
// API Key Manager
// =============================================================================

export class ApiKeyManager {
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;
    await storage.initialize();
    this.initialized = true;
  }

  /**
   * Create a new API key
   * Returns the full key ONLY ONCE - it cannot be retrieved later
   */
  async createKey(options: {
    name: string;
    userId: string;
    scopes?: ApiKeyScope[];
    restrictions?: ApiKeyResourceRestriction;
    customRateLimit?: ApiKeyRateLimit;
    expiresAt?: Date | null;
    description?: string;
    createdByIp?: string;
    userAgent?: string;
  }): Promise<CreatedApiKey> {
    await this.initialize();

    const fullKey = generateSecureKey();
    const keyHash = hashKey(fullKey);
    const keyPrefix = extractPrefix(fullKey);
    const now = new Date();

    // Determine rate limit based on highest scope
    const rateLimit = options.customRateLimit ||
      (options.scopes?.includes('admin') ? ADMIN_RATE_LIMIT : DEFAULT_RATE_LIMIT);

    const keyData: ApiKeyData = {
      id: generateId(),
      name: options.name,
      keyHash,
      keyPrefix,
      userId: options.userId,
      scopes: options.scopes || ['read'],
      restrictions: options.restrictions || {},
      rateLimit,
      expiresAt: options.expiresAt || null,
      createdAt: now,
      revokedAt: null,
      usage: {
        totalRequests: 0,
        lastUsedAt: null,
        requestsThisMinute: 0,
        requestsThisHour: 0,
        requestsToday: 0,
        windowStartMinute: now,
        windowStartHour: now,
        windowStartDay: now,
      },
      metadata: {
        description: options.description,
        createdByIp: options.createdByIp,
        userAgent: options.userAgent,
      },
    };

    storage.set(keyData);
    await storage.saveKeys();

    // Log creation
    await storage.appendAuditLog({
      id: generateId(),
      keyId: keyData.id,
      userId: options.userId,
      action: 'created',
      timestamp: now,
      ipAddress: options.createdByIp,
      userAgent: options.userAgent,
    });

    return {
      ...keyData,
      fullKey,
    };
  }

  /**
   * List all API keys for a user
   * Does NOT return the full keys (they're irretrievable)
   */
  async listKeys(userId: string): Promise<ApiKeyData[]> {
    await this.initialize();
    return storage.getAllForUser(userId);
  }

  /**
   * Get a specific key by ID (for a specific user)
   */
  async getKey(userId: string, keyId: string): Promise<ApiKeyData | null> {
    await this.initialize();
    const key = storage.getById(keyId);
    if (!key || key.userId !== userId) return null;
    return key;
  }

  /**
   * Revoke an API key
   */
  async revokeKey(
    userId: string,
    keyId: string,
    revokedByIp?: string,
    userAgent?: string
  ): Promise<boolean> {
    await this.initialize();

    const key = storage.getById(keyId);
    if (!key || key.userId !== userId) return false;
    if (key.revokedAt) return false;

    key.revokedAt = new Date();
    await storage.saveKeys();

    // Log revocation
    await storage.appendAuditLog({
      id: generateId(),
      keyId: key.id,
      userId,
      action: 'revoked',
      timestamp: new Date(),
      ipAddress: revokedByIp,
      userAgent,
    });

    return true;
  }

  /**
   * Validate an API key from a request
   * Checks: existence, revocation, expiration, rate limits
   */
  async validateKey(
    key: string,
    endpoint?: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<ApiKeyValidationResult> {
    await this.initialize();

    // Check key format
    if (!key.startsWith(KEY_PREFIX)) {
      return { valid: false, error: 'Invalid key format', statusCode: 401 };
    }

    const keyHash = hashKey(key);
    const keyData = storage.getByHash(keyHash);

    if (!keyData) {
      return { valid: false, error: 'Invalid API key', statusCode: 401 };
    }

    // Check if revoked
    if (keyData.revokedAt) {
      return { valid: false, error: 'API key has been revoked', statusCode: 401 };
    }

    // Check expiration
    if (keyData.expiresAt && keyData.expiresAt < new Date()) {
      // Log expiration
      await storage.appendAuditLog({
        id: generateId(),
        keyId: keyData.id,
        userId: keyData.userId,
        action: 'expired',
        timestamp: new Date(),
        ipAddress,
        userAgent,
        endpoint,
      });
      return { valid: false, error: 'API key has expired', statusCode: 401 };
    }

    // Check resource restrictions
    if (endpoint && !this.isEndpointAllowed(keyData, endpoint)) {
      return { valid: false, error: 'This key does not have access to this resource', statusCode: 403 };
    }

    // Check and update rate limits
    const rateLimitCheck = await this.checkRateLimit(keyData);
    if (!rateLimitCheck.allowed) {
      // Log rate limit
      await storage.appendAuditLog({
        id: generateId(),
        keyId: keyData.id,
        userId: keyData.userId,
        action: 'rate_limited',
        timestamp: new Date(),
        ipAddress,
        userAgent,
        endpoint,
        details: { limit: rateLimitCheck.limit },
      });
      return {
        valid: false,
        error: `Rate limit exceeded: ${rateLimitCheck.limit}`,
        statusCode: 429,
      };
    }

    // Update usage stats
    await this.updateUsageStats(keyData, endpoint, ipAddress, userAgent);

    return { valid: true, keyData, statusCode: 200 };
  }

  /**
   * Check if an endpoint is allowed for this key
   */
  private isEndpointAllowed(keyData: ApiKeyData, endpoint: string): boolean {
    const { restrictions } = keyData;

    // Check blocked endpoints first
    if (restrictions.blockedEndpoints) {
      for (const pattern of restrictions.blockedEndpoints) {
        if (this.matchPattern(endpoint, pattern)) {
          return false;
        }
      }
    }

    // Check allowed endpoints
    if (restrictions.allowedEndpoints && restrictions.allowedEndpoints.length > 0) {
      for (const pattern of restrictions.allowedEndpoints) {
        if (this.matchPattern(endpoint, pattern)) {
          return true;
        }
      }
      // If allowedEndpoints is specified but none matched, deny
      return false;
    }

    // No restrictions means all endpoints allowed
    return true;
  }

  /**
   * Match a path against a wildcard pattern
   * Supports: * (single segment), ** (multiple segments)
   */
  private matchPattern(path: string, pattern: string): boolean {
    // Convert pattern to regex
    const regexPattern = pattern
      .replace(/\*\*/g, '<<<DOUBLESTAR>>>')
      .replace(/\*/g, '[^/]*')
      .replace(/<<<DOUBLESTAR>>>/g, '.*');

    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(path);
  }

  /**
   * Check rate limits for a key
   */
  private async checkRateLimit(keyData: ApiKeyData): Promise<{ allowed: boolean; limit?: string }> {
    const now = new Date();
    const usage = keyData.usage;

    // Reset windows if they've passed
    if (now.getTime() - usage.windowStartMinute.getTime() >= 60000) {
      usage.requestsThisMinute = 0;
      usage.windowStartMinute = now;
    }
    if (now.getTime() - usage.windowStartHour.getTime() >= 3600000) {
      usage.requestsThisHour = 0;
      usage.windowStartHour = now;
    }
    if (now.getTime() - usage.windowStartDay.getTime() >= 86400000) {
      usage.requestsToday = 0;
      usage.windowStartDay = now;
    }

    // Check limits
    if (usage.requestsThisMinute >= keyData.rateLimit.requestsPerMinute) {
      return { allowed: false, limit: 'requests per minute' };
    }
    if (usage.requestsThisHour >= keyData.rateLimit.requestsPerHour) {
      return { allowed: false, limit: 'requests per hour' };
    }
    if (usage.requestsToday >= keyData.rateLimit.requestsPerDay) {
      return { allowed: false, limit: 'requests per day' };
    }

    return { allowed: true };
  }

  /**
   * Update usage stats for a key
   */
  private async updateUsageStats(
    keyData: ApiKeyData,
    endpoint?: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<void> {
    const now = new Date();

    keyData.usage.totalRequests++;
    keyData.usage.lastUsedAt = now;
    keyData.usage.requestsThisMinute++;
    keyData.usage.requestsThisHour++;
    keyData.usage.requestsToday++;

    await storage.saveKeys();

    // Log usage (async, don't wait)
    storage.appendAuditLog({
      id: generateId(),
      keyId: keyData.id,
      userId: keyData.userId,
      action: 'used',
      timestamp: now,
      ipAddress,
      userAgent,
      endpoint,
    }).catch(() => {
      // Ignore audit log errors
    });
  }

  /**
   * Get usage statistics for a key
   */
  async getKeyStats(userId: string, keyId: string): Promise<ApiKeyUsageStats | null> {
    await this.initialize();

    const key = storage.getById(keyId);
    if (!key || key.userId !== userId) return null;

    return { ...key.usage };
  }

  /**
   * Update key name or metadata
   */
  async updateKey(
    userId: string,
    keyId: string,
    updates: { name?: string; description?: string }
  ): Promise<ApiKeyData | null> {
    await this.initialize();

    const key = storage.getById(keyId);
    if (!key || key.userId !== userId) return null;

    if (updates.name) key.name = updates.name;
    if (updates.description !== undefined) {
      key.metadata = { ...key.metadata, description: updates.description };
    }

    await storage.saveKeys();
    return key;
  }

  /**
   * Get audit log for a user's keys
   */
  async getAuditLog(userId: string, limit = 100): Promise<ApiKeyAuditLogEntry[]> {
    await this.initialize();

    const filePath = getAuditLogPath();
    const entries: ApiKeyAuditLogEntry[] = [];

    try {
      await access(filePath);
      const content = await readFile(filePath, 'utf-8');
      const lines = content.split('\n').filter(Boolean);

      // Get user's key IDs for filtering
      const userKeys = storage.getAllForUser(userId);
      const userKeyIds = new Set(userKeys.map(k => k.id));

      for (const line of lines.reverse()) { // Most recent first
        if (entries.length >= limit) break;

        try {
          const entry = JSON.parse(line) as ApiKeyAuditLogEntry;
          if (userKeyIds.has(entry.keyId)) {
            entry.timestamp = new Date(entry.timestamp);
            entries.push(entry);
          }
        } catch {
          // Skip malformed entries
        }
      }
    } catch {
      // File doesn't exist
    }

    return entries;
  }

  /**
   * Clean up expired keys and old audit logs
   */
  async cleanup(): Promise<{ removedKeys: number; removedAuditEntries: number }> {
    await this.initialize();

    const now = new Date();
    let removedKeys = 0;

    // Remove expired keys that have been expired for more than 30 days
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    for (const [hash, key] of Array.from(storage['keys'].entries())) {
      if (key.expiresAt && key.expiresAt < thirtyDaysAgo) {
        storage['keys'].delete(hash);
        storage['idIndex'].delete(key.id);
        removedKeys++;
      }
    }

    if (removedKeys > 0) {
      await storage.saveKeys();
    }

    // Note: Audit log cleanup would require rewriting the file
    // For now, we keep all audit logs (they're append-only)

    return { removedKeys, removedAuditEntries: 0 };
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let globalManager: ApiKeyManager | null = null;

export function getApiKeyManager(): ApiKeyManager {
  if (!globalManager) {
    globalManager = new ApiKeyManager();
  }
  return globalManager;
}

export function createApiKeyManager(): ApiKeyManager {
  return new ApiKeyManager();
}
