import {
  commandRegistry,
  type CommandExecutionRequest,
  type CommandExecutionResponse,
  type CommandType
} from '@mroute/core';
import { MRoute } from 'mroute';

const client = new MRoute();
await client.initialize();

interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// Command handlers for local commands
const localCommandHandlers: Record<string, (args: Record<string, unknown>, context: unknown) => Promise<unknown>> = {
  async showContext(args, context) {
    // Return context information
    return {
      cwd: (context as Record<string, unknown>)?.cwd || process.cwd(),
      messages: ((context as Record<string, unknown>)?.messages as unknown[])?.length || 0,
      detailed: args.detailed
    };
  },

  async createBranch(args) {
    return {
      branchName: args.name,
      preserveHistory: args.preserveHistory,
      created: true
    };
  },

  async resumeSession(args) {
    return {
      sessionId: args.sessionId,
      resumed: true
    };
  },

  async listSkills(args) {
    return {
      category: args.category,
      active: args.active,
      skills: [] // Would be populated from actual skill registry
    };
  },

  async manageAgents(args) {
    return {
      action: args.action,
      agents: [] // Would be populated from actual agent manager
    };
  },

  async manageTasks(args) {
    return {
      action: args.action,
      tasks: [] // Would be populated from actual task manager
    };
  },

  async manageConfig(args) {
    return {
      key: args.key,
      value: args.value,
      updated: args.value !== undefined
    };
  },

  async showCost(args) {
    return {
      period: args.period,
      cost: 0,
      tokens: 0
    };
  },

  async showHelp(args) {
    const command = args.command as string;
    if (command) {
      const cmd = commandRegistry.get(command);
      return {
        command: cmd,
        help: cmd?.description
      };
    }
    return {
      commands: commandRegistry.list()
    };
  },

  async clearScreen(args) {
    return {
      cleared: true,
      historyCleared: args.history
    };
  },

  async exitSession(args) {
    return {
      exit: true,
      saved: args.save
    };
  }
};

export default defineEventHandler(async (event): Promise<CommandExecutionResponse> => {
  try {
    const body = await readBody<CommandExecutionRequest>(event);
    const { command: commandName, arguments: args = {}, context } = body;

    if (!commandName) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Command name is required'
      });
    }

    const command = commandRegistry.get(commandName);

    if (!command) {
      throw createError({
        statusCode: 404,
        statusMessage: `Unknown command: ${commandName}`
      });
    }

    // Execute based on command type
    switch (command.type) {
      case 'prompt': {
        // For prompt commands, use the LLM with the system prompt
        const systemPrompt = command.systemPrompt || '';
        const messages: LLMMessage[] = [
          ...(context?.messages as LLMMessage[] || []),
          { role: 'system', content: systemPrompt }
        ];

        const response = await client.chat({
          messages,
          temperature: 0.7,
          maxTokens: 4000
        });

        return {
          success: true,
          command: commandName,
          type: 'prompt' as CommandType,
          content: response.content
        };
      }

      case 'local': {
        // For local commands, execute the handler
        const handlerName = command.handler || '';
        const handler = localCommandHandlers[handlerName];

        if (!handler) {
          throw createError({
            statusCode: 501,
            statusMessage: `Handler not implemented: ${handlerName}`
          });
        }

        const data = await handler(args, context);

        return {
          success: true,
          command: commandName,
          type: 'local' as CommandType,
          data
        };
      }

      case 'local-jsx': {
        // For local-jsx commands, return component info for the UI
        return {
          success: true,
          command: commandName,
          type: 'local-jsx' as CommandType,
          componentState: {
            component: command.component,
            props: args,
            context
          }
        };
      }

      default:
        throw createError({
          statusCode: 400,
          statusMessage: `Unknown command type: ${command.type}`
        });
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Command execution failed';
    throw createError({
      statusCode: 500,
      statusMessage: message
    });
  }
});
