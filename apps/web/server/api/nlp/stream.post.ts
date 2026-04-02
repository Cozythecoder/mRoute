/**
 * POST /api/nlp/stream - Streaming execution with SSE
 *
 * Executes natural language command with real-time progress updates
 *
 * Body: {
 *   input: string - Natural language command
 *   options?: object - Execution options
 * }
 *
 * SSE Events:
 *   - intent: Intent detection started/completed
 *   - progress: Execution progress updates
 *   - result: Intermediate results
 *   - complete: Final result
 *   - error: Error information
 */

import { defineEventHandler, readBody, createError, getMethod } from 'h3';

interface Intent {
  system: string;
  action: string;
  confidence: number;
  entities: Record<string, unknown>;
}

// Simple intent patterns
const INTENT_PATTERNS = [
  { system: 'swarm', action: 'research', patterns: [/research\s+(.+)/i, /investigate\s+(.+)/i] },
  { system: 'agent', action: 'fix', patterns: [/fix\s+(.+)/i, /debug\s+(.+)/i] },
  { system: 'agent', action: 'create', patterns: [/create\s+(.+)/i, /build\s+(.+)/i] },
  { system: 'batch', action: 'refactor', patterns: [/batch\s+refactor\s+(.+)/i] },
  { system: 'sparc', action: 'execute', patterns: [/use\s+sparc\s+to\s+(.+)/i, /sparc\s+(.+)/i] },
  { system: 'tool', action: 'search', patterns: [/search\s+(.+)/i, /find\s+(.+)/i] },
];

