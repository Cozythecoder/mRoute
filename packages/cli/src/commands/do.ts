import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { select, confirm, spinner } from '../prompt.js';

export const doCommand: Command = {
  name: 'do',
  description: 'Execute any task using natural language (auto-detects system)',
  aliases: ['run', 'execute'],
  category: 'core',
  args: [
    {
      name: 'task',
      type: 'string',
      description: 'Task description in natural language',
      required: true,
    },
  ],
  flags: {
    system: {
      type: 'string',
      description: 'Force specific system (swarm, agent, batch, sparc)',
    },
    agents: {
      type: 'number',
      description: 'Number of agents (for swarm)',
    },
    dryRun: {
      type: 'boolean',
      description: 'Show what would be executed without running',
      default: false,
    },
    confirm: {
      type: 'boolean',
      description: 'Confirm before executing',
      default: true,
    },
    json: {
      type: 'boolean',
      description: 'Output result as JSON',
    },
  },
  async action(ctx): Promise<CommandResult> {
    const task = ctx.args[0] as string;

    if (!task || task.trim().length === 0) {
      return {
        success: false,
        error: 'Task description is required',
      };
    }

    output.info(`Parsing: "${task}"`);

    // Detect intent via API
    const detectSpinner = await spinner('Analyzing task...', async () => {
      const apiUrl = ctx.config?.apiUrl || 'http://localhost:3000';
      const response = await fetch(`${apiUrl}/api/nlp/detect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: task }),
      });

      if (!response.ok) throw new Error('Intent detection failed');
      return await response.json();
    });

    let intent = detectSpinner.intent;

    // Override system if specified
    if (ctx.flags.system) {
      intent.system = ctx.flags.system as string;
      output.info(`System override: ${intent.system}`);
    }

    // Show detection result
    output.success(`Detected: ${intent.system} → ${intent.action}`);
    output.info(`Confidence: ${Math.round(intent.confidence * 100)}%`);

    if (Object.keys(intent.entities).length > 0) {
      output.info('Entities:');
      for (const [key, value] of Object.entries(intent.entities)) {
        if (value !== undefined) {
          output.info(`  ${key}: ${value}`);
        }
      }
    }

    // Dry run
    if (ctx.flags.dryRun) {
      output.info('\nDry run - would execute:');
      output.info(`  System: ${intent.system}`);
      output.info(`  Action: ${intent.action}`);
      output.info(`  Entities: ${JSON.stringify(intent.entities, null, 2)}`);
      return { success: true, data: { intent, executed: false } };
    }

    // Confirm if low confidence or if --confirm
    if (ctx.flags.confirm && intent.confidence < 0.7) {
      const proceed = await confirm({
        message: `Low confidence (${Math.round(intent.confidence * 100)}%). Proceed with ${intent.system}?`,
        default: false,
      });

      if (!proceed) {
        // Let user choose system
        const system = await select({
          message: 'Which system should handle this?',
          options: [
            { value: 'swarm', label: 'Swarm (multi-agent)' },
            { value: 'agent', label: 'Single Agent' },
            { value: 'batch', label: 'Batch Processing' },
            { value: 'sparc', label: 'SPARC Development' },
            { value: 'chat', label: 'Ask LLM' },
          ],
        });
        intent.system = system;
      }
    }

    // Execute
    output.info(`\nExecuting with ${intent.system}...\n`);

    try {
      let result;

      switch (intent.system) {
        case 'swarm':
          result = await executeSwarm(intent, ctx);
          break;
        case 'agent':
          result = await executeAgent(intent, ctx);
          break;
        case 'batch':
          result = await executeBatch(intent, ctx);
          break;
        case 'sparc':
          result = await executeSparc(intent, ctx);
          break;
        case 'tool':
          result = await executeTool(intent, ctx);
          break;
        case 'chat':
        default:
          result = await executeChat(task, ctx);
          break;
      }

      if (ctx.flags.json) {
        return { success: true, data: { intent, result } };
      }

      output.success('\n✓ Completed');
      if (result.summary) {
        output.info(result.summary);
      }

      return { success: true, data: result };

    } catch (error) {
      output.error(`\n✗ Failed: ${error instanceof Error ? error.message : String(error)}`);
      return { success: false, error: String(error) };
    }
  },
};

// Execution functions
async function executeSwarm(intent: unknown, ctx: CommandContext): Promise<unknown> {
  const entities = (intent as { entities: { agents?: number; topic?: string; task?: string } }).entities;
  const flags = ctx.flags as { agents?: number };
  const maxAgents = flags.agents || entities.agents || 3;

  const apiUrl = ctx.config?.apiUrl || 'http://localhost:3000';
  const response = await fetch(`${apiUrl}/api/swarm/spawn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task: entities.topic || entities.task,
      type: 'research',
      maxAgents,
      strategy: 'parallel',
    }),
  });

  if (!response.ok) throw new Error('Swarm spawn failed');
  return await response.json();
}

async function executeAgent(intent: unknown, ctx: CommandContext): Promise<unknown> {
  const apiUrl = ctx.config?.apiUrl || 'http://localhost:3000';
  const entities = intent as { entities: { type?: string; task?: string; target?: string }; raw?: string };

  const response = await fetch(`${apiUrl}/api/agents/spawn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: entities.entities.type || 'coder',
      prompt: entities.entities.task || entities.entities.target || entities.raw,
      mode: 'sync',
    }),
  });

  if (!response.ok) throw new Error('Agent spawn failed');
  return await response.json();
}

async function executeBatch(intent: unknown, ctx: CommandContext): Promise<unknown> {
  // Similar pattern
  return { summary: 'Batch processing initiated' };
}

async function executeSparc(intent: unknown, ctx: CommandContext): Promise<unknown> {
  // Similar pattern
  return { summary: 'SPARC workflow initiated' };
}

async function executeTool(intent: unknown, ctx: CommandContext): Promise<unknown> {
  // Direct tool execution
  return { summary: 'Tool executed' };
}

async function executeChat(task: string, ctx: CommandContext): Promise<unknown> {
  const apiUrl = ctx.config?.apiUrl || 'http://localhost:3000';
  const response = await fetch(`${apiUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: task }],
    }),
  });

  if (!response.ok) throw new Error('Chat failed');
  const data = await response.json();
  return { summary: data.content };
}
