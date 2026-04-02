/**
 * Challenge Manager - Coding challenges and achievements system
 */

import type {
  FlowNexusConfig,
  Challenge,
  ChallengeSubmission,
  ChallengeDifficulty,
  ChallengeCategory,
  LeaderboardEntry,
  Achievement,
  TestResult,
  ApiResponse,
  PaginatedResponse,
} from "../types.js";
import { EventEmitter } from "../utils/event-emitter.js";
import { fetchWithRetry, createAuthHeaders, buildUrl } from "../utils/http.js";

export class ChallengeManager extends EventEmitter {
  private config: Required<FlowNexusConfig>;
  private activeSubmissions: Map<string, ChallengeSubmission> = new Map();

  constructor(config: Required<FlowNexusConfig>) {
    super();
    this.config = config;
  }

  /**
   * List available challenges
   */
  async listChallenges(options?: {
    difficulty?: ChallengeDifficulty;
    category?: ChallengeCategory;
    status?: "active" | "completed" | "locked";
    limit?: number;
    offset?: number;
  }): Promise<Challenge[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/challenges", {
        difficulty: options?.difficulty,
        category: options?.category,
        status: options?.status,
        limit: options?.limit,
        offset: options?.offset,
      }),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to list challenges");
    }

    const result: PaginatedResponse<Challenge> = await response.json();
    return result.data || [];
  }

  /**
   * Get challenge details
   */
  async getChallenge(challengeId: string): Promise<Challenge> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/challenges/${challengeId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get challenge");
    }

    const result: ApiResponse<Challenge> = await response.json();
    return result.data!;
  }

  /**
   * Submit challenge solution
   */
  async submitChallenge(
    challengeId: string,
    code: string,
    language: string
  ): Promise<ChallengeSubmission> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/challenges/${challengeId}/submit`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({
          code,
          language,
        }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to submit challenge");
    }

    const result: ApiResponse<ChallengeSubmission> = await response.json();
    const submission = result.data!;
    this.activeSubmissions.set(submission.id, submission);

    this.emit("challenge:submitted", { challengeId, submission });
    return submission;
  }

  /**
   * Get submission status
   */
  async getSubmission(submissionId: string): Promise<ChallengeSubmission> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/submissions/${submissionId}`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get submission");
    }

    const result: ApiResponse<ChallengeSubmission> = await response.json();
    this.activeSubmissions.set(submissionId, result.data!);
    return result.data!;
  }

  /**
   * Get leaderboard
   */
  async getLeaderboard(options?: {
    type?: "global" | "weekly" | "monthly" | "challenge";
    challengeId?: string;
    limit?: number;
  }): Promise<LeaderboardEntry[]> {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/leaderboard", {
        type: options?.type,
        challenge_id: options?.challengeId,
        limit: options?.limit,
      }),
      {
        method: "GET",
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get leaderboard");
    }

    const result: ApiResponse<LeaderboardEntry[]> = await response.json();
    return result.data || [];
  }

  /**
   * List user achievements
   */
  async listAchievements(userId: string, options?: { category?: string }): Promise<Achievement[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/users/${userId}/achievements`,
        { category: options?.category }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to list achievements");
    }

    const result: ApiResponse<Achievement[]> = await response.json();
    return result.data || [];
  }

  /**
   * Get user stats
   */
  async getUserStats(userId: string): Promise<{
    challengesCompleted: number;
    totalSubmissions: number;
    successRate: number;
    averageExecutionTime: number;
    rank: number;
    totalCreditsEarned: number;
    streak: number;
    favoriteLanguage: string;
    skillLevel: string;
  }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/users/${userId}/stats`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get user stats");
    }

    const result: ApiResponse<{
      challengesCompleted: number;
      totalSubmissions: number;
      successRate: number;
      averageExecutionTime: number;
      rank: number;
      totalCreditsEarned: number;
      streak: number;
      favoriteLanguage: string;
      skillLevel: string;
    }> = await response.json();
    return result.data!;
  }

  /**
   * Mark challenge as complete (manual completion for non-code challenges)
   */
  async markComplete(
    challengeId: string,
    submissionData?: {
      passedTests?: number;
      totalTests?: number;
      executionTime?: number;
      memoryUsage?: number;
    }
  ): Promise<{ success: boolean; creditsEarned: number }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/challenges/${challengeId}/complete`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify(submissionData),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to mark challenge complete");
    }

    const result: ApiResponse<{ success: boolean; creditsEarned: number }> =
      await response.json();
    this.emit("challenge:completed", {
      challengeId,
      creditsEarned: result.data!.creditsEarned,
    });
    return result.data!;
  }

  /**
   * Get daily challenge
   */
  async getDailyChallenge(): Promise<Challenge> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/challenges/daily"),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get daily challenge");
    }

    const result: ApiResponse<Challenge> = await response.json();
    return result.data!;
  }

  /**
   * Get challenge hints
   */
  async getHints(challengeId: string): Promise<string[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/challenges/${challengeId}/hints`),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get hints");
    }

    const result: ApiResponse<string[]> = await response.json();
    return result.data || [];
  }

  /**
   * Get challenge solution (only for completed challenges)
   */
  async getSolution(
    challengeId: string,
    language?: string
  ): Promise<{ code: string; explanation: string }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        `/challenges/${challengeId}/solution`,
        { language }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get solution");
    }

    const result: ApiResponse<{ code: string; explanation: string }> =
      await response.json();
    return result.data!;
  }

  /**
   * Run tests locally (dry run before submission)
   */
  async runTests(
    challengeId: string,
    code: string,
    language: string
  ): Promise<TestResult[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/challenges/${challengeId}/test`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
        body: JSON.stringify({ code, language, dry_run: true }),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to run tests");
    }

    const result: ApiResponse<TestResult[]> = await response.json();
    return result.data || [];
  }

  /**
   * Get challenge categories
   */
  async getCategories(): Promise<
    Array<{ id: string; name: string; description: string; challengeCount: number }>
  > {
    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, "/challenges/categories"),
      {
        method: "GET",
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get categories");
    }

    const result: ApiResponse<
      Array<{ id: string; name: string; description: string; challengeCount: number }>
    > = await response.json();
    return result.data || [];
  }

  /**
   * Get recommended challenges based on skill level
   */
  async getRecommendedChallenges(options?: {
    limit?: number;
    difficulty?: ChallengeDifficulty;
  }): Promise<Challenge[]> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(
        this.config.baseUrl,
        "/challenges/recommended",
        {
          limit: options?.limit,
          difficulty: options?.difficulty,
        }
      ),
      {
        method: "GET",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to get recommended challenges");
    }

    const result: ApiResponse<Challenge[]> = await response.json();
    return result.data || [];
  }

  /**
   * Claim achievement reward
   */
  async claimAchievement(achievementId: string): Promise<{ credits: number }> {
    const token = this.config.apiKey;
    if (!token) {
      throw new Error("Authentication required");
    }

    const response = await fetchWithRetry(
      buildUrl(this.config.baseUrl, `/achievements/${achievementId}/claim`),
      {
        method: "POST",
        headers: createAuthHeaders(token),
      },
      this.config.retries
    );

    if (!response.ok) {
      throw new Error("Failed to claim achievement");
    }

    const result: ApiResponse<{ credits: number }> = await response.json();
    this.emit("challenge:achievementClaimed", {
      achievementId,
      credits: result.data!.credits,
    });
    return result.data!;
  }

  /**
   * Get active submission (cached)
   */
  getActiveSubmission(submissionId: string): ChallengeSubmission | undefined {
    return this.activeSubmissions.get(submissionId);
  }

  /**
   * Get all active submissions (cached)
   */
  getAllActiveSubmissions(): ChallengeSubmission[] {
    return Array.from(this.activeSubmissions.values());
  }

  /**
   * Clear cached submission
   */
  clearSubmission(submissionId: string): void {
    this.activeSubmissions.delete(submissionId);
  }
}
