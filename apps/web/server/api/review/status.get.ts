import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

interface ReviewResult {
  id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'error';
  prUrl?: string;
  prNumber?: number;
  repo?: string;
  startedAt: string;
  completedAt?: string;
  summary?: string;
  findings?: unknown[];
  issues?: unknown[];
  suggestions?: unknown[];
  error?: string;
}

async function getReviewStorageDir(): Promise<string> {
  return join(homedir(), '.mroute', 'reviews');
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const reviewId = query.id as string | undefined;

  try {
    const dir = await getReviewStorageDir();

    if (reviewId) {
      // Get specific review
      try {
        const content = await readFile(join(dir, `${reviewId}.tson`), 'utf-8');
        const job: ReviewResult = JSON.parse(content);

        return {
          success: true,
          review: job
        };
      } catch {
        throw createError({
          statusCode: 404,
          statusMessage: `Review ${reviewId} not found`
        });
      }
    } else {
      // List all reviews
      const files = await readdir(dir).catch(() => [] as string[]);
      const reviews: ReviewResult[] = [];

      for (const file of files.filter(f => f.endsWith('.tson'))) {
        try {
          const content = await readFile(join(dir, file), 'utf-8');
          reviews.push(JSON.parse(content));
        } catch {
          // Skip invalid files
        }
      }

      // Sort by startedAt descending
      reviews.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

      return {
        success: true,
        reviews: reviews.map(r => ({
          id: r.id,
          status: r.status,
          prUrl: r.prUrl,
          prNumber: r.prNumber,
          repo: r.repo,
          startedAt: r.startedAt,
          completedAt: r.completedAt,
          summary: r.summary?.slice(0, 200) + (r.summary && r.summary.length > 200 ? '...' : '')
        }))
      };
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('Review status error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get review status'
    });
  }
});
