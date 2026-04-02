import { execSync } from 'node:child_process';

interface PrComment {
  id: string;
  body: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  path?: string;
  line?: number;
  replyTo?: string;
}

interface CommentThread {
  id: string;
  comments: PrComment[];
  resolved: boolean;
  path?: string;
  line?: number;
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

async function getPrCommentsLocal(prNumber: number, repo?: string): Promise<{ comments: PrComment[]; threads: CommentThread[] }> {
  try {
    // Get PR comments using gh CLI
    const result = execSync(
      `gh pr view ${prNumber} ${repo ? `-R ${repo}` : ''} --json comments`,
      { encoding: 'utf-8', cwd: repo || process.cwd() }
    );
    const data = JSON.parse(result);
    const comments: PrComment[] = (data.comments || []).map((c: unknown) => ({
      id: (c as { id?: string }).id || String(Math.random()),
      body: (c as { body?: string }).body || '',
      author: (c as { author?: { login?: string } }).author?.login || 'unknown',
      createdAt: (c as { createdAt?: string }).createdAt || new Date().toISOString(),
      updatedAt: (c as { updatedAt?: string }).updatedAt || new Date().toISOString(),
      path: (c as { path?: string }).path,
      line: (c as { line?: number }).line,
      replyTo: (c as { replyTo?: { id?: string } }).replyTo?.id
    }));

    // Build threads from comments
    const threadMap = new Map<string, CommentThread>();
    const rootComments: PrComment[] = [];

    for (const comment of comments) {
      if (comment.replyTo) {
        // This is a reply
        let thread = threadMap.get(comment.replyTo);
        if (!thread) {
          const parent = comments.find(c => c.id === comment.replyTo);
          if (parent) {
            thread = {
              id: comment.replyTo,
              comments: [parent],
              resolved: false,
              path: parent.path,
              line: parent.line
            };
            threadMap.set(comment.replyTo, thread);
          }
        }
        if (thread) {
          thread.comments.push(comment);
        }
      } else {
        rootComments.push(comment);
      }
    }

    // Add root comments as single-comment threads if not already in threads
    for (const root of rootComments) {
      if (!threadMap.has(root.id)) {
        threadMap.set(root.id, {
          id: root.id,
          comments: [root],
          resolved: false,
          path: root.path,
          line: root.line
        });
      }
    }

    return {
      comments,
      threads: Array.from(threadMap.values())
    };
  } catch (error) {
    throw new Error(`Failed to get PR comments: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const prUrl = query.pr as string | undefined;
  const prNumber = query.number ? parseInt(query.number as string, 10) : undefined;
  const repo = query.repo as string | undefined;

  try {
    let number = prNumber;
    let repository = repo;

    if (prUrl) {
      const parsed = parsePrUrl(prUrl);
      if (parsed) {
        repository = `${parsed.owner}/${parsed.repo}`;
        number = parsed.number;
      }
    }

    if (!number) {
      throw createError({
        statusCode: 400,
        statusMessage: 'PR number or URL is required'
      });
    }

    const { comments, threads } = await getPrCommentsLocal(number, repository);

    return {
      success: true,
      prNumber: number,
      repo: repository,
      commentCount: comments.length,
      threadCount: threads.length,
      comments,
      threads
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('PR comments error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get PR comments'
    });
  }
});
