/**
 * Auth API Routes for mRoute API Server
 * Handles authentication endpoints
 */

import type { IncomingMessage } from "node:http";
import type { AuthManager, LoginRequest, TokenRefreshRequest, LogoutRequest, Permission } from "@mroute/core";

export function getAuthToken(req: IncomingMessage): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader) return undefined;

  const parts = authHeader.split(" ");
  if (parts.length === 2 && parts[0]!.toLowerCase() === "bearer") {
    return parts[1];
  }
  return undefined;
}

export interface AuthRouteResult {
  status: number;
  body: unknown;
}

export async function handleAuthRoutes(
  url: string,
  method: string,
  body: string,
  authManager: AuthManager,
  host: string,
  port: number,
  req: IncomingMessage
): Promise<AuthRouteResult | null> {
  // POST /api/auth/login - Initiate OAuth login
  if (url === "/api/auth/login" && method === "POST") {
    const payload = parseRequestBody(body) as Record<string, unknown>;
    const loginRequest: LoginRequest = {
      provider: (payload.provider as "anthropic" | "sso" | "api_key" | "device_token") || "anthropic",
      redirectUri: (payload.redirectUri as string) || `http://${host}:${port}/api/auth/callback`,
    };

    const loginResponse = await authManager.initiateLogin(loginRequest);

    return { status: 200, body: loginResponse };
  }

  // GET /api/auth/callback - OAuth callback
  if (url === "/api/auth/callback" && method === "GET") {
    const urlObj = new URL(url, `http://${host}:${port}`);
    const code = urlObj.searchParams.get("code");
    const state = urlObj.searchParams.get("state");
    const error = urlObj.searchParams.get("error");

    if (error) {
      return { status: 400, body: { error: "OAuth error", details: error } };
    }
    if (!code || !state) {
      return { status: 400, body: { error: "Missing code or state parameter" } };
    }

    const redirectUri = `http://${host}:${port}/api/auth/callback`;

    try {
      const session = await authManager.handleOAuthCallback(
        "anthropic",
        { code, state },
        redirectUri,
        req.socket.remoteAddress,
        req.headers["user-agent"]
      );

      return {
        status: 200,
        body: {
          success: true,
          session: {
            id: session.id,
            user: session.user,
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
            expiresAt: session.expiresAt,
            provider: session.provider,
          },
        },
      };
    } catch (authError) {
      return {
        status: 401,
        body: {
          error: authError instanceof Error ? authError.message : "Authentication failed",
        },
      };
    }
  }

  // POST /api/auth/logout - Logout
  if (url === "/api/auth/logout" && method === "POST") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const logoutRequest: LogoutRequest = {
      allDevices: payload.allDevices === true,
    };

    try {
      const session = await authManager.validateSession(token);
      await authManager.logout(session.id, logoutRequest.allDevices);
      return { status: 200, body: { success: true, message: "Logged out successfully" } };
    } catch {
      return { status: 401, body: { error: "Invalid session" } };
    }
  }

  // GET /api/auth/status - Auth status
  if (url === "/api/auth/status" && method === "GET") {
    const token = getAuthToken(req);
    const status = await authManager.getStatus(token);
    return { status: 200, body: status };
  }

  // POST /api/auth/token - Token refresh
  if (url === "/api/auth/token" && method === "POST") {
    const payload = parseRequestBody(body) as Record<string, unknown>;
    const refreshRequest: TokenRefreshRequest = {
      refreshToken: payload.refreshToken as string,
    };

    if (!refreshRequest.refreshToken) {
      return { status: 400, body: { error: "Missing refresh token" } };
    }

    try {
      const tokenPair = await authManager.refreshToken(refreshRequest);
      return { status: 200, body: tokenPair };
    } catch (authError) {
      return {
        status: 401,
        body: { error: authError instanceof Error ? authError.message : "Token refresh failed" },
      };
    }
  }

  // GET /api/auth/profile - User profile
  if (url === "/api/auth/profile" && method === "GET") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    try {
      const session = await authManager.validateSession(token);
      return {
        status: 200,
        body: {
          user: session.user,
          organization: session.user.organization,
          permissions: session.user.permissions,
          session: {
            id: session.id,
            expiresAt: session.expiresAt,
            provider: session.provider,
          },
        },
      };
    } catch {
      return { status: 401, body: { error: "Invalid or expired session" } };
    }
  }

  // POST /api/auth/apikey - Create API key
  if (url === "/api/auth/apikey" && method === "POST") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const name = payload.name as string;
    const permissions = (payload.permissions as Permission[]) || [];

    if (!name) {
      return { status: 400, body: { error: "Missing name for API key" } };
    }

    try {
      const apiKey = await authManager.createApiKey(token, name, permissions);
      return {
        status: 201,
        body: {
          id: apiKey.id,
          name: apiKey.name,
          key: apiKey.key,
          prefix: apiKey.prefix,
          createdAt: apiKey.createdAt,
        },
      };
    } catch (authError) {
      return {
        status: 400,
        body: { error: authError instanceof Error ? authError.message : "Failed to create API key" },
      };
    }
  }

  // GET /api/auth/apikeys - List API keys
  if (url === "/api/auth/apikeys" && method === "GET") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    try {
      const keys = await authManager.listApiKeys(token);
      return {
        status: 200,
        body: {
          keys: keys.map((k) => ({
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            createdAt: k.createdAt,
            expiresAt: k.expiresAt,
            lastUsedAt: k.lastUsedAt,
            permissions: k.permissions,
          })),
        },
      };
    } catch {
      return { status: 401, body: { error: "Invalid session" } };
    }
  }

  // POST /api/auth/apikeys/:id/revoke - Revoke API key
  if (url.startsWith("/api/auth/apikeys/") && url.endsWith("/revoke") && method === "POST") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    const keyId = url.split("/")[4];
    if (!keyId) {
      return { status: 400, body: { error: "Missing API key ID" } };
    }

    try {
      await authManager.revokeApiKey(token, keyId);
      return { status: 200, body: { success: true, message: "API key revoked" } };
    } catch (authError) {
      return {
        status: 400,
        body: { error: authError instanceof Error ? authError.message : "Failed to revoke API key" },
      };
    }
  }

  // GET /api/auth/accounts - List accounts
  if (url === "/api/auth/accounts" && method === "GET") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    try {
      const accounts = await authManager.listAccounts(token);
      return { status: 200, body: { accounts } };
    } catch {
      return { status: 401, body: { error: "Invalid session" } };
    }
  }

  // POST /api/auth/switch - Switch account
  if (url === "/api/auth/switch" && method === "POST") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const accountId = payload.accountId as string;

    if (!accountId) {
      return { status: 400, body: { error: "Missing accountId" } };
    }

    try {
      const newSession = await authManager.switchAccount(token, accountId);
      return {
        status: 200,
        body: {
          success: true,
          session: {
            id: newSession.id,
            user: newSession.user,
            accessToken: newSession.accessToken,
            refreshToken: newSession.refreshToken,
            expiresAt: newSession.expiresAt,
            provider: newSession.provider,
          },
        },
      };
    } catch (authError) {
      return {
        status: 400,
        body: { error: authError instanceof Error ? authError.message : "Failed to switch account" },
      };
    }
  }

  // POST /api/auth/device - Create device token
  if (url === "/api/auth/device" && method === "POST") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    const payload = parseRequestBody(body) as Record<string, unknown>;
    const deviceName = payload.name as string;

    if (!deviceName) {
      return { status: 400, body: { error: "Missing device name" } };
    }

    try {
      const session = await authManager.validateSession(token);
      const deviceToken = await authManager.createDeviceToken(session, deviceName);
      return {
        status: 201,
        body: {
          id: deviceToken.id,
          token: deviceToken.token,
          name: deviceToken.name,
          deviceId: deviceToken.deviceId,
          expiresAt: deviceToken.expiresAt,
        },
      };
    } catch (authError) {
      return {
        status: 400,
        body: { error: authError instanceof Error ? authError.message : "Failed to create device token" },
      };
    }
  }

  // GET /api/auth/devices - List devices
  if (url === "/api/auth/devices" && method === "GET") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    try {
      const devices = await authManager.listDevices(token);
      return {
        status: 200,
        body: {
          devices: devices.map((d) => ({
            id: d.id,
            name: d.name,
            deviceId: d.deviceId,
            createdAt: d.createdAt,
            expiresAt: d.expiresAt,
            lastUsedAt: d.lastUsedAt,
          })),
        },
      };
    } catch {
      return { status: 401, body: { error: "Invalid session" } };
    }
  }

  // POST /api/auth/devices/:id/revoke - Revoke device
  if (url.startsWith("/api/auth/devices/") && url.endsWith("/revoke") && method === "POST") {
    const token = getAuthToken(req);
    if (!token) {
      return { status: 401, body: { error: "Unauthorized" } };
    }

    const deviceId = url.split("/")[4];
    if (!deviceId) {
      return { status: 400, body: { error: "Missing device ID" } };
    }

    try {
      await authManager.revokeDevice(token, deviceId);
      return { status: 200, body: { success: true, message: "Device revoked" } };
    } catch (authError) {
      return {
        status: 400,
        body: { error: authError instanceof Error ? authError.message : "Failed to revoke device" },
      };
    }
  }

  // POST /api/auth/apikey/login - Login with API key
  if (url === "/api/auth/apikey/login" && method === "POST") {
    const payload = parseRequestBody(body) as Record<string, unknown>;
    const apiKey = payload.apiKey as string;

    if (!apiKey) {
      return { status: 400, body: { error: "Missing API key" } };
    }

    try {
      const session = await authManager.loginWithApiKey(
        apiKey,
        req.socket.remoteAddress,
        req.headers["user-agent"]
      );
      return {
        status: 200,
        body: {
          success: true,
          session: {
            id: session.id,
            user: session.user,
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
            expiresAt: session.expiresAt,
            provider: session.provider,
          },
        },
      };
    } catch (authError) {
      return {
        status: 401,
        body: { error: authError instanceof Error ? authError.message : "Authentication failed" },
      };
    }
  }

  // POST /api/auth/device/login - Login with device token
  if (url === "/api/auth/device/login" && method === "POST") {
    const payload = parseRequestBody(body) as Record<string, unknown>;
    const deviceToken = payload.deviceToken as string;

    if (!deviceToken) {
      return { status: 400, body: { error: "Missing device token" } };
    }

    try {
      const session = await authManager.loginWithDeviceToken(
        deviceToken,
        req.socket.remoteAddress,
        req.headers["user-agent"]
      );
      return {
        status: 200,
        body: {
          success: true,
          session: {
            id: session.id,
            user: session.user,
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
            expiresAt: session.expiresAt,
            provider: session.provider,
          },
        },
      };
    } catch (authError) {
      return {
        status: 401,
        body: { error: authError instanceof Error ? authError.message : "Authentication failed" },
      };
    }
  }

  return null; // Not an auth route
}

function parseRequestBody(body: string | undefined): unknown {
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    return {};
  }
}
