import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

interface SubscribeRequest {
  prNumber: number;
  repo: string;
  webhookUrl?: string;
  events?: string[];
  notifyOnReview?: boolean;
  notifyOnComment?: boolean;
  notifyOnMerge?: boolean;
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

async function getSubscriptionsDir(): Promise<string> {
  const dir = join(homedir(), '.mroute', 'subscriptions');
  await mkdir(dir, { recursive: true });
  return dir;
}

async function saveSubscription(sub: Subscription): Promise<void> {
  const dir = await getSubscriptionsDir();
  await writeFile(join(dir, `${sub.id}.tson`), JSON.stringify(sub, null, 2));
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event) as SubscribeRequest;

  try {
    if (!body.prNumber || !body.repo) {
      throw createError({
        statusCode: 400,
        statusMessage: 'prNumber and repo are required'
      });
    }

    // Generate subscription ID
    const subId = `sub-${body.repo.replace(/\//g, '-')}-${body.prNumber}-${Date.now()}`;

    const subscription: Subscription = {
      id: subId,
      prNumber: body.prNumber,
      repo: body.repo,
      webhookUrl: body.webhookUrl,
      events: body.events || ['review', 'comment', 'merge'],
      notifyOnReview: body.notifyOnReview ?? true,
      notifyOnComment: body.notifyOnComment ?? true,
      notifyOnMerge: body.notifyOnMerge ?? true,
      createdAt: new Date().toISOString(),
      active: true
    };

    await saveSubscription(subscription);

    return {
      success: true,
      subscriptionId: subId,
      message: `Subscribed to PR #${body.prNumber} in ${body.repo}`,
      subscription: {
        id: subscription.id,
        prNumber: subscription.prNumber,
        repo: subscription.repo,
        events: subscription.events,
        active: subscription.active,
        createdAt: subscription.createdAt
      }
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('Subscribe error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to subscribe'
    });
  }
});
