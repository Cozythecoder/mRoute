/**
 * mRoute CLI - PR Commands
 * /pr_comments and /subscribe-pr for PR management
 */

import type { Command, CommandContext, CommandResult } from '../types.js';
import { output, Spinner } from '../output.js';
import { input, confirm, number as numberPrompt, select } from '../prompt.js';
import { execSync } from 'node:child_process';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

interface PrComment {
  id: string;
  body: string;
  author: string;
  createdAt: string;
  path?: string;
  line?: number;
}

interface CommentThread {
  id: string;
  comments: PrComment[];
  resolved: boolean;
  path?: string;
  line?: number;
}

interface Subscription {
  id: string;
  prNumber: number;
  repo: string;
  events: string[];
  notifyOnReview: boolean;
  notifyOnComment: boolean;
  notifyOnMerge: boolean;
  active: boolean;
  createdAt: string;
}

async function getSubscriptionsDir(): Promise<string> {
  const dir = join(homedir(), '.mroute', 'subscriptions');
  await mkdir(dir, { recursive: true });
  return dir;
}

async function loadSubscriptions(): Promise<Subscription[]> {
  const dir = await getSubscriptionsDir();
  const files = await readdir(dir).catch(() => [] as string[]);
  const subs: Subscription[] = [];

  for (const file of files.filter(f => f.endsWith('.json'))) {
    try {
      const content = await readFile(join(dir, file), 'utf-8');
      const sub = JSON.parse(content);
      if (sub.active) {
        subs.push(sub);
      }
    } catch {
      // Skip invalid files
    }
  }

  return subs;
}

async function saveSubscription(sub: Subscription): Promise<void> {
  const dir = await getSubscriptionsDir();
  await writeFile(join(dir, `${sub.id}.json`), JSON.stringify(sub, null, 2));
}

async function getPrComments(prNumber: number, repo?: string): Promise<{ comments: PrComment[]; threads: CommentThread[] }> {
  const cmd = repo
    ? `gh pr view ${prNumber} -R ${repo} --json comments`
    : `gh pr view ${prNumber} --json comments`;

  const result = execSync(cmd, { encoding: 'utf-8', cwd: process.cwd() });
  const data = JSON.parse(result);

  const comments: PrComment[] = (data.comments || []).map((c: unknown) => ({
    id: (c as { id?: string }).id || String(Math.random()),
    body: (c as { body?: string }).body || '',
    author: (c as { author?: { login?: string } }).author?.login || 'unknown',
    createdAt: (c as { createdAt?: string }).createdAt || new Date().toISOString(),
    path: (c as { path?: string }).path,
    line: (c as { line?: number }).line
  }));

  // Build threads (simplified - in reality, GitHub has more complex threading)
  const threads: CommentThread[] = [];
  const byLocation = new Map<string, PrComment[]>();

  for (const comment of comments) {
    const key = comment.path && comment.line
      ? `${comment.path}:${comment.line}`
      : 'general';

    if (!byLocation.has(key)) {
      byLocation.set(key, []);
    }
    byLocation.get(key)!.push(comment);
  }

  for (const [key, threadComments] of byLocation) {
    threads.push({
      id: key,
      comments: threadComments,
      resolved: false,
      path: threadComments[0]?.path,
      line: threadComments[0]?.line
    });
  }

  return { comments, threads };
}

function printComments(comments: PrComment[], threads: CommentThread[]): void {
  output.writeln();
  output.writeln(output.bold('PR Comments'));
  output.writeln('=' .repeat(50));

  if (comments.length === 0) {
    output.writeln(output.dim('No comments found.'));
    return;
  }

  output.writeln(`${comments.length} comments in ${threads.length} threads\n`);

  for (const thread of threads) {
    if (thread.path && thread.line) {
      output.writeln(output.highlight(`${thread.path}:${thread.line}`));
    } else {
      output.writeln(output.highlight('General Discussion'));
    }
    output.writeln('-'.repeat(50));

    for (const comment of thread.comments) {
      const time = new Date(comment.createdAt).toLocaleString();
      output.writeln(`${output.bold(comment.author)} ${output.dim(time)}`);
      output.writeln(comment.body);
      output.writeln();
    }
  }
}

