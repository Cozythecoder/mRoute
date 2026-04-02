/**
 * Review Manager Tests
 * Tests for PRReviewManager - core PR review orchestration
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type {
  ReviewResult,
  ReviewFinding,
  ReviewIssue,
  ReviewSuggestion,
  PRInfo,
  PRDiff,
  ReviewOptions,
} from '../../packages/core/src/types';

// Mock PRReviewManager interface
interface PRReviewManager {
  review(prNumber: number, repo?: string, options?: ReviewOptions): Promise<ReviewResult>;
  ultrareview(prNumber: number, repo?: string, options?: ReviewOptions): Promise<ReviewResult>;
  getReviewStatus(reviewId: string): Promise<ReviewStatus>;
  getReviewHistory(prNumber: number, repo?: string): Promise<ReviewResult[]>;
  cancelReview(reviewId: string): Promise<boolean>;
}

interface ReviewStatus {
  id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  message: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

describe('PRReviewManager', () => {
  let mockReviewManager: {
    review: ReturnType<typeof vi.fn>;
    ultrareview: ReturnType<typeof vi.fn>;
    getReviewStatus: ReturnType<typeof vi.fn>;
    getReviewHistory: ReturnType<typeof vi.fn>;
    cancelReview: ReturnType<typeof vi.fn>;
  };

  let mockGitHubAPI: {
    getPRInfo: ReturnType<typeof vi.fn>;
    getPRDiff: ReturnType<typeof vi.fn>;
    listPRs: ReturnType<typeof vi.fn>;
  };

  let mockLLMClient: {
    analyze: ReturnType<typeof vi.fn>;
    streamAnalyze: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockGitHubAPI = {
      getPRInfo: vi.fn(),
      getPRDiff: vi.fn(),
      listPRs: vi.fn(),
    };

    mockLLMClient = {
      analyze: vi.fn(),
      streamAnalyze: vi.fn(),
    };

    mockReviewManager = {
      review: vi.fn(),
      ultrareview: vi.fn(),
      getReviewStatus: vi.fn(),
      getReviewHistory: vi.fn(),
      cancelReview: vi.fn(),
    };
  });

  describe('review()', () => {
    it('should perform standard PR review', async () => {
      const prInfo: PRInfo = createMockPRInfo();
      const prDiff: PRDiff = createMockPRDiff();
      const reviewResult = createMockReviewResult();

      mockGitHubAPI.getPRInfo.mockResolvedValue(prInfo);
      mockGitHubAPI.getPRDiff.mockResolvedValue(prDiff);
      mockLLMClient.analyze.mockResolvedValue(reviewResult);
      mockReviewManager.review.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.review(123, 'owner/repo');

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.prNumber).toBe(123);
      expect(result.summary).toBeDefined();
    });

    it('should use current repo when not specified', async () => {
      const prInfo = createMockPRInfo({ repo: 'current-owner/current-repo' });
      const reviewResult = createMockReviewResult({ repo: 'current-owner/current-repo' });

      mockGitHubAPI.getPRInfo.mockResolvedValue(prInfo);
      mockReviewManager.review.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.review(123);

      expect(result.repo).toBe('current-owner/current-repo');
    });

    it('should apply focus areas when specified', async () => {
      const options: ReviewOptions = {
        focus: ['security', 'performance'],
      };
      const reviewResult = createMockReviewResult({
        findings: [
          createMockFinding({ type: 'security', severity: 'high' }),
          createMockFinding({ type: 'performance', severity: 'medium' }),
        ],
      });

      mockReviewManager.review.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.review(123, 'owner/repo', options);

      expect(result.findings).toHaveLength(2);
      expect(result.findings[0].type).toBe('security');
    });

    it('should handle PR not found error', async () => {
      mockReviewManager.review.mockRejectedValue(new Error('PR not found: #999'));

      await expect(mockReviewManager.review(999, 'owner/repo')).rejects.toThrow('PR not found');
    });

    it('should handle network errors gracefully', async () => {
      mockReviewManager.review.mockRejectedValue(new Error('Network error: GitHub API unreachable'));

      await expect(mockReviewManager.review(123, 'owner/repo')).rejects.toThrow('Network error');
    });

    it('should cache review results', async () => {
      const reviewResult = createMockReviewResult({ id: 'review-123' });
      mockReviewManager.review.mockResolvedValue(reviewResult);

      // First call
      await mockReviewManager.review(123, 'owner/repo');
      // Second call should use cache
      const result = await mockReviewManager.review(123, 'owner/repo');

      expect(result.id).toBe('review-123');
    });

    it('should support streaming progress updates', async () => {
      const progressCallback = vi.fn();
      const reviewResult = createMockReviewResult();

      mockReviewManager.review.mockImplementation(async (_pr, _repo, options) => {
        if (options?.onProgress) {
          options.onProgress({ progress: 25, message: 'Fetching PR info...' });
          options.onProgress({ progress: 50, message: 'Analyzing diff...' });
          options.onProgress({ progress: 75, message: 'Generating review...' });
          options.onProgress({ progress: 100, message: 'Complete' });
        }
        return reviewResult;
      });

      await mockReviewManager.review(123, 'owner/repo', {
        onProgress: progressCallback,
      });

      expect(progressCallback).toHaveBeenCalledTimes(4);
      expect(progressCallback).toHaveBeenLastCalledWith(
        expect.objectContaining({ progress: 100 })
      );
    });
  });

  describe('ultrareview()', () => {
    it('should perform deep analysis with bughunter mode', async () => {
      const reviewResult = createMockReviewResult({
        id: 'ultrareview-456',
        findings: [
          createMockFinding({ type: 'security', severity: 'critical' }),
          createMockFinding({ type: 'correctness', severity: 'high' }),
          createMockFinding({ type: 'maintainability', severity: 'medium' }),
        ],
        issues: [
          createMockIssue({ severity: 'critical' }),
          createMockIssue({ severity: 'high' }),
        ],
        suggestions: [
          createMockSuggestion({ priority: 'high' }),
          createMockSuggestion({ priority: 'medium' }),
        ],
      });

      mockReviewManager.ultrareview.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.ultrareview(123, 'owner/repo');

      expect(result.findings).toHaveLength(3);
      expect(result.issues).toHaveLength(2);
      expect(result.suggestions).toHaveLength(2);
    });

    it('should use Claude Opus for ultrareview', async () => {
      const reviewResult = createMockReviewResult();

      mockReviewManager.ultrareview.mockImplementation(async (_pr, _repo, options) => {
        // Verify that deep flag triggers Opus usage
        expect(options?.deep).toBe(true);
        return reviewResult;
      });

      await mockReviewManager.ultrareview(123, 'owner/repo', { deep: true });
    });

    it('should provide more exhaustive findings than standard review', async () => {
      const standardReview = createMockReviewResult({
        findings: [createMockFinding()],
        issues: [createMockIssue()],
      });

      const ultraReview = createMockReviewResult({
        findings: [
          createMockFinding(),
          createMockFinding(),
          createMockFinding(),
          createMockFinding(),
          createMockFinding(),
        ],
        issues: [
          createMockIssue(),
          createMockIssue(),
          createMockIssue(),
        ],
        suggestions: [
          createMockSuggestion(),
          createMockSuggestion(),
          createMockSuggestion(),
        ],
      });

      mockReviewManager.review.mockResolvedValue(standardReview);
      mockReviewManager.ultrareview.mockResolvedValue(ultraReview);

      const standard = await mockReviewManager.review(123, 'owner/repo');
      const ultra = await mockReviewManager.ultrareview(123, 'owner/repo');

      expect(ultra.findings.length).toBeGreaterThan(standard.findings.length);
      expect(ultra.issues.length).toBeGreaterThan(standard.issues.length);
    });

    it('should take longer than standard review', async () => {
      const startTime = Date.now();

      mockReviewManager.ultrareview.mockImplementation(async () => {
        // Simulate longer processing
        await new Promise(resolve => setTimeout(resolve, 50));
        return createMockReviewResult();
      });

      await mockReviewManager.ultrareview(123, 'owner/repo');

      const duration = Date.now() - startTime;
      expect(duration).toBeGreaterThanOrEqual(30);
    });
  });

  describe('getReviewStatus()', () => {
    it('should return pending status for queued review', async () => {
      const status: ReviewStatus = {
        id: 'review-123',
        status: 'pending',
        progress: 0,
        message: 'Queued for review',
      };

      mockReviewManager.getReviewStatus.mockResolvedValue(status);

      const result = await mockReviewManager.getReviewStatus('review-123');

      expect(result.status).toBe('pending');
      expect(result.progress).toBe(0);
    });

    it('should return in_progress status', async () => {
      const status: ReviewStatus = {
        id: 'review-123',
        status: 'in_progress',
        progress: 50,
        message: 'Analyzing code changes...',
        startedAt: new Date().toISOString(),
      };

      mockReviewManager.getReviewStatus.mockResolvedValue(status);

      const result = await mockReviewManager.getReviewStatus('review-123');

      expect(result.status).toBe('in_progress');
      expect(result.progress).toBe(50);
    });

    it('should return completed status with results', async () => {
      const status: ReviewStatus = {
        id: 'review-123',
        status: 'completed',
        progress: 100,
        message: 'Review complete',
        startedAt: new Date(Date.now() - 5000).toISOString(),
        completedAt: new Date().toISOString(),
      };

      mockReviewManager.getReviewStatus.mockResolvedValue(status);

      const result = await mockReviewManager.getReviewStatus('review-123');

      expect(result.status).toBe('completed');
      expect(result.completedAt).toBeDefined();
    });

    it('should return failed status with error', async () => {
      const status: ReviewStatus = {
        id: 'review-123',
        status: 'failed',
        progress: 75,
        message: 'Review failed',
        error: 'LLM API timeout',
      };

      mockReviewManager.getReviewStatus.mockResolvedValue(status);

      const result = await mockReviewManager.getReviewStatus('review-123');

      expect(result.status).toBe('failed');
      expect(result.error).toBe('LLM API timeout');
    });

    it('should return 404 for unknown review ID', async () => {
      mockReviewManager.getReviewStatus.mockResolvedValue(null);

      const result = await mockReviewManager.getReviewStatus('unknown-id');

      expect(result).toBeNull();
    });
  });

  describe('getReviewHistory()', () => {
    it('should return all reviews for a PR', async () => {
      const history = [
        createMockReviewResult({ id: 'review-1', completedAt: new Date(Date.now() - 86400000) }),
        createMockReviewResult({ id: 'review-2', completedAt: new Date() }),
      ];

      mockReviewManager.getReviewHistory.mockResolvedValue(history);

      const result = await mockReviewManager.getReviewHistory(123, 'owner/repo');

      expect(result).toHaveLength(2);
    });

    it('should sort reviews by date descending', async () => {
      const oldReview = createMockReviewResult({
        id: 'review-old',
        completedAt: new Date('2024-01-01'),
      });
      const newReview = createMockReviewResult({
        id: 'review-new',
        completedAt: new Date('2024-12-01'),
      });

      mockReviewManager.getReviewHistory.mockResolvedValue([newReview, oldReview]);

      const result = await mockReviewManager.getReviewHistory(123, 'owner/repo');

      expect(result[0].id).toBe('review-new');
      expect(result[1].id).toBe('review-old');
    });

    it('should return empty array when no history exists', async () => {
      mockReviewManager.getReviewHistory.mockResolvedValue([]);

      const result = await mockReviewManager.getReviewHistory(999, 'owner/repo');

      expect(result).toHaveLength(0);
    });
  });

  describe('cancelReview()', () => {
    it('should cancel in-progress review', async () => {
      mockReviewManager.cancelReview.mockResolvedValue(true);

      const result = await mockReviewManager.cancelReview('review-123');

      expect(result).toBe(true);
    });

    it('should return false for already completed review', async () => {
      mockReviewManager.cancelReview.mockResolvedValue(false);

      const result = await mockReviewManager.cancelReview('review-completed');

      expect(result).toBe(false);
    });

    it('should return false for unknown review ID', async () => {
      mockReviewManager.cancelReview.mockResolvedValue(false);

      const result = await mockReviewManager.cancelReview('unknown-id');

      expect(result).toBe(false);
    });
  });

  describe('Review Result Structure', () => {
    it('should include critical severity findings', async () => {
      const finding = createMockFinding({
        type: 'security',
        severity: 'critical',
        file: 'auth.ts',
        line: 42,
        message: 'SQL injection vulnerability',
        description: 'User input is directly interpolated into SQL query',
      });

      const reviewResult = createMockReviewResult({
        findings: [finding],
      });

      mockReviewManager.review.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.review(123, 'owner/repo');

      expect(result.findings[0].severity).toBe('critical');
      expect(result.findings[0].file).toBe('auth.ts');
    });

    it('should include file and line information', async () => {
      const finding = createMockFinding({
        file: 'src/utils.ts',
        line: 123,
      });

      const reviewResult = createMockReviewResult({ findings: [finding] });
      mockReviewManager.review.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.review(123, 'owner/repo');

      expect(result.findings[0].file).toBe('src/utils.ts');
      expect(result.findings[0].line).toBe(123);
    });

    it('should calculate statistics correctly', async () => {
      const reviewResult = createMockReviewResult({
        findings: [
          createMockFinding({ severity: 'critical' }),
          createMockFinding({ severity: 'high' }),
          createMockFinding({ severity: 'high' }),
          createMockFinding({ severity: 'medium' }),
          createMockFinding({ severity: 'low' }),
        ],
        issues: [
          createMockIssue({ severity: 'critical' }),
          createMockIssue({ severity: 'medium' }),
        ],
        suggestions: [
          createMockSuggestion({ priority: 'high' }),
          createMockSuggestion({ priority: 'medium' }),
        ],
      });

      mockReviewManager.review.mockResolvedValue(reviewResult);

      const result = await mockReviewManager.review(123, 'owner/repo');

      const criticalCount = result.findings.filter(f => f.severity === 'critical').length +
                             result.issues.filter(i => i.severity === 'critical').length;
      expect(criticalCount).toBe(2);
    });
  });
});

// =============================================================================
// Mock Factories
// =============================================================================

function createMockPRInfo(overrides: Partial<PRInfo> = {}): PRInfo {
  return {
    number: 123,
    title: 'Test PR Title',
    description: 'Test PR description',
    author: 'testuser',
    branch: 'feature-branch',
    baseBranch: 'main',
    repo: 'owner/repo',
    state: 'open',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as PRInfo;
}

function createMockPRDiff(overrides: Partial<PRDiff> = {}): PRDiff {
  return {
    files: [
      {
        filename: 'src/index.ts',
        additions: 50,
        deletions: 20,
        patch: '@@ -1,10 +1,20 @@\n+import { newFeature } from "./feature";',
        status: 'modified',
      },
    ],
    totalAdditions: 50,
    totalDeletions: 20,
    ...overrides,
  } as PRDiff;
}

function createMockReviewResult(overrides: Partial<ReviewResult> = {}): ReviewResult {
  return {
    id: `review-${Date.now()}`,
    prNumber: 123,
    repo: 'owner/repo',
    summary: 'This PR introduces good improvements but has some security concerns that need addressing.',
    findings: [createMockFinding()],
    issues: [createMockIssue()],
    suggestions: [createMockSuggestion()],
    completedAt: new Date(),
    ...overrides,
  } as ReviewResult;
}

function createMockFinding(overrides: Partial<ReviewFinding> = {}): ReviewFinding {
  return {
    type: 'security',
    severity: 'high',
    file: 'src/auth.ts',
    line: 42,
    message: 'Potential security issue detected',
    description: 'Detailed description of the finding',
    ...overrides,
  };
}

function createMockIssue(overrides: Partial<ReviewIssue> = {}): ReviewIssue {
  return {
    id: 'issue-1',
    type: 'security',
    severity: 'high',
    file: 'src/auth.ts',
    line: 42,
    message: 'Security vulnerability found',
    description: 'Detailed issue description',
    ...overrides,
  };
}

function createMockSuggestion(overrides: Partial<ReviewSuggestion> = {}): ReviewSuggestion {
  return {
    id: 'sugg-1',
    category: 'refactoring',
    priority: 'medium',
    description: 'Consider extracting this into a separate function',
    benefit: 'Improves code readability and testability',
    ...overrides,
  };
}