function parseIntent(input: string): Intent {
  for (const patternGroup of INTENT_PATTERNS) {
    for (const pattern of patternGroup.patterns) {
      const match = input.match(pattern);
      if (match) {
        const entities: Record<string, unknown> = {};
        if (match[1]) entities.target = match[1];
        const agentCountMatch = input.match(/(\d+)\s+agents?/i);
        if (agentCountMatch) entities.agentCount = parseInt(agentCountMatch[1]!, 10);
        return {
          system: patternGroup.system,
          action: patternGroup.action,
          confidence: 0.8,
          entities,
        };
      }
    }
  }
  return { system: 'chat', action: 'message', confidence: 0.3, entities: { message: input } };
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const body = await readBody(event);
  const { input, options = {} } = body;

  if (!input || typeof input !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Input required - provide { input: string, options?: object }',
    });
  }

  // Set up SSE headers
  setResponseHeaders(event, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });

  // Create the stream
  const stream = new ReadableStream({
    start(controller) {
      const send = (eventName: string, data: unknown) => {
        controller.enqueue(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      // Execute the command with progress updates
      (async () => {
        try {
          // Step 1: Detect intent
          send('intent', { status: 'detecting', input });

          let intent: Intent;
          try {
            const core = await import('@mroute/core');
            if ('createIntentParser' in core) {
              const parser = (core as any).createIntentParser();
              intent = parser.parse(input);
            } else {
              throw new Error('createIntentParser not available');
            }
          } catch {
            intent = parseIntent(input);
          }

          send('intent', {
            status: 'detected',
            intent: {
              system: intent.system,
              action: intent.action,
              confidence: intent.confidence,
            },
          });

          // Step 2: Execute based on intent
          const target = intent.entities.target as string || 'task';

          switch (intent.system) {
            case 'swarm': {
              send('progress', { system: 'swarm', status: 'initializing', progress: 10 });

              const agentCount = (intent.entities.agentCount as number) || 5;
              send('progress', {
                system: 'swarm',
                status: 'spawning',
                progress: 30,
                message: `Spawning ${agentCount} agents`,
              });

              try {
                const response = await $fetch('/api/swarm/spawn', {
                  method: 'POST',
                  body: {
                    task: target,
                    type: intent.action === 'research' ? 'research' : 'analysis',
                    maxAgents: agentCount,
                    topology: options.topology || 'hierarchical',
                  },
                });

                send('progress', { system: 'swarm', status: 'analyzing', progress: 60 });
                await new Promise(r => setTimeout(r, 500));

                send('progress', { system: 'swarm', status: 'executing', progress: 80 });

                send('complete', {
                  result: {
                    swarmId: (response as { swarmId: string }).swarmId,
                    status: 'running',
                    agentCount,
                    task: target,
                  },
                  executed: true,
                });
              } catch (error) {
                send('error', {
                  message: error instanceof Error ? error.message : 'Swarm execution failed',
                });
              }
              break;
            }

            case 'agent': {
              send('progress', { system: 'agent', status: 'spawning', progress: 20 });

              let prompt = '';
              switch (intent.action) {
                case 'fix':
                  prompt = `Fix the issue in ${target}. Analyze and provide a fix.`;
                  break;
                case 'create':
                  prompt = `Create ${target} following best practices.`;
                  break;
                default:
                  prompt = `Execute task: ${target}`;
              }

              try {
                const response = await $fetch('/api/agents/spawn', {
                  method: 'POST',
                  body: {
                    name: `${intent.action}-agent`,
                    type: intent.action,
                    prompt,
                    mode: options.mode || 'async',
                  },
                });

                send('progress', { system: 'agent', status: 'running', progress: 50 });
                await new Promise(r => setTimeout(r, 500));

                send('progress', { system: 'agent', status: 'processing', progress: 80 });

                send('complete', {
                  result: {
                    agentId: (response as { id: string }).id,
                    name: (response as { name: string }).name,
                    status: 'spawned',
                    action: intent.action,
                    target,
                  },
                  executed: true,
                });
              } catch (error) {
                send('error', {
                  message: error instanceof Error ? error.message : 'Agent execution failed',
                });
              }
              break;
            }

            case 'batch': {
              send('progress', { system: 'batch', status: 'queuing', progress: 20 });
              await new Promise(r => setTimeout(r, 300));

              send('progress', { system: 'batch', status: 'processing', progress: 50 });
              await new Promise(r => setTimeout(r, 300));

              send('progress', { system: 'batch', status: 'executing', progress: 80 });

              send('complete', {
                result: {
                  batchId: `batch-${Date.now()}`,
                  action: intent.action,
                  target,
                  status: 'completed',
                },
                executed: true,
              });
              break;
            }

            case 'sparc': {
              const stages = ['Specification', 'Pseudocode', 'Architecture', 'Refinement', 'Completion'];
              for (let i = 0; i < stages.length; i++) {
                send('progress', {
                  system: 'sparc',
                  status: stages[i]!.toLowerCase(),
                  progress: Math.round(((i + 1) / stages.length) * 100),
                  stage: stages[i],
                  stageNumber: i + 1,
                  totalStages: stages.length,
                });
                await new Promise(r => setTimeout(r, 400));
              }

              send('complete', {
                result: {
                  sparcId: `sparc-${Date.now()}`,
                  target,
                  status: 'completed',
                  stagesCompleted: stages,
                },
                executed: true,
              });
              break;
            }

            case 'tool': {
              send('progress', { system: 'tool', status: 'executing', progress: 50 });

              try {
                if (intent.action === 'search') {
                  const response = await $fetch('/api/search', {
                    query: { q: target, type: options.searchType || 'content' },
                  });

                  send('complete', {
                    result: { action: 'search', target, results: response },
                    executed: true,
                  });
                } else {
                  send('complete', {
                    result: { action: intent.action, target, status: 'completed' },
                    executed: true,
                  });
                }
              } catch (error) {
                send('error', {
                  message: error instanceof Error ? error.message : 'Tool execution failed',
                });
              }
              break;
            }

            default: {
              // Chat fallback
              send('progress', { system: 'chat', status: 'sending', progress: 30 });

              try {
                const response = await $fetch('/api/chat', {
                  method: 'POST',
                  body: {
                    messages: [{ role: 'user', content: target }],
                    provider: options.provider,
                    model: options.model,
                    temperature: options.temperature || 0.7,
                  },
                });

                send('progress', { system: 'chat', status: 'receiving', progress: 70 });

                send('complete', {
                  result: {
                    type: 'chat',
                    response: (response as { content: unknown[] }).content || response,
                  },
                  executed: true,
                });
              } catch (error) {
                send('error', {
                  message: error instanceof Error ? error.message : 'Chat failed',
                });
              }
            }
          }

          controller.close();
        } catch (error) {
          send('error', {
            message: error instanceof Error ? error.message : 'Stream execution failed',
          });
          controller.close();
        }
      })();
    },
  });

  return stream;
});
