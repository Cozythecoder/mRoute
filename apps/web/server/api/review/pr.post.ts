import { MRoute } from 'mroute';
import { execSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';

interface ReviewRequest {
  prUrl?: string;
  prNumber?: number;
  repo?: string;
  provider?: 'anthropic' | 'openai';
  model?: string;
  deep?: boolean;
  focus?: string[];
}

interface ReviewResult {
  id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'error';
  prUrl?: string;
  prNumber?: number;
  repo?: string;
  startedAt: string;
  completedAt?: string;
  summary?: string;
  findings?: ReviewFinding[];
  issues?: ReviewIssue[];
  suggestions?: ReviewSuggestion[];
  error?: string;
}

interface ReviewFinding {
  type: 'security' | 'performance' | 'maintainability' | 'correctness' | 'style';
  severity: 'critical' | 'high' | 'medium' | 'low';
  file?: string;
  line?: number;
  message: string;
  description?: string;
  code?: string;
}

interface ReviewIssue {
  id: string;
  type: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  file: string;
  line?: number;
  message: string;
  description: string;
  suggestion?: string;
}

interface ReviewSuggestion {
  id: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  description: string;
  benefit: string;
  effort: 'small' | 'medium' | 'large';
}

// In-memory storage for review jobs
const reviewJobs = new Map<string, ReviewResult>();

async function getReviewStorageDir(): Promise<string> {
  const dir = join(homedir(), '.mroute', 'reviews');
  await mkdir(dir, { recursive: true });
  return dir;
}

async function saveReviewJob(job: ReviewResult): Promise<void> {
  const dir = await getReviewStorageDir();
  await writeFile(join(dir, `${job.id}.tson`), JSON.stringify(job, null, 2));
  reviewJobs.set(job.id, job);
}

function parsePrUrl(url: string): { owner: string; repo: string; number: number } | null {
  const match = url.match(/github\.com\/([^\/]+)\/([^\/]+)\/pull\/(\d+)/);
  if (match) {
    return {
      owner: match[1]!,
      repo: match[2]!,
      number: parseInt(match[3]!, 10)
    };
  }
  return null;
}

async function getLocalPrInfo(prNumber: number, repo?: string): Promise<{ diff: string; title: string; description: string; author: string; branch: string }> {
  try {
    // Get PR info using gh CLI
    const prInfo = execSync(`gh pr view ${prNumber} ${repo ? `-R ${repo}` : ''} --json title,body,author,headRefName`, {
      encoding: 'utf-8',
      cwd: repo || process.cwd()
    });
    const pr = JSON.parse(prInfo);

    // Get PR diff
    const diff = execSync(`gh pr diff ${prNumber} ${repo ? `-R ${repo}` : ''}`, {
      encoding: 'utf-8',
      cwd: repo || process.cwd()
    });

    return {
      diff,
      title: pr.title || 'Unknown',
      description: pr.body || '',
      author: pr.author?.login || 'unknown',
      branch: pr.headRefName || 'unknown'
    };
  } catch (error) {
    throw new Error(`Failed to get PR info: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function analyzeWithLLM(
  client: MRoute,
  diff: string,
  title: string,
  description: string,
  deep: boolean,
  focus?: string[]
): Promise<{ summary: string; findings: ReviewFinding[]; issues: ReviewIssue[]; suggestions: ReviewSuggestion[] }> {
  const focusAreas = focus?.length ? `Focus on: ${focus.join(', ')}` : 'Focus on: security, performance, maintainability, correctness';
  const depth = deep ? 'extremely thorough' : 'standard';

  const prompt = `You are an expert code reviewer. Please review the following pull request.

Title: ${title}
Description: ${description}

${focusAreas}

Conduct a ${depth} review of this diff:

${diff}

Provide your review in the following JSON format:
{
  "summary": "Brief overall assessment (2-3 sentences)",
  "findings": [
    {
      "type": "security|performance|maintainability|correctness|style",
      "severity": "critical|high|medium|low",
      "file": "filename",
      "line": 123,
      "message": "Brief issue description",
      "description": "Detailed explanation",
      "code": "Relevant code snippet"
    }
  ],
  "issues": [
    {
      "id": "issue-1",
      "type": "security|bug|performance|style",
      "severity": "critical|high|medium|low",
      "file": "filename",
      "line": 123,
      "message": "Issue summary",
      "description": "Detailed description",
      "suggestion": "How to fix"
    }
  ],
  "suggestions": [
    {
      "id": "suggestion-1",
      "category": "refactoring|optimization|documentation|testing",
      "priority": "high|medium|low",
      "description": "What to improve",
      "benefit": "Why it helps",
      "effort": "small|medium|large"
    }
  ]
}

Ensure all findings and issues are specific and actionable. Only return valid JSON.`;

  const response = await client.chat({
    messages: [{ role: 'user', content: prompt }],
    provider: 'anthropic',
    model: deep ? 'claude-3-opus-20240229' : 'claude-3-5-sonnet-20241022',
    temperature: 0.2,
    maxTokens: 4000
  });

  try {
    const content = response.content || '{}';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in response');
    }
    const result = JSON.parse(jsonMatch[0]);
    return {
      summary: result.summary || 'No summary provided',
      findings: result.findings || [],
      issues: result.issues || [],
      suggestions: result.suggestions || []
    };
  } catch (error) {
    // Fallback: return raw content as summary
    return {
      summary: response.content || 'Failed to parse review',
      findings: [],
      issues: [],
      suggestions: []
    };
  }
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event) as ReviewRequest;

  try {
    // Validate request
    if (!body.prUrl && !body.prNumber) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Either prUrl or prNumber is required'
      });
    }

    // Generate review ID
    const reviewId = `review-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

    // Parse PR info
    let prNumber = body.prNumber;
    let repo = body.repo;
    let prUrl = body.prUrl;

    if (prUrl) {
      const parsed = parsePrUrl(prUrl);
      if (parsed) {
        repo = `${parsed.owner}/${parsed.repo}`;
        prNumber = parsed.number;
      }
    }

    // Create initial job
    const job: ReviewResult = {
      id: reviewId,
      status: 'pending',
      prUrl,
      prNumber,
      repo,
      startedAt: new Date().toISOString()
    };

    await saveReviewJob(job);

    // Start async review
    const client = new MRoute();
    await client.initialize();

    // Update status
    job.status = 'in_progress';
    await saveReviewJob(job);

    // Get PR info
    const prInfo = await getLocalPrInfo(prNumber!, repo);

    // Analyze with LLM
    const analysis = await analyzeWithLLM(
      client,
      prInfo.diff,
      prInfo.title,
      prInfo.description,
      body.deep || false,
      body.focus
    );

    // Update job with results
    job.status = 'completed';
    job.completedAt = new Date().toISOString();
    job.summary = analysis.summary;
    job.findings = analysis.findings;
    job.issues = analysis.issues;
    job.suggestions = analysis.suggestions;

    await saveReviewJob(job);

    return {
      success: true,
      reviewId,
      status: 'completed',
      summary: analysis.summary,
      findingsCount: analysis.findings.length,
      issuesCount: analysis.issues.length,
      suggestionsCount: analysis.suggestions.length
    };

  } catch (error) {
    console.error('Review error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Review failed'
    });
  }
});