// =============================================================================
// PR Comments Command
// =============================================================================

export const prCommentsCommand: Command = {
  name: 'pr_comments',
  description: 'View and manage PR comments',
  aliases: ['/pr_comments'],
  category: 'core',
  subcommands: [
    {
      name: 'list',
      description: 'List PR comments',
      aliases: ['ls', 'view'],
      options: [
        {
          name: 'pr',
          short: 'p',
          description: 'PR number',
          type: 'number'
        },
        {
          name: 'repo',
          short: 'r',
          description: 'Repository',
          type: 'string'
        },
        {
          name: 'json',
          short: 'j',
          description: 'Output as JSON',
          type: 'boolean'
        }
      ],
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        try {
          // Check for gh CLI
          try {
            execSync('gh --version', { stdio: 'ignore' });
          } catch {
            return {
              success: false,
              message: 'GitHub CLI (gh) is required',
              exitCode: 1
            };
          }

          let prNumber: number | undefined;
          let repo: string | undefined;

          if (typeof ctx.flags.pr === 'number') {
            prNumber = ctx.flags.pr;
          }
          if (typeof ctx.flags.repo === 'string') {
            repo = ctx.flags.repo;
          }

          if (!prNumber) {
            // Try to detect current PR
            try {
              const result = execSync('gh pr view --json number --jq ".number" 2>/dev/null', {
                encoding: 'utf-8',
                cwd: process.cwd()
              }).trim();
              prNumber = parseInt(result, 10);
            } catch {
              if (ctx.interactive) {
                const input = await numberPrompt({ message: 'PR number:' });
                prNumber = input;
              }
            }
          }

          if (!prNumber) {
            return {
              success: false,
              message: 'PR number required',
              exitCode: 1
            };
          }

          const { comments, threads } = await getPrComments(prNumber, repo);

          if (ctx.flags.json) {
            output.writeln(JSON.stringify({ comments, threads }, null, 2));
          } else {
            printComments(comments, threads);
          }

          return {
            success: true,
            data: { comments, threads }
          };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to get comments',
            exitCode: 1
          };
        }
      }
    },
    {
      name: 'add',
      description: 'Add a comment to a PR',
      aliases: ['create', 'post'],
      options: [
        {
          name: 'pr',
          short: 'p',
          description: 'PR number',
          type: 'number',
          required: true
        },
        {
          name: 'repo',
          short: 'r',
          description: 'Repository',
          type: 'string'
        },
        {
          name: 'body',
          short: 'b',
          description: 'Comment body',
          type: 'string'
        },
        {
          name: 'file',
          short: 'f',
          description: 'File path for line comment',
          type: 'string'
        },
        {
          name: 'line',
          short: 'l',
          description: 'Line number',
          type: 'number'
        }
      ],
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        try {
          let prNumber = ctx.flags.pr as number | undefined;
          const repo = ctx.flags.repo as string | undefined;
          let body = ctx.flags.body as string | undefined;

          if (!prNumber && ctx.interactive) {
            prNumber = await numberPrompt({ message: 'PR number:' });
          }

          if (!prNumber) {
            return {
              success: false,
              message: 'PR number required',
              exitCode: 1
            };
          }

          if (!body && ctx.interactive) {
            body = await input({ message: 'Comment body:' });
          }

          if (!body) {
            return {
              success: false,
              message: 'Comment body required',
              exitCode: 1
            };
          }

          let cmd = `gh pr comment ${prNumber}`;
          if (repo) {
            cmd += ` -R ${repo}`;
          }

          const escapedBody = body.replace(/"/g, '\\"').replace(/\$/g, '\\$');
          cmd += ` -b "${escapedBody}"`;

          if (ctx.flags.file && ctx.flags.line) {
            cmd += ` --path "${ctx.flags.file}" --line ${ctx.flags.line}`;
          }

          const result = execSync(cmd, { encoding: 'utf-8', cwd: process.cwd() });

          output.writeln(output.success('Comment added successfully'));
          output.writeln(result);

          return {
            success: true,
            message: 'Comment added'
          };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to add comment',
            exitCode: 1
          };
        }
      }
    },
    {
      name: 'reply',
      description: 'Reply to a comment',
      aliases: ['respond'],
      options: [
        {
          name: 'pr',
          short: 'p',
          description: 'PR number',
          type: 'number',
          required: true
        },
        {
          name: 'comment',
          short: 'c',
          description: 'Comment ID to reply to',
          type: 'string',
          required: true
        },
        {
          name: 'body',
          short: 'b',
          description: 'Reply body',
          type: 'string'
        }
      ],
      action: async (ctx: CommandContext): Promise<CommandResult> => {
        try {
          const prNumber = ctx.flags.pr as number;
          const commentId = ctx.flags.comment as string;
          let body = ctx.flags.body as string | undefined;

          if (!body && ctx.interactive) {
            body = await input({ message: 'Reply:' });
          }

          if (!body) {
            return {
              success: false,
              message: 'Reply body required',
              exitCode: 1
            };
          }

          // gh CLI doesn't have direct reply support, use API
          const escapedBody = body.replace(/"/g, '\\"').replace(/\$/g, '\\$');
          const cmd = `gh api repos/{owner}/{repo}/issues/comments/${commentId}/replies -f body="${escapedBody}"`;

          execSync(cmd, { encoding: 'utf-8', cwd: process.cwd() });

          output.writeln(output.success('Reply added'));

          return {
            success: true
          };
        } catch (error) {
          return {
            success: false,
            message: error instanceof Error ? error.message : 'Failed to reply',
            exitCode: 1
          };
        }
      }
    }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    // Default to list if no subcommand
    const subAction = prCommentsCommand.subcommands![0]!.action;
    if (subAction) {
      const result = await subAction(ctx);
      return result || { success: true };
    }
    return { success: true };
  }
};

