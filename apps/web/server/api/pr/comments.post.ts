import { execSync } from 'node:child_process';

interface CommentRequest {
  prNumber: number;
  repo?: string;
  body: string;
  path?: string;
  line?: number;
  replyTo?: string;
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event) as CommentRequest;

  try {
    if (!body.prNumber || !body.body) {
      throw createError({
        statusCode: 400,
        statusMessage: 'prNumber and body are required'
      });
    }

    // Build gh CLI command
    let cmd = `gh pr comment ${body.prNumber}`;

    if (body.repo) {
      cmd += ` -R ${body.repo}`;
    }

    if (body.body) {
      // Escape the body for shell
      const escapedBody = body.body.replace(/"/g, '\\"').replace(/\$/g, '\\$');
      cmd += ` -b "${escapedBody}"`;
    }

    // Add line-specific comment if path and line are provided
    if (body.path && body.line) {
      cmd += ` --path "${body.path}" --line ${body.line}`;
    }

    // Execute command
    const result = execSync(cmd, {
      encoding: 'utf-8',
      cwd: body.repo || process.cwd()
    });

    return {
      success: true,
      message: 'Comment added successfully',
      output: result.trim()
    };
  } catch (error) {
    console.error('Add comment error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to add comment'
    });
  }
});
