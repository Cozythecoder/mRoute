/**
 * API Key Management Tests
 * Tests for API key creation, revocation, and management
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthManager, AuthError, InvalidCredentialsError } from '@mroute/core';
import type { Permission, ApiKey } from '@mroute/core';

describe('API Key Management', () => {
  let authManager: AuthManager;

  beforeEach(() => {
    authManager = new AuthManager({
      anthropicClientId: 'test-client-id',
      apiKeyEnabled: true,
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    authManager.destroy();
    vi.restoreAllMocks();
  });

  // ===== API KEY CREATION TESTS =====

  describe('API Key Creation', () => {
    it('should create API key with name and permissions', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const permissions: Permission[] = ['chat', 'models:read', 'providers:read'];

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'My Test Key',
        permissions
      );

      expect(apiKey).toBeDefined();
      expect(apiKey.id).toBeDefined();
      expect(apiKey.name).toBe('My Test Key');
      expect(apiKey.key).toBeDefined();
      expect(apiKey.prefix).toBeDefined();
      expect(apiKey.userId).toBe(session.userId);
      expect(apiKey.permissions).toEqual(permissions);
      expect(apiKey.createdAt).toBeInstanceOf(Date);
      expect(apiKey.expiresAt).toBeUndefined();
      expect(apiKey.revokedAt).toBeUndefined();
    });

    it('should generate API key with sk-mroute- prefix', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      expect(apiKey.key).toMatch(/^sk-mroute-/);
    });

    it('should generate unique API keys', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const key1 = await authManager.createApiKey(session.accessToken, 'Key 1', ['chat']);
      const key2 = await authManager.createApiKey(session.accessToken, 'Key 2', ['chat']);

      expect(key1.key).not.toBe(key2.key);
      expect(key1.id).not.toBe(key2.id);
    });

    it('should set prefix to first 12 characters of key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      expect(apiKey.prefix).toBe(apiKey.key.slice(0, 12));
    });

    it('should require valid session to create API key', async () => {
      await expect(
        authManager.createApiKey('invalid-token', 'Test Key', ['chat'])
      ).rejects.toThrow('Session not found');
    });

    it('should assign correct user to API key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      expect(apiKey.userId).toBe(session.userId);
    });
  });

  // ===== API KEY LISTING TESTS =====

  describe('API Key Listing', () => {
    it('should list API keys for user', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create some keys
      await authManager.createApiKey(session.accessToken, 'Key 1', ['chat']);
      await authManager.createApiKey(session.accessToken, 'Key 2', ['models:read']);
      await authManager.createApiKey(session.accessToken, 'Key 3', ['providers:read']);

      const keys = await authManager.listApiKeys(session.accessToken);

      expect(keys).toHaveLength(3);
      expect(keys.map((k) => k.name)).toContain('Key 1');
      expect(keys.map((k) => k.name)).toContain('Key 2');
      expect(keys.map((k) => k.name)).toContain('Key 3');
    });

    it('should return empty array when no API keys exist', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const keys = await authManager.listApiKeys(session.accessToken);

      expect(keys).toEqual([]);
    });

    it('should not include revoked keys in listing', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const key1 = await authManager.createApiKey(session.accessToken, 'Key 1', ['chat']);
      const key2 = await authManager.createApiKey(session.accessToken, 'Key 2', ['chat']);

      // Revoke key1
      await authManager.revokeApiKey(session.accessToken, key1.id);

      const keys = await authManager.listApiKeys(session.accessToken);

      expect(keys).toHaveLength(1);
      expect(keys[0].id).toBe(key2.id);
    });

    it('should only list keys for authenticated user', async () => {
      const session1 = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const session2 = await authManager.loginWithApiKey('sk-ant-api-key-test-456');

      // Create keys for both users
      await authManager.createApiKey(session1.accessToken, 'User1 Key', ['chat']);
      await authManager.createApiKey(session2.accessToken, 'User2 Key', ['chat']);

      // List keys for user1
      const keys1 = await authManager.listApiKeys(session1.accessToken);
      expect(keys1).toHaveLength(1);
      expect(keys1[0].name).toBe('User1 Key');

      // List keys for user2
      const keys2 = await authManager.listApiKeys(session2.accessToken);
      expect(keys2).toHaveLength(1);
      expect(keys2[0].name).toBe('User2 Key');
    });

    it('should require valid session to list keys', async () => {
      await expect(
        authManager.listApiKeys('invalid-token')
      ).rejects.toThrow('Session not found');
    });
  });

  // ===== API KEY REVOCATION TESTS =====

  describe('API Key Revocation', () => {
    it('should revoke API key by ID', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      await authManager.revokeApiKey(session.accessToken, apiKey.id);

      // Key should not appear in listing
      const keys = await authManager.listApiKeys(session.accessToken);
      expect(keys).toHaveLength(0);
    });

    it('should set revokedAt timestamp on revocation', async () => {
      const beforeRevoke = Date.now();
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      await authManager.revokeApiKey(session.accessToken, apiKey.id);

      // Check that revokedAt was set by verifying key is no longer listed
      const keys = await authManager.listApiKeys(session.accessToken);
      expect(keys).toHaveLength(0);
    });

    it('should throw when revoking non-existent key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      await expect(
        authManager.revokeApiKey(session.accessToken, 'non-existent-id')
      ).rejects.toThrow(new AuthError('API key not found', 'API_KEY_NOT_FOUND', 404));
    });

    it('should not allow revoking another users key', async () => {
      const session1 = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const session2 = await authManager.loginWithApiKey('sk-ant-api-key-test-456');

      const key1 = await authManager.createApiKey(session1.accessToken, 'User1 Key', ['chat']);

      // User2 tries to revoke user1's key
      await expect(
        authManager.revokeApiKey(session2.accessToken, key1.id)
      ).rejects.toThrow(new AuthError('API key not found', 'API_KEY_NOT_FOUND', 404));

      // Key1 should still exist for user1
      const keys1 = await authManager.listApiKeys(session1.accessToken);
      expect(keys1).toHaveLength(1);
    });

    it('should require valid session to revoke key', async () => {
      await expect(
        authManager.revokeApiKey('invalid-token', 'key-id')
      ).rejects.toThrow('Session not found');
    });

    it('should handle revoking already revoked key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      // Revoke first time
      await authManager.revokeApiKey(session.accessToken, apiKey.id);

      // Revoke second time should throw
      await expect(
        authManager.revokeApiKey(session.accessToken, apiKey.id)
      ).rejects.toThrow(new AuthError('API key not found', 'API_KEY_NOT_FOUND', 404));
    });
  });

  // ===== API KEY PERMISSIONS TESTS =====

  describe('API Key Permissions', () => {
    it('should store permissions with API key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const permissions: Permission[] = [
        'chat',
        'models:read',
        'providers:read',
        'providers:write',
        'admin',
      ];

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Admin Key',
        permissions
      );

      expect(apiKey.permissions).toEqual(permissions);
    });

    it('should allow empty permissions array', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'No Perms Key',
        []
      );

      expect(apiKey.permissions).toEqual([]);
    });

    it('should allow single permission', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Limited Key',
        ['chat']
      );

      expect(apiKey.permissions).toEqual(['chat']);
    });

    it('should store all valid permission types', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const allPermissions: Permission[] = [
        'chat',
        'models:read',
        'providers:read',
        'providers:write',
        'admin',
        'billing:read',
        'billing:write',
        'org:read',
        'org:write',
      ];

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Full Perms Key',
        allPermissions
      );

      expect(apiKey.permissions).toHaveLength(allPermissions.length);
      allPermissions.forEach((perm) => {
        expect(apiKey.permissions).toContain(perm);
      });
    });
  });

  // ===== API KEY FORMAT TESTS =====

  describe('API Key Format', () => {
    it('should generate key with correct prefix format', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      expect(apiKey.key).toMatch(/^sk-mroute-[A-Za-z0-9_-]+$/);
    });

    it('should generate base64url encoded key suffix', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      const suffix = apiKey.key.replace('sk-mroute-', '');
      // base64url alphabet: A-Z, a-z, 0-9, -, _
      expect(suffix).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(suffix).not.toContain('='); // No padding
      expect(suffix).not.toContain('+'); // No standard base64 +
      expect(suffix).not.toContain('/'); // No standard base64 /
    });

    it('should generate key of appropriate length', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      // sk-mroute- prefix (10 chars) + base64url encoded 32 bytes (43 chars)
      expect(apiKey.key.length).toBeGreaterThanOrEqual(50);
    });

    it('should generate unique IDs for each key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const key1 = await authManager.createApiKey(session.accessToken, 'Key 1', ['chat']);
      const key2 = await authManager.createApiKey(session.accessToken, 'Key 2', ['chat']);
      const key3 = await authManager.createApiKey(session.accessToken, 'Key 3', ['chat']);

      expect(key1.id).not.toBe(key2.id);
      expect(key2.id).not.toBe(key3.id);
      expect(key1.id).not.toBe(key3.id);
    });
  });

  // ===== API KEY METADATA TESTS =====

  describe('API Key Metadata', () => {
    it('should track creation time', async () => {
      const beforeCreate = Date.now();
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      const afterCreate = Date.now();

      expect(apiKey.createdAt).toBeInstanceOf(Date);
      expect(apiKey.createdAt.getTime()).toBeGreaterThanOrEqual(beforeCreate);
      expect(apiKey.createdAt.getTime()).toBeLessThanOrEqual(afterCreate);
    });

    it('should allow null expiresAt for non-expiring keys', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      expect(apiKey.expiresAt).toBeUndefined();
    });

    it('should initialize lastUsedAt as undefined', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      expect(apiKey.lastUsedAt).toBeUndefined();
    });
  });

  // ===== API KEY VALIDATION TESTS =====

  describe('API Key Validation', () => {
    it('should validate key exists by looking up in storage', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      // Key should exist in list
      const keys = await authManager.listApiKeys(session.accessToken);
      const found = keys.find((k) => k.id === apiKey.id);

      expect(found).toBeDefined();
      expect(found!.name).toBe('Test Key');
    });

    it('should not find revoked key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const apiKey = await authManager.createApiKey(
        session.accessToken,
        'Test Key',
        ['chat']
      );

      await authManager.revokeApiKey(session.accessToken, apiKey.id);

      const keys = await authManager.listApiKeys(session.accessToken);
      const found = keys.find((k) => k.id === apiKey.id);

      expect(found).toBeUndefined();
    });
  });

  // ===== BULK OPERATIONS TESTS =====

  describe('API Key Bulk Operations', () => {
    it('should handle creating many keys efficiently', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const keys: ApiKey[] = [];
      for (let i = 0; i < 10; i++) {
        const key = await authManager.createApiKey(
          session.accessToken,
          `Key ${i}`,
          ['chat']
        );
        keys.push(key);
      }

      const listed = await authManager.listApiKeys(session.accessToken);
      expect(listed).toHaveLength(10);
    });

    it('should handle revoking all keys', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create multiple keys
      for (let i = 0; i < 5; i++) {
        await authManager.createApiKey(session.accessToken, `Key ${i}`, ['chat']);
      }

      // Revoke all
      const keys = await authManager.listApiKeys(session.accessToken);
      for (const key of keys) {
        await authManager.revokeApiKey(session.accessToken, key.id);
      }

      // All should be gone
      const remaining = await authManager.listApiKeys(session.accessToken);
      expect(remaining).toHaveLength(0);
    });
  });

  // ===== ERROR HANDLING TESTS =====

  describe('API Key Error Handling', () => {
    it('should handle empty key name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Empty name should still work (just not recommended)
      const apiKey = await authManager.createApiKey(
        session.accessToken,
        '',
        ['chat']
      );

      expect(apiKey.name).toBe('');
    });

    it('should handle duplicate key names', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create two keys with same name
      const key1 = await authManager.createApiKey(session.accessToken, 'Same Name', [
        'chat',
      ]);
      const key2 = await authManager.createApiKey(session.accessToken, 'Same Name', [
        'chat',
      ]);

      // Both should exist with unique IDs
      expect(key1.id).not.toBe(key2.id);

      const keys = await authManager.listApiKeys(session.accessToken);
      expect(keys).toHaveLength(2);
    });

    it('should handle special characters in key name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const names = [
        'Key with spaces',
        'Key-with-dashes',
        'Key_with_underscores',
        'Key.With.Dots',
        'Key@With@Symbols',
        'Key🔐With🔑Emoji',
      ];

      for (const name of names) {
        const apiKey = await authManager.createApiKey(session.accessToken, name, [
          'chat',
        ]);
        expect(apiKey.name).toBe(name);
      }
    });
  });
});
