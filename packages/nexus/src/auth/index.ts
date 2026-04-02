/**
 * Auth Manager - Authentication and user management
 */

import type {
  FlowNexusConfig,
  UserProfile,
  UserRegistration,
  UserLogin,
  ApiResponse,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl } from "../utils/http.js";

export class AuthManager extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private currentUser: UserProfile | undefined;
  private token: string | undefined;

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
    this.token = config.apiKey;
  }

  /**
   * Register new user account
   */
  async register(
    email: string,
    password: string,
    fullName: string,
    username?: string
  ): Promise<UserProfile> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/register"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          username,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Registration failed");
    }

    const result: ApiResponse<UserProfile> = await response.json();
    this.currentUser = result.data;
    this.emit("registered", { user: this.currentUser });
    return result.data!;
  }

  /**
   * Login to existing account
   */
  async login(
    email: string,
    password: string
  ): Promise<{ user: UserProfile; token: string }> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/login"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Login failed");
    }

    const result: ApiResponse<{ user: UserProfile; token: string }> =
      await response.json();
    this.currentUser = result.data?.user;
    this.token = result.data?.token;
    this.emit("login", { user: this.currentUser });
    return result.data!;
  }

  /**
   * Logout current session
   */
  async logout(): Promise<void> {
    if (this.token) {
      await fetchWithRetry(
        buildUrl(this.config.baseUrl, "/auth/logout"),
        {
          method: "POST",
          headers: createAuthHeaders(this.token),
        },
        this.config.retries
      );
    }

    this.emit("logout", { user: this.currentUser });
    this.currentUser = undefined;
    this.token = undefined;
  }

  /**
   * Get current user profile
   */
  async getProfile(): Promise<UserProfile> {
    if (!this.token) {
      throw new Error("Not authenticated");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/profile"),
      {
        method: "GET",
        headers: createAuthHeaders(this.token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get profile");
    }

    const result: ApiResponse<UserProfile> = await response.json();
    this.currentUser = result.data;
    return result.data!;
  }

  /**
   * Update user profile
   */
  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    if (!this.token) {
      throw new Error("Not authenticated");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/profile"),
      {
        method: "PATCH",
        headers: createAuthHeaders(this.token),
        body: JSON.stringify(updates),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to update profile");
    }

    const result: ApiResponse<UserProfile> = await response.json();
    this.currentUser = result.data;
    this.emit("profileUpdated", { user: this.currentUser });
    return result.data!;
  }

  /**
   * Check authentication status
   */
  async checkAuth(): Promise<{ authenticated: boolean; user?: UserProfile }> {
    if (!this.token) {
      return { authenticated: false };
    }

    try {
      const user = await this.getProfile();
      return { authenticated: true, user };
    } catch {
      return { authenticated: false };
    }
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(email: string): Promise<void> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/reset-password"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Password reset request failed");
    }
  }

  /**
   * Verify email with token
   */
  async verifyEmail(token: string): Promise<void> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/verify-email"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      },
      this.config.retries
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || "Email verification failed");
    }

    this.emit("emailVerified", { user: this.currentUser });
  }

  /**
   * Upgrade user tier
   */
  async upgradeTier(tier: "pro" | "enterprise"): Promise<UserProfile> {
    if (!this.token) {
      throw new Error("Not authenticated");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/auth/upgrade"),
      {
        method: "POST",
        headers: createAuthHeaders(this.token),
        body: JSON.stringify({ tier }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Tier upgrade failed");
    }

    const result: ApiResponse<UserProfile> = await response.json();
    this.currentUser = result.data;
    this.emit("tierUpgraded", { user: this.currentUser, tier });
    return result.data!;
  }

  /**
   * Get current auth token
   */
  getToken(): string | undefined {
    return this.token;
  }

  /**
   * Get current user (cached)
   */
  getCurrentUser(): UserProfile | undefined {
    return this.currentUser;
  }

  /**
   * Check if authenticated
   */
  isAuthenticated(): boolean {
    return !!this.token;
  }
}
