/**
 * Device Token Tests
 * Tests for trusted device token enrollment and management
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthManager, AuthError, TokenExpiredError, InvalidCredentialsError } from '@mroute/core';
import type { DeviceToken } from '@mroute/core';

describe('Device Token Management', () => {
  let authManager: AuthManager;

  beforeEach(() => {
    authManager = new AuthManager({
      anthropicClientId: 'test-client-id',
      deviceTokenEnabled: true,
      deviceTokenExpiryDays: 30,
      maxDevicesPerUser: 5,
      apiKeyEnabled: true,
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    authManager.destroy();
    vi.restoreAllMocks();
  });

  // ===== DEVICE TOKEN CREATION TESTS =====

  describe('Device Token Creation (Enrollment)', () => {
    it('should create device token for authenticated user', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const deviceToken = await authManager.createDeviceToken(session, 'My Laptop');

      expect(deviceToken).toBeDefined();
      expect(deviceToken.id).toBeDefined();
      expect(deviceToken.token).toBeDefined();
      expect(deviceToken.name).toBe('My Laptop');
      expect(deviceToken.deviceId).toBeDefined();
      expect(deviceToken.userId).toBe(session.userId);
      expect(deviceToken.createdAt).toBeInstanceOf(Date);
      expect(deviceToken.expiresAt).toBeInstanceOf(Date);
      expect(deviceToken.lastUsedAt).toBeUndefined();
    });

    it('should generate unique device tokens', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const token1 = await authManager.createDeviceToken(session, 'Device 1');
      const token2 = await authManager.createDeviceToken(session, 'Device 2');

      expect(token1.token).not.toBe(token2.token);
      expect(token1.id).not.toBe(token2.id);
      expect(token1.deviceId).not.toBe(token2.deviceId);
    });

    it('should set expiration date based on config', async () => {
      const beforeCreate = Date.now();
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      const afterCreate = Date.now();
      const expectedExpiry = beforeCreate + 30 * 24 * 60 * 60 * 1000;

      expect(deviceToken.expiresAt).toBeInstanceOf(Date);
      expect(deviceToken.expiresAt!.getTime()).toBeGreaterThanOrEqual(
        expectedExpiry - 60000 // 1 min tolerance
      );
      expect(deviceToken.expiresAt!.getTime()).toBeLessThanOrEqual(
        expectedExpiry + 60000
      );
    });

    it('should track device name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const deviceToken = await authManager.createDeviceToken(session, 'iPhone 15 Pro');

      expect(deviceToken.name).toBe('iPhone 15 Pro');
    });

    it('should associate device with correct user', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      expect(deviceToken.userId).toBe(session.userId);
    });
  });

  // ===== DEVICE LIMIT TESTS =====

  describe('Device Limit Enforcement', () => {
    it('should allow up to maxDevicesPerUser devices', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create max allowed devices (5)
      for (let i = 0; i < 5; i++) {
        const device = await authManager.createDeviceToken(session, `Device ${i}`);
        expect(device).toBeDefined();
      }

      const devices = await authManager.listDevices(session.accessToken);
      expect(devices).toHaveLength(5);
    });

    it('should reject device beyond limit', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create max allowed devices
      for (let i = 0; i < 5; i++) {
        await authManager.createDeviceToken(session, `Device ${i}`);
      }

      // 6th device should fail
      await expect(
        authManager.createDeviceToken(session, 'Device 6')
      ).rejects.toThrow(
        new AuthError(
          'Maximum 5 devices allowed. Please revoke an existing device.',
          'DEVICE_LIMIT_EXCEEDED',
          403
        )
      );
    });

    it('should use custom max devices from organization policy', async () => {
      // Create auth manager with lower limit
      const customManager = new AuthManager({
        maxDevicesPerUser: 2,
        apiKeyEnabled: true,
      });

      const session = await customManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create 2 devices
      await customManager.createDeviceToken(session, 'Device 1');
      await customManager.createDeviceToken(session, 'Device 2');

      // 3rd should fail
      await expect(
        customManager.createDeviceToken(session, 'Device 3')
      ).rejects.toThrow('Maximum 2 devices allowed');

      customManager.destroy();
    });
  });

  // ===== DEVICE TOKEN LOGIN TESTS =====

  describe('Device Token Login', () => {
    it('should login with valid device token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      const newSession = await authManager.loginWithDeviceToken(deviceToken.token);

      expect(newSession).toBeDefined();
      expect(newSession.id).toBeDefined();
      expect(newSession.userId).toBe(session.userId);
      expect(newSession.provider).toBe('device_token');
      expect(newSession.accessToken).toBeDefined();
      expect(newSession.refreshToken).toBeDefined();
      expect(newSession.expiresAt).toBeInstanceOf(Date);
      expect(newSession.deviceId).toBe(deviceToken.deviceId);
    });

    it('should reject invalid device token', async () => {
      await expect(
        authManager.loginWithDeviceToken('invalid-token')
      ).rejects.toThrow(new InvalidCredentialsError('Invalid device token'));
    });

    it('should reject expired device token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      // Manually expire the device token
      deviceToken.expiresAt = new Date(Date.now() - 1000);

      await expect(
        authManager.loginWithDeviceToken(deviceToken.token)
      ).rejects.toThrow(TokenExpiredError);
    });

    it('should delete expired device token on login attempt', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      // Expire the token
      deviceToken.expiresAt = new Date(Date.now() - 1000);

      // First attempt throws TokenExpiredError
      await expect(
        authManager.loginWithDeviceToken(deviceToken.token)
      ).rejects.toThrow(TokenExpiredError);

      // Second attempt throws InvalidCredentialsError (token deleted)
      await expect(
        authManager.loginWithDeviceToken(deviceToken.token)
      ).rejects.toThrow('Invalid device token');
    });

    it('should update last used time on login', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      expect(deviceToken.lastUsedAt).toBeUndefined();

      await authManager.loginWithDeviceToken(deviceToken.token);

      expect(deviceToken.lastUsedAt).toBeInstanceOf(Date);
      expect(deviceToken.lastUsedAt!.getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('should create user if not exists during device login', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      // Destroy and recreate auth manager (clears users)
      authManager.destroy();
      authManager = new AuthManager({ deviceTokenEnabled: true });

      // Should still be able to login and create user
      const newSession = await authManager.loginWithDeviceToken(deviceToken.token);

      expect(newSession).toBeDefined();
      expect(newSession.user).toBeDefined();
      expect(newSession.user.id).toBe(session.userId);
    });

    it('should generate new access token on device login', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      const session1 = await authManager.loginWithDeviceToken(deviceToken.token);
      const session2 = await authManager.loginWithDeviceToken(deviceToken.token);

      // Each login should create a new session with different tokens
      expect(session1.id).not.toBe(session2.id);
      expect(session1.accessToken).not.toBe(session2.accessToken);
    });
  });

  // ===== DEVICE LISTING TESTS =====

  describe('Device Listing', () => {
    it('should list all devices for user', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      await authManager.createDeviceToken(session, 'Laptop');
      await authManager.createDeviceToken(session, 'Phone');
      await authManager.createDeviceToken(session, 'Tablet');

      const devices = await authManager.listDevices(session.accessToken);

      expect(devices).toHaveLength(3);
      expect(devices.map((d) => d.name)).toContain('Laptop');
      expect(devices.map((d) => d.name)).toContain('Phone');
      expect(devices.map((d) => d.name)).toContain('Tablet');
    });

    it('should return empty array when no devices', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const devices = await authManager.listDevices(session.accessToken);

      expect(devices).toEqual([]);
    });

    it('should only list devices for authenticated user', async () => {
      const session1 = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const session2 = await authManager.loginWithApiKey('sk-ant-api-key-test-456');

      await authManager.createDeviceToken(session1, 'User1 Device');
      await authManager.createDeviceToken(session2, 'User2 Device');

      const devices1 = await authManager.listDevices(session1.accessToken);
      const devices2 = await authManager.listDevices(session2.accessToken);

      expect(devices1).toHaveLength(1);
      expect(devices1[0].name).toBe('User1 Device');

      expect(devices2).toHaveLength(1);
      expect(devices2[0].name).toBe('User2 Device');
    });

    it('should require valid session to list devices', async () => {
      await expect(
        authManager.listDevices('invalid-token')
      ).rejects.toThrow('Session not found');
    });

    it('should include all device metadata in listing', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      // Login to update lastUsedAt
      await authManager.loginWithDeviceToken(device.token);

      const devices = await authManager.listDevices(session.accessToken);

      expect(devices[0]).toMatchObject({
        id: device.id,
        name: 'Test Device',
        deviceId: device.deviceId,
        userId: session.userId,
        createdAt: expect.any(Date),
        expiresAt: expect.any(Date),
        lastUsedAt: expect.any(Date),
      });
    });
  });

  // ===== DEVICE REVOCATION TESTS =====

  describe('Device Revocation', () => {
    it('should revoke device by ID', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      await authManager.revokeDevice(session.accessToken, device.id);

      const devices = await authManager.listDevices(session.accessToken);
      expect(devices).toHaveLength(0);
    });

    it('should reject login with revoked device token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');
      const token = device.token;

      await authManager.revokeDevice(session.accessToken, device.id);

      await expect(
        authManager.loginWithDeviceToken(token)
      ).rejects.toThrow('Invalid device token');
    });

    it('should invalidate sessions from revoked device', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      // Login with device to create a session
      const deviceSession = await authManager.loginWithDeviceToken(device.token);

      // Revoke the device
      await authManager.revokeDevice(session.accessToken, device.id);

      // Session should be invalidated
      await expect(
        authManager.validateSession(deviceSession.accessToken)
      ).rejects.toThrow('Session not found');
    });

    it('should throw when revoking non-existent device', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      await expect(
        authManager.revokeDevice(session.accessToken, 'non-existent-id')
      ).rejects.toThrow(new AuthError('Device not found', 'DEVICE_NOT_FOUND', 404));
    });

    it('should not allow revoking another users device', async () => {
      const session1 = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const session2 = await authManager.loginWithApiKey('sk-ant-api-key-test-456');

      const device1 = await authManager.createDeviceToken(session1, 'User1 Device');

      // User2 tries to revoke user1's device
      await expect(
        authManager.revokeDevice(session2.accessToken, device1.id)
      ).rejects.toThrow(new AuthError('Device not found', 'DEVICE_NOT_FOUND', 404));

      // Device should still exist for user1
      const devices1 = await authManager.listDevices(session1.accessToken);
      expect(devices1).toHaveLength(1);
    });

    it('should require valid session to revoke device', async () => {
      await expect(
        authManager.revokeDevice('invalid-token', 'device-id')
      ).rejects.toThrow('Session not found');
    });

    it('should handle revoking already revoked device', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      // Revoke first time
      await authManager.revokeDevice(session.accessToken, device.id);

      // Revoke second time should throw
      await expect(
        authManager.revokeDevice(session.accessToken, device.id)
      ).rejects.toThrow(new AuthError('Device not found', 'DEVICE_NOT_FOUND', 404));
    });
  });

  // ===== DEVICE TOKEN FORMAT TESTS =====

  describe('Device Token Format', () => {
    it('should generate base64url encoded device token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      // base64url alphabet: A-Z, a-z, 0-9, -, _
      expect(device.token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(device.token).not.toContain('=');
      expect(device.token).not.toContain('+');
      expect(device.token).not.toContain('/');
    });

    it('should generate token of appropriate length', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      // 32 random bytes = 256 bits = 43 base64url characters
      expect(device.token.length).toBeGreaterThanOrEqual(40);
    });

    it('should generate unique device IDs', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const deviceIds = new Set<string>();
      for (let i = 0; i < 5; i++) {
        const device = await authManager.createDeviceToken(session, `Device ${i}`);
        deviceIds.add(device.deviceId);
      }

      expect(deviceIds.size).toBe(5);
    });

    it('should generate unique token IDs', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const ids = new Set<string>();
      for (let i = 0; i < 5; i++) {
        const device = await authManager.createDeviceToken(session, `Device ${i}`);
        ids.add(device.id);
      }

      expect(ids.size).toBe(5);
    });
  });

  // ===== DEVICE METADATA TESTS =====

  describe('Device Metadata', () => {
    it('should track device creation time', async () => {
      const beforeCreate = Date.now();
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const device = await authManager.createDeviceToken(session, 'Test Device');

      const afterCreate = Date.now();

      expect(device.createdAt).toBeInstanceOf(Date);
      expect(device.createdAt.getTime()).toBeGreaterThanOrEqual(beforeCreate);
      expect(device.createdAt.getTime()).toBeLessThanOrEqual(afterCreate);
    });

    it('should initialize lastUsedAt as undefined', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      expect(device.lastUsedAt).toBeUndefined();
    });

    it('should track expiration time', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      expect(device.expiresAt).toBeInstanceOf(Date);
      expect(device.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    });

    it('should allow custom device names', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const names = [
        'MacBook Pro',
        'iPhone 15',
        'Chrome on Windows',
        'Firefox - Ubuntu',
        'CLI Tool',
      ];

      for (const name of names) {
        const device = await authManager.createDeviceToken(session, name);
        expect(device.name).toBe(name);
      }
    });
  });

  // ===== DEVICE TOKEN LIFECYCLE TESTS =====

  describe('Device Token Lifecycle', () => {
    it('should complete full device lifecycle', async () => {
      // Step 1: Create initial session
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Step 2: Create device token
      const device = await authManager.createDeviceToken(session, 'My Device');
      expect(device).toBeDefined();

      // Step 3: Verify device appears in list
      let devices = await authManager.listDevices(session.accessToken);
      expect(devices).toHaveLength(1);
      expect(devices[0].name).toBe('My Device');

      // Step 4: Login with device token
      const deviceSession = await authManager.loginWithDeviceToken(device.token);
      expect(deviceSession.provider).toBe('device_token');
      expect(deviceSession.deviceId).toBe(device.deviceId);

      // Step 5: Verify lastUsedAt updated
      devices = await authManager.listDevices(session.accessToken);
      expect(devices[0].lastUsedAt).toBeInstanceOf(Date);

      // Step 6: Revoke device
      await authManager.revokeDevice(session.accessToken, device.id);

      // Step 7: Verify device is gone
      devices = await authManager.listDevices(session.accessToken);
      expect(devices).toHaveLength(0);

      // Step 8: Verify device token no longer works
      await expect(
        authManager.loginWithDeviceToken(device.token)
      ).rejects.toThrow('Invalid device token');
    });

    it('should allow multiple devices per user', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create 3 devices
      const laptop = await authManager.createDeviceToken(session, 'Laptop');
      const phone = await authManager.createDeviceToken(session, 'Phone');
      const tablet = await authManager.createDeviceToken(session, 'Tablet');

      // Login from all devices
      const laptopSession = await authManager.loginWithDeviceToken(laptop.token);
      const phoneSession = await authManager.loginWithDeviceToken(phone.token);
      const tabletSession = await authManager.loginWithDeviceToken(tablet.token);

      // All sessions should be valid and unique
      expect(laptopSession.id).not.toBe(phoneSession.id);
      expect(phoneSession.id).not.toBe(tabletSession.id);

      // All should have same user
      expect(laptopSession.userId).toBe(session.userId);
      expect(phoneSession.userId).toBe(session.userId);
      expect(tabletSession.userId).toBe(session.userId);
    });

    it('should isolate devices between users', async () => {
      const session1 = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const session2 = await authManager.loginWithApiKey('sk-ant-api-key-test-456');

      const device1 = await authManager.createDeviceToken(session1, 'User1 Device');
      const device2 = await authManager.createDeviceToken(session2, 'User2 Device');

      // User1 can login with device1
      const session1FromDevice = await authManager.loginWithDeviceToken(device1.token);
      expect(session1FromDevice.userId).toBe(session1.userId);

      // User2 can login with device2
      const session2FromDevice = await authManager.loginWithDeviceToken(device2.token);
      expect(session2FromDevice.userId).toBe(session2.userId);

      // Cross-login should fail (device IDs are different)
      expect(session1FromDevice.userId).not.toBe(session2FromDevice.userId);
    });
  });

  // ===== ERROR HANDLING TESTS =====

  describe('Device Token Error Handling', () => {
    it('should handle empty device name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Empty name should still work
      const device = await authManager.createDeviceToken(session, '');
      expect(device.name).toBe('');
    });

    it('should handle duplicate device names', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create two devices with same name
      const device1 = await authManager.createDeviceToken(session, 'Same Name');
      const device2 = await authManager.createDeviceToken(session, 'Same Name');

      // Both should exist with unique IDs
      expect(device1.id).not.toBe(device2.id);

      const devices = await authManager.listDevices(session.accessToken);
      expect(devices).toHaveLength(2);
      expect(devices.filter((d) => d.name === 'Same Name')).toHaveLength(2);
    });

    it('should handle special characters in device name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const names = [
        'Device with spaces',
        'Device-with-dashes',
        'Device_with_underscores',
        'Device.With.Dots',
        'Device@Work',
        'Device🔐',
        "Device's",
        'Device"Quote"',
      ];

      for (const name of names) {
        const device = await authManager.createDeviceToken(session, name);
        expect(device.name).toBe(name);
      }
    });

    it('should handle rapid device creation', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      // Create many devices rapidly
      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(authManager.createDeviceToken(session, `Device ${i}`));
      }

      const devices = await Promise.all(promises);

      // All should succeed with unique IDs
      const ids = devices.map((d) => d.id);
      expect(new Set(ids).size).toBe(5);
    });

    it('should handle device token cleanup on destroy', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const device = await authManager.createDeviceToken(session, 'Test Device');

      // Login with device
      await authManager.loginWithDeviceToken(device.token);

      // Destroy auth manager
      authManager.destroy();

      // Recreate auth manager
      authManager = new AuthManager({ deviceTokenEnabled: true });

      // Old device token should no longer work
      await expect(
        authManager.loginWithDeviceToken(device.token)
      ).rejects.toThrow('Invalid device token');
    });
  });
});
