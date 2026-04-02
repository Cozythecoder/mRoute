import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

interface WebhookPayload {
  action: string;
  prNumber: number;
  repo: string;
  sender: string;
  data?: unknown;
}

interface Subscription {
  id: string;
  prNumber: number;
  repo: string;
  webhookUrl?: string;
  events: string[];
  notifyOnReview: boolean;
  notifyOnComment: boolean;
  notifyOnMerge: boolean;
  createdAt: string;
  active: boolean;
}

interface WebhookLog {
  id: string;
  timestamp: string;
  event: string;
  payload: WebhookPayload;
  processed: boolean;
  subscriptionsNotified: string[];
}

async function getSubscriptionsDir(): Promise<string> {
  return join(homedir(), '.mroute', 'subscriptions');
}

async function getWebhookLogDir(): Promise<string> {
  const dir = join(homedir(), '.mroute', 'webhooks');
  await mkdir(dir, { recursive: true });
  return dir;
}

async function loadSubscriptions(): Promise<Subscription[]> {
  const dir = await getSubscriptionsDir();
  const files = await readdir(dir).catch(() => [] as string[]);
  const subs: Subscription[] = [];

  for (const file of files.filter(f => f.endsWith('.tson'))) {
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

async function logWebhook(payload: WebhookPayload, subsNotified: string[]): Promise<void> {
  const dir = await getWebhookLogDir();
  const log: WebhookLog = {
    id: `wh-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
    timestamp: new Date().toISOString(),
    event: payload.action,
    payload,
    processed: true,
    subscriptionsNotified: subsNotified
  };

  await writeFile(join(dir, `${log.id}.tson`), JSON.stringify(log, null, 2));
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const method = event.node.req.method;

  try {
    if (method === 'GET') {
      // Handle GitHub webhook verification or status check
      const challenge = query.challenge as string | undefined;

      if (challenge) {
        // Echo back challenge for verification
        return {
          success: true,
          challenge
        };
      }

      // Return recent webhook logs
      const dir = await getWebhookLogDir();
      const files = await readdir(dir).catch(() => [] as string[]);
      const logs: WebhookLog[] = [];

      // Get last 50 logs
      const sortedFiles = files
        .filter(f => f.endsWith('.tson'))
        .sort()
        .slice(-50);

      for (const file of sortedFiles) {
        try {
          const content = await readFile(join(dir, file), 'utf-8');
          logs.push(JSON.parse(content));
        } catch {
          // Skip invalid files
        }
      }

      return {
        success: true,
        webhooks: logs.map(l => ({
          id: l.id,
          timestamp: l.timestamp,
          event: l.event,
          prNumber: l.payload.prNumber,
          repo: l.payload.repo,
          processed: l.processed,
          subscriptionsNotified: l.subscriptionsNotified.length
        }))
      };
    }

    if (method === 'POST') {
      // Handle incoming webhook from GitHub
      const body = await readBody(event) as { action?: string; number?: number; repository?: { full_name?: string }; sender?: { login?: string }; pull_request?: unknown };

      // Parse GitHub webhook payload
      const action = body.action || 'unknown';
      const prNumber = body.number || (body as any).pull_request?.number;
      const repo = body.repository?.full_name;
      const sender = body.sender?.login || 'unknown';

      if (!prNumber || !repo) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Invalid webhook payload: missing PR number or repo'
        });
      }

      const payload: WebhookPayload = {
        action,
        prNumber,
        repo,
        sender,
        data: body
      };

      // Find matching subscriptions
      const subs = await loadSubscriptions();
      const matchingSubs = subs.filter(s =>
        s.prNumber === prNumber &&
        s.repo === repo &&
        s.active &&
        s.events.includes(action)
      );

      const notifiedSubs: string[] = [];

      // Notify matching subscriptions
      for (const sub of matchingSubs) {
        try {
          if (sub.webhookUrl) {
            // Forward to custom webhook URL
            await fetch(sub.webhookUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                subscriptionId: sub.id,
                ...payload
              })
            });
          }
          notifiedSubs.push(sub.id);
        } catch (error) {
          console.error(`Failed to notify subscription ${sub.id}:`, error);
        }
      }

      // Log the webhook
      await logWebhook(payload, notifiedSubs);

      return {
        success: true,
        message: `Processed ${action} event for PR #${prNumber} in ${repo}`,
        subscriptionsNotified: notifiedSubs.length
      };
    }

    // Unsupported method
    throw createError({
      statusCode: 405,
      statusMessage: 'Method not allowed'
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('Webhook error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Webhook processing failed'
    });
  }
});