// =============================================================================
// Subscribe PR Command
// =============================================================================

export const subscribePrCommand: Command = {
  name: 'subscribe-pr',
  description: 'Subscribe to PR notifications',
  aliases: ['/subscribe-pr'],
  category: 'core',
  options: [
    {
      name: 'pr',
      short: 'p',
      description: 'PR number',
      type: 'number'
    },
    {
      name: 'repo',
      short: 'r',
      description: 'Repository',
      type: 'string'
    },
    {
      name: 'webhook',
      short: 'w',
      description: 'Webhook URL for notifications',
      type: 'string'
    },
    {
      name: 'list',
      short: 'l',
      description: 'List subscriptions',
      type: 'boolean'
    },
    {
      name: 'unsubscribe',
      short: 'u',
      description: 'Unsubscribe from PR',
      type: 'string' // Subscription ID
    }
  ],
  examples: [
    { command: 'mroute subscribe-pr -p 123', description: 'Subscribe to PR #123' },
    { command: 'mroute subscribe-pr -p 123 -r owner/repo', description: 'Subscribe to PR in repo' },
    { command: 'mroute subscribe-pr -l', description: 'List all subscriptions' },
    { command: 'mroute subscribe-pr -u sub-123', description: 'Unsubscribe' }
  ],
  action: async (ctx: CommandContext): Promise<CommandResult> => {
    try {
      // Handle list
      if (ctx.flags.list) {
        const subs = await loadSubscriptions();

        if (subs.length === 0) {
          output.writeln(output.dim('No active subscriptions.'));
          return { success: true, data: [] };
        }

        output.writeln(output.bold('Active Subscriptions:'));
        output.writeln();

        for (const sub of subs) {
          output.writeln(`  ${output.highlight(sub.id)}`);
          output.writeln(`    PR: #${sub.prNumber} in ${sub.repo}`);
          output.writeln(`    Events: ${sub.events.join(', ')}`);
          output.writeln(`    Created: ${new Date(sub.createdAt).toLocaleString()}`);
          output.writeln();
        }

        return {
          success: true,
          data: subs
        };
      }

      // Handle unsubscribe
      if (typeof ctx.flags.unsubscribe === 'string') {
        const subId = ctx.flags.unsubscribe;
        const dir = await getSubscriptionsDir();

        try {
          const content = await readFile(join(dir, `${subId}.json`), 'utf-8');
          const sub = JSON.parse(content);
          sub.active = false;
          await saveSubscription(sub);

          output.writeln(output.success(`Unsubscribed from ${subId}`));
          return { success: true };
        } catch {
          return {
            success: false,
            message: `Subscription ${subId} not found`,
            exitCode: 1
          };
        }
      }

      // Create subscription
      let prNumber = ctx.flags.pr as number | undefined;
      let repo = ctx.flags.repo as string | undefined;

      if (!prNumber && ctx.interactive) {
        // Try to detect current PR
        try {
          const result = execSync('gh pr view --json number,headRepository --jq ".number, .headRepository.name" 2>/dev/null', {
            encoding: 'utf-8',
            cwd: process.cwd()
          }).trim().split('\n');
          if (result.length >= 2) {
            prNumber = parseInt(result[0]!, 10);
            repo = result[1]!;
            output.writeln(output.dim(`Detected PR #${prNumber} in ${repo}`));
          }
        } catch {
          prNumber = await numberPrompt({ message: 'PR number:' });
        }
      }

      if (!prNumber) {
        return {
          success: false,
          message: 'PR number required',
          exitCode: 1
        };
      }

      if (!repo && ctx.interactive) {
        // Get current repo from git
        try {
          const remote = execSync('git remote get-url origin 2>/dev/null', {
            encoding: 'utf-8',
            cwd: process.cwd()
          }).trim();
          const match = remote.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/);
          if (match) {
            repo = match[1];
          }
        } catch {
          // Fall through to prompt
        }

        if (!repo) {
          repo = await input({ message: 'Repository (owner/repo):' });
        }
      }

      if (!repo) {
        return {
          success: false,
          message: 'Repository required',
          exitCode: 1
        };
      }

      // Get notification preferences
      let events = ['review', 'comment', 'merge'];
      let notifyOnReview = true;
      let notifyOnComment = true;
      let notifyOnMerge = true;

      if (ctx.interactive) {
        notifyOnReview = await confirm({
          message: 'Notify on new reviews?',
          default: true
        });
        notifyOnComment = await confirm({
          message: 'Notify on new comments?',
          default: true
        });
        notifyOnMerge = await confirm({
          message: 'Notify when PR is merged?',
          default: true
        });

        events = [];
        if (notifyOnReview) events.push('review');
        if (notifyOnComment) events.push('comment');
        if (notifyOnMerge) events.push('merge');
      }

      // Get webhook URL if provided
      const webhookUrl = ctx.flags.webhook as string | undefined;

      // Create subscription
      const subId = `sub-${repo.replace(/\//g, '-')}-${prNumber}-${Date.now()}`;
      const subscription: Subscription = {
        id: subId,
        prNumber,
        repo,
        events,
        notifyOnReview,
        notifyOnComment,
        notifyOnMerge,
        active: true,
        createdAt: new Date().toISOString()
      };

      await saveSubscription(subscription);

      output.writeln(output.success(`Subscribed to PR #${prNumber} in ${repo}`));
      output.writeln(`  Subscription ID: ${output.highlight(subId)}`);
      output.writeln(`  Events: ${events.join(', ')}`);
      if (webhookUrl) {
        output.writeln(`  Webhook: ${webhookUrl}`);
      }
      output.writeln();
      output.writeln(output.dim('Run "mroute subscribe-pr -l" to list subscriptions'));
      output.writeln(output.dim(`Run "mroute subscribe-pr -u ${subId}" to unsubscribe`));

      return {
        success: true,
        data: subscription
      };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Subscription failed',
        exitCode: 1
      };
    }
  }
};
