/**
 * Payment Manager - Credits, payments, and subscription management
 */

import type {
  FlowNexusConfig,
  CreditBalance,
  Transaction,
  AutoRefillConfig,
  SubscriptionPlan,
  ApiResponse,
  PaginatedResponse,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl } from "../utils/http.js";

export class PaymentManager extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private balanceCache: CreditBalance | undefined;
  private cacheExpiry: number | undefined;

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
  }

  /**
   * Get credit balance
   */
  async getBalance(): Promise<CreditBalance> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    // Return cached balance if still valid (30 second cache)
    if (this.balanceCache && this.cacheExpiry && Date.now() < this.cacheExpiry) {
      return this.balanceCache;
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/balance"),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get balance");
    }

    const result: ApiResponse<CreditBalance> = await response.json();
    this.balanceCache = result.data!;
    this.cacheExpiry = Date.now() + 30000;
    return result.data!;
  }

  /**
   * Create payment link for purchasing credits
   */
  async createPaymentLink(amount: number): Promise<{ url: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/checkout"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({ amount }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to create payment link");
    }

    const result: ApiResponse<{ url: string }> = await response.json();
    this.emit("payment:checkoutCreated", { amount, url: result.data!.url });
    return result.data!;
  }

  /**
   * Configure auto-refill
   */
  async configureAutoRefill(config: {
    enabled: boolean;
    threshold?: number;
    amount?: number;
  }): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/auto-refill"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(config),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to configure auto-refill");
    }

    this.emit("payment:autoRefillConfigured", config);
  }

  /**
   * Get auto-refill configuration
   */
  async getAutoRefillConfig(): Promise<AutoRefillConfig> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/auto-refill"),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get auto-refill config");
    }

    const result: ApiResponse<AutoRefillConfig> = await response.json();
    return result.data!;
  }

  /**
   * Get transaction history
   */
  async getTransactions(options?: {
    limit?: number;
    offset?: number;
    type?: string;
  }): Promise<Transaction[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/transactions", {
        limit: options?.limit,
        offset: options?.offset,
        type: options?.type,
      }),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get transactions");
    }

    const result: PaginatedResponse<Transaction> = await response.json();
    return result.data || [];
  }

  /**
   * Get rUv token balance
   */
  async getRuvBalance(userId: string): Promise<{ balance: number; staked: number }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/payments/ruv/${userId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get rUv balance");
    }

    const result: ApiResponse<{ balance: number; staked: number }> =
      await response.json();
    return result.data!;
  }

  /**
   * Get rUv transaction history
   */
  async getRuvHistory(
    userId: string,
    options?: { limit?: number }
  ): Promise<
    Array<{
      id: string;
      amount: number;
      type: string;
      description: string;
      createdAt: string;
    }>
  > {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/payments/ruv/${userId}/history`,
        { limit: options?.limit }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get rUv history");
    }

    const result: ApiResponse<
      Array<{
        id: string;
        amount: number;
        type: string;
        description: string;
        createdAt: string;
      }>
    > = await response.json();
    return result.data || [];
  }

  /**
   * Get subscription plans
   */
  async getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/plans"),
      {
        method: "GET",
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get subscription plans");
    }

    const result: ApiResponse<SubscriptionPlan[]> = await response.json();
    return result.data || [];
  }

  /**
   * Subscribe to plan
   */
  async subscribe(tier: "pro" | "enterprise", paymentMethodId?: string): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/subscribe"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          tier,
          payment_method_id: paymentMethodId,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to subscribe");
    }

    this.emit("payment:subscribed", { tier });
  }

  /**
   * Cancel subscription
   */
  async cancelSubscription(): Promise<void> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/subscribe"),
      {
        method: "DELETE",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to cancel subscription");
    }

    this.emit("payment:subscriptionCancelled", {});
  }

  /**
   * Get current subscription
   */
  async getCurrentSubscription(): Promise<{
    tier: string;
    status: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
  }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/subscribe"),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get subscription");
    }

    const result: ApiResponse<{
      tier: string;
      status: string;
      currentPeriodEnd: string;
      cancelAtPeriodEnd: boolean;
    }> = await response.json();
    return result.data!;
  }

  /**
   * Estimate costs for an operation
   */
  async estimateCost(operation: {
    type: string;
    duration?: number;
    resources?: { cpu?: number; memory?: number; storage?: number };
  }): Promise<{ credits: number; usd: number }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/estimate"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(operation),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to estimate cost");
    }

    const result: ApiResponse<{ credits: number; usd: number }> =
      await response.json();
    return result.data!;
  }

  /**
   * Redeem promo code
   */
  async redeemPromoCode(code: string): Promise<{ credits: number; message: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/payments/redeem"),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({ code }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to redeem promo code");
    }

    const result: ApiResponse<{ credits: number; message: string }> =
      await response.json();

    // Invalidate cache
    this.balanceCache = undefined;
    this.cacheExpiry = undefined;

    this.emit("payment:promoRedeemed", { code, credits: result.data!.credits });
    return result.data!;
  }

  /**
   * Check if user has sufficient credits
   */
  async hasSufficientCredits(requiredCredits: number): Promise<boolean> {
    try {
      const balance = await this.getBalance();
      return balance.credits >= requiredCredits;
    } catch {
      return false;
    }
  }

  /**
   * Clear balance cache
   */
  clearCache(): void {
    this.balanceCache = undefined;
    this.cacheExpiry = undefined;
  }
}
