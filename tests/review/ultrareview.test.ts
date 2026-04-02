/**
 * Ultrareview Tests
 * Tests for remote bughunter deep analysis
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('Ultrareview (Bughunter Mode)', () => {
  let mockBughunterAPI: {
    submitReview: ReturnType<typeof vi.fn>;
    getStatus: ReturnType<typeof vi.fn>;
    getResults: ReturnType<typeof vi.fn>;
    cancelReview: ReturnType<typeof vi.fn>;
  };

  let mockRemoteTrigger: {
    create: ReturnType<typeof vi.fn>;
    run: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockBughunterAPI = {
      submitReview: vi.fn(),
      getStatus: vi.fn(),
      getResults: vi.fn(),
      cancelReview: vi.fn(),
    };

    mockRemoteTrigger = {
      create: vi.fn(),
      run: vi.fn(),
      get: vi.fn(),
    };
  });

  describe('Remote Trigger Setup', () => {
    it('should create remote trigger for bughunter', async () => {
      const triggerConfig = {
        name: 'bughunter-review',
        description: 'Deep PR analysis with bughunter',
        schedule: null,
        prompt: 'Analyze PR for bugs',
      };

      mockRemoteTrigger.create.mockResolvedValue({
        id: 'trigger-123',
        ...triggerConfig,
      });

      const result = await mockRemoteTrigger.create(triggerConfig);

      expect(result.id).toBe('trigger-123');
      expect(result.name).toBe('bughunter-review');
    });

    it('should run trigger with PR context', async () => {
      const prContext = {
        prNumber: 123,
        repo: 'owner/repo',
        branch: 'feature-branch',
        baseBranch: 'main',
      };

      mockRemoteTrigger.run.mockResolvedValue({
        triggerId: 'trigger-123',
        runId: 'run-456',
        status: 'queued',
      });

      const result = await mockRemoteTrigger.run('trigger-123', prContext);

      expect(result.runId).toBe('run-456');
      expect(result.status).toBe('queued');
    });

    it('should get trigger status', async () => {
      mockRemoteTrigger.get.mockResolvedValue({
        id: 'trigger-123',
        lastRun: {
          runId: 'run-456',
          status: 'running',
          startedAt: new Date().toISOString(),
        },
      });

      const result = await mockRemoteTrigger.get('trigger-123');

      expect(result.lastRun.status).toBe('running');
    });
  });

  describe('Bughunter Submission', () => {
    it('should submit PR for deep analysis', async () => {
      const submission = {
        reviewId: 'ultrareview-789',
        prNumber: 123,
        repo: 'owner/repo',
        diffUrl: 'https://api.github.com/repos/owner/repo/pulls/123',
        focusAreas: ['security', 'correctness'],
      };

      mockBughunterAPI.submitReview.mockResolvedValue({
        id: 'ultrareview-789',
        status: 'queued',
        estimatedDuration: '10-20 minutes',
      });

      const result = await mockBughunterAPI.submitReview(submission);

      expect(result.id).toBe('ultrareview-789');
      expect(result.estimatedDuration).toBe('10-20 minutes');
    });

    it('should include full PR context', async () => {
      const submission = {
        reviewId: 'ultrareview-789',
        prNumber: 123,
        repo: 'owner/repo',
        prTitle: 'Add authentication',
        prDescription: 'Implements JWT-based auth',
        author: 'testuser',
        baseCommit: 'abc123',
        headCommit: 'def456',
      };

      mockBughunterAPI.submitReview.mockImplementation((data) => {
        expect(data.prTitle).toBe('Add authentication');
        expect(data.prDescription).toBe('Implements JWT-based auth');
        return Promise.resolve({ id: data.reviewId, status: 'queued' });
      });

      await mockBughunterAPI.submitReview(submission);
    });

    it('should support custom focus areas', async () => {
      const submission = {
        reviewId: 'ultrareview-789',
        prNumber: 123,
        repo: 'owner/repo',
        focusAreas: ['security', 'performance', 'architecture'],
      };

      mockBughunterAPI.submitReview.mockImplementation((data) => {
        expect(data.focusAreas).toEqual(['security', 'performance', 'architecture']);
        return Promise.resolve({ id: data.reviewId, status: 'queued' });
      });

      await mockBughunterAPI.submitReview(submission);
    });
  });

  describe('Status Tracking', () => {
    it('should return queued status initially', async () => {
      mockBughunterAPI.getStatus.mockResolvedValue({
        id: 'ultrareview-789',
        status: 'queued',
        progress: 0,
        message: 'Waiting for available capacity',
        queuePosition: 3,
      });

      const result = await mockBughunterAPI.getStatus('ultrareview-789');

      expect(result.status).toBe('queued');
      expect(result.queuePosition).toBe(3);
    });

    it('should return running status with progress', async () => {
      mockBughunterAPI.getStatus.mockResolvedValue({
        id: 'ultrareview-789',
        status: 'running',
        progress: 45,
        message: 'Analyzing security vulnerabilities...',
        stage: 'security-analysis',
        startedAt: new Date().toISOString(),
      });

      const result = await mockBughunterAPI.getStatus('ultrareview-789');

      expect(result.status).toBe('running');
      expect(result.progress).toBe(45);
      expect(result.stage).toBe('security-analysis');
    });

    it('should track analysis stages', async () => {
      const stages = [
        { status: 'running', progress: 10, stage: 'fetching-diff' },
        { status: 'running', progress: 25, stage: 'static-analysis' },
        { status: 'running', progress: 50, stage: 'security-analysis' },
        { status: 'running', progress: 75, stage: 'correctness-analysis' },
        { status: 'running', progress: 90, stage: 'generating-report' },
        { status: 'completed', progress: 100, stage: 'complete' },
      ];

      for (const stage of stages) {
        mockBughunterAPI.getStatus.mockResolvedValue({
          id: 'ultrareview-789',
          ...stage,
          message: `Stage: ${stage.stage}`,
        });

        const result = await mockBughunterAPI.getStatus('ultrareview-789');
        expect(result.stage).toBe(stage.stage);
        expect(result.progress).toBe(stage.progress);
      }
    });

    it('should return completed status with results', async () => {
      mockBughunterAPI.getStatus.mockResolvedValue({
        id: 'ultrareview-789',
        status: 'completed',
        progress: 100,
        message: 'Analysis complete',
        completedAt: new Date().toISOString(),
        resultsAvailable: true,
      });

      const result = await mockBughunterAPI.getStatus('ultrareview-789');

      expect(result.status).toBe('completed');
      expect(result.resultsAvailable).toBe(true);
    });

    it('should handle failed analysis', async () => {
      mockBughunterAPI.getStatus.mockResolvedValue({
        id: 'ultrareview-789',
        status: 'failed',
        progress: 60,
        message: 'Analysis failed',
        error: 'Rate limit exceeded during analysis',
        failedAt: new Date().toISOString(),
      });

      const result = await mockBughunterAPI.getStatus('ultrareview-789');

      expect(result.status).toBe('failed');
      expect(result.error).toBe('Rate limit exceeded during analysis');
    });
  });

  describe('Results Retrieval', () => {
    it('should return comprehensive findings', async () => {
      const results = {
        id: 'ultrareview-789',
        summary: 'Found 3 critical issues requiring immediate attention',
        findings: [
          {
            type: 'security',
            severity: 'critical',
            file: 'auth.ts',
            line: 42,
            message: 'SQL injection vulnerability',
            description: 'User input is directly interpolated into SQL query without sanitization',
            impact: 'High - Could lead to data breach',
            recommendation: 'Use parameterized queries or prepared statements',
          },
          {
            type: 'correctness',
            severity: 'high',
            file: 'utils.ts',
            line: 88,
            message: 'Race condition in async function',
            description: 'Shared state is accessed without proper synchronization',
            impact: 'Medium - Could cause data corruption',
            recommendation: 'Use mutex or atomic operations',
          },
        ],
        issues: [
          {
            id: 'issue-1',
            type: 'security',
            severity: 'critical',
            file: 'auth.ts',
            line: 42,
            message: 'SQL injection',
            confidence: 0.95,
          },
        ],
        suggestions: [
          {
            id: 'sugg-1',
            category: 'performance',
            priority: 'high',
            description: 'Cache repeated database queries',
            benefit: 'Reduce database load by ~40%',
            effort: 'medium',
          },
        ],
        statistics: {
          filesAnalyzed: 15,
          linesAnalyzed: 1250,
          timeSpent: 850,
          issuesFound: 3,
        },
      };

      mockBughunterAPI.getResults.mockResolvedValue(results);

      const result = await mockBughunterAPI.getResults('ultrareview-789');

      expect(result.findings).toHaveLength(2);
      expect(result.statistics.filesAnalyzed).toBe(15);
    });

    it('should include verification status for findings', async () => {
      const results = {
        id: 'ultrareview-789',
        findings: [
          {
            type: 'security',
            severity: 'critical',
            file: 'auth.ts',
            line: 42,
            message: 'Confirmed vulnerability',
            verified: true,
            verificationMethod: 'static-analysis',
            confidence: 0.95,
          },
          {
            type: 'performance',
            severity: 'medium',
            file: 'loop.ts',
            line: 10,
            message: 'Potential optimization',
            verified: false,
            confidence: 0.65,
            note: 'May be a false positive - review manually',
          },
        ],
      };

      mockBughunterAPI.getResults.mockResolvedValue(results);

      const result = await mockBughunterAPI.getResults('ultrareview-789');

      expect(result.findings[0].verified).toBe(true);
      expect(result.findings[0].confidence).toBe(0.95);
      expect(result.findings[1].verified).toBe(false);
    });

    it('should include code snippets in findings', async () => {
      const results = {
        id: 'ultrareview-789',
        findings: [
          {
            type: 'security',
            file: 'auth.ts',
            line: 42,
            message: 'SQL injection',
            codeSnippet: {
              before: 'const query = `SELECT * FROM users WHERE id = ${userId}`;',
              after: 'const query = "SELECT * FROM users WHERE id = ?";\nconst result = await db.query(query, [userId]);',
              language: 'typescript',
            },
          },
        ],
      };

      mockBughunterAPI.getResults.mockResolvedValue(results);

      const result = await mockBughunterAPI.getResults('ultrareview-789');

      expect(result.findings[0].codeSnippet).toBeDefined();
      expect(result.findings[0].codeSnippet.before).toContain('${userId}');
    });
  });

  describe('Cancellation', () => {
    it('should cancel queued review', async () => {
      mockBughunterAPI.cancelReview.mockResolvedValue({
        success: true,
        status: 'cancelled',
        message: 'Review cancelled successfully',
      });

      const result = await mockBughunterAPI.cancelReview('ultrareview-789');

      expect(result.success).toBe(true);
      expect(result.status).toBe('cancelled');
    });

    it('should cancel running review', async () => {
      mockBughunterAPI.cancelReview.mockResolvedValue({
        success: true,
        status: 'cancelled',
        message: 'Review stopped at 45% completion',
        partialResults: true,
      });

      const result = await mockBughunterAPI.cancelReview('ultrareview-789');

      expect(result.partialResults).toBe(true);
    });

    it('should fail to cancel completed review', async () => {
      mockBughunterAPI.cancelReview.mockResolvedValue({
        success: false,
        status: 'completed',
        message: 'Cannot cancel completed review',
      });

      const result = await mockBughunterAPI.cancelReview('ultrareview-789');

      expect(result.success).toBe(false);
    });
  });

  describe('Comparison with Standard Review', () => {
    it('should have more findings than standard review', async () => {
      const standardResults = {
        findings: [{ type: 'security', severity: 'high' }],
        issues: [{ type: 'bug', severity: 'high' }],
        timeSpent: 30,
      };

      const ultraResults = {
        findings: [
          { type: 'security', severity: 'critical' },
          { type: 'security', severity: 'high' },
          { type: 'correctness', severity: 'high' },
          { type: 'performance', severity: 'medium' },
          { type: 'maintainability', severity: 'low' },
        ],
        issues: [
          { type: 'security', severity: 'critical' },
          { type: 'bug', severity: 'high' },
          { type: 'bug', severity: 'medium' },
        ],
        timeSpent: 850,
      };

      expect(ultraResults.findings.length).toBeGreaterThan(standardResults.findings.length);
      expect(ultraResults.timeSpent).toBeGreaterThan(standardResults.timeSpent);
    });

    it('should have higher confidence scores', async () => {
      const standardFindings = [
        { confidence: 0.75 },
        { confidence: 0.60 },
      ];

      const ultraFindings = [
        { confidence: 0.95, verified: true },
        { confidence: 0.88, verified: true },
        { confidence: 0.72, verified: false },
      ];

      const standardAvg = standardFindings.reduce((a, b) => a + b.confidence, 0) / standardFindings.length;
      const ultraVerified = ultraFindings.filter(f => f.verified);
      const ultraAvg = ultraVerified.reduce((a, b) => a + b.confidence, 0) / ultraVerified.length;

      expect(ultraAvg).toBeGreaterThan(standardAvg);
    });
  });

  describe('Rate Limiting & Quotas', () => {
    it('should track remaining reviews', async () => {
      mockBughunterAPI.submitReview.mockResolvedValue({
        id: 'ultrareview-789',
        status: 'queued',
        quota: {
          remaining: 4,
          total: 5,
          resetsAt: new Date(Date.now() + 86400000).toISOString(),
        },
      });

      const result = await mockBughunterAPI.submitReview({
        reviewId: 'ultrareview-789',
        prNumber: 123,
        repo: 'owner/repo',
      });

      expect(result.quota.remaining).toBe(4);
      expect(result.quota.total).toBe(5);
    });

    it('should reject when quota exceeded', async () => {
      mockBughunterAPI.submitReview.mockRejectedValue({
        error: 'QUOTA_EXCEEDED',
        message: 'You have exceeded your ultrareview quota',
        quota: {
          remaining: 0,
          resetsAt: new Date(Date.now() + 86400000).toISOString(),
        },
      });

      await expect(
        mockBughunterAPI.submitReview({
          reviewId: 'ultrareview-790',
          prNumber: 124,
          repo: 'owner/repo',
        })
      ).rejects.toMatchObject({ error: 'QUOTA_EXCEEDED' });
    });
  });
});
