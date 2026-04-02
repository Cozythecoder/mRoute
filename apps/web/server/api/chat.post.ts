/**
 * Chat API with Tool Support
 * POST /api/chat
 * Send messages to LLM with optional tool calling support
 */

import { MRoute } from 'mroute';
import { ProviderManager } from '@mroute/core';
import { getDashboardStorage } from '~/server/utils/storage';

declare global {
  var __mrouteWebApiRuntime:
    | Promise<{ client: MRoute; manager: ProviderManager }>
    | undefined;
}

async function getRuntime(): Promise<{ client: MRoute; manager: ProviderManager }> {
  if (!globalThis.__mrouteWebApiRuntime) {
    globalThis.__mrouteWebApiRuntime = (async () => {
      const client = new MRoute();
      await client.initialize();

      return {
        client,
        manager: client.getManager(),
      };
    })().catch((error) => {
      globalThis.__mrouteWebApiRuntime = undefined;
      throw error;
    });
  }

  return globalThis.__mrouteWebApiRuntime;
}

// Tool definitions for LLM function calling
const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'FileReadTool',
      description: 'Read contents of a file at the specified path. Returns the file content as a string.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path to the file to read' },
          offset: { type: 'number', description: 'Line number to start reading from (1-indexed)' },
          limit: { type: 'number', description: 'Maximum number of lines to read' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'FileEditTool',
      description: 'Edit a file by replacing a specific string with another. The oldString must match exactly.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path to the file to edit' },
          oldString: { type: 'string', description: 'String to search for and replace' },
          newString: { type: 'string', description: 'Replacement string' },
        },
        required: ['path', 'oldString', 'newString'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'FileWriteTool',
      description: 'Create a new file or overwrite an existing file with the specified content.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path to write the file to' },
          content: { type: 'string', description: 'Content to write to the file' },
          createDirectories: { type: 'boolean', description: 'Create parent directories if they do not exist' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'GlobTool',
      description: 'Search for files matching a glob pattern. Returns a list of file paths.',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: 'Glob pattern to search for files (e.g., "**/*", "src/**/*")' },
          path: { type: 'string', description: 'Directory to search in (relative to workspace root)' },
          exclude: { type: 'array', items: { type: 'string' }, description: 'Patterns to exclude' },
          limit: { type: 'number', description: 'Maximum number of results to return' },
        },
        required: ['pattern'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'GrepTool',
      description: 'Search file contents using regular expressions. Returns matches with line numbers and context.',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: 'Regular expression pattern to search for' },
          path: { type: 'string', description: 'Directory or file to search in (relative to workspace root)' },
          glob: { type: 'string', description: 'Glob pattern to filter files (e.g., "*")' },
          caseSensitive: { type: 'boolean', description: 'Whether the search is case sensitive' },
          wholeWord: { type: 'boolean', description: 'Match whole words only' },
          limit: { type: 'number', description: 'Maximum number of matches to return' },
        },
        required: ['pattern'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'BashTool',
      description: 'Execute a shell command with safety checks. Returns stdout, stderr, and exit code.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell command to execute' },
          cwd: { type: 'string', description: 'Working directory for the command (relative to workspace root)' },
          timeout: { type: 'number', description: 'Timeout in milliseconds (max 300000 = 5 minutes)' },
          env: { type: 'object', additionalProperties: { type: 'string' }, description: 'Environment variables to set' },
          captureOutput: { type: 'boolean', description: 'Capture stdout/stderr output' },
          maxOutput: { type: 'number', description: 'Maximum output size in characters' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'WebSearchTool',
      description: 'Search the web for information. Returns search results with titles, URLs, and snippets.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query to execute' },
          numResults: { type: 'number', description: 'Number of search results to return (max 20)' },
          recencyDays: { type: 'number', description: 'Filter results to this many days back' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'WebFetchTool',
      description: 'Fetch content from a URL. Returns the extracted text content or raw HTML.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to fetch content from' },
          maxLength: { type: 'number', description: 'Maximum number of characters to return' },
          raw: { type: 'boolean', description: 'Return raw HTML instead of extracted text' },
          headers: { type: 'object', additionalProperties: { type: 'string' }, description: 'Additional HTTP headers to send' },
        },
        required: ['url'],
      },
    },
  },
];

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  try {
    const { client } = await getRuntime();

    // Check if tools are enabled
    const enableTools = body.tools === true;
    const maxToolIterations = body.maxToolIterations || 10;
    const allowDestructive = body.allowDestructive === true;

    let messages = [...body.messages];
    const toolResults: Array<{
      tool: string;
      input: unknown;
      output: unknown;
      success: boolean;
      error?: string;
    }> = [];

    // Tool calling loop
    let iterations = 0;
    let finalResponse = null;

    while (iterations < maxToolIterations) {
      iterations++;

      // Get LLM response
      const response = await client.chat({
        messages,
        provider: body.provider,
        model: body.model,
        temperature: body.temperature || 0.7,
        maxTokens: body.maxTokens || 4000,
        // Only pass tools on first iteration
        tools: iterations === 1 && enableTools ? TOOL_DEFINITIONS : undefined,
        toolChoice: iterations === 1 && enableTools ? 'auto' : undefined,
      });

      // Check for tool calls
      const toolCalls = response.toolCalls || response.tool_calls;

      if (!toolCalls || toolCalls.length === 0) {
        // No tool calls - this is the final response
        finalResponse = response;
        break;
      }

      // Execute tool calls
      const { toolRegistry, createToolExecutor, ensureToolsRegistered } = await import('@mroute/core') as any;
      ensureToolsRegistered();

      const executor = createToolExecutor({
        workspaceRoot: body.workspaceRoot || process.cwd(),
        permissions: {
          fileRead: true,
          fileWrite: allowDestructive,
          fileEdit: allowDestructive,
          commandExecute: allowDestructive,
          dangerousCommands: false,
          webAccess: true,
          webSearch: true,
          spawnAgent: false,
          useSkill: false,
          manageTasks: false,
        },
        requireApproval: allowDestructive ? async () => true : undefined,
      });

      // Execute each tool call
      const toolResponses: Array<{ role: string; content: string; name?: string; tool_call_id?: string }> = [];

      for (const toolCall of toolCalls) {
        const toolName = toolCall.function?.name || toolCall.name;
        const toolInput = JSON.parse(toolCall.function?.arguments || toolCall.arguments || '{}');

        try {
          const result = await executor.execute(toolName, toolInput);

          toolResults.push({
            tool: toolName,
            input: toolInput,
            output: result.result,
            success: result.success,
            error: result.error?.message,
          });

          toolResponses.push({
            role: 'tool',
            content: result.success
              ? JSON.stringify(result.result)
              : `Error: ${result.error?.message || 'Unknown error'}`,
            tool_call_id: toolCall.id,
            name: toolName,
          });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);

          toolResults.push({
            tool: toolName,
            input: toolInput,
            output: null,
            success: false,
            error: errorMessage,
          });

          toolResponses.push({
            role: 'tool',
            content: `Error: ${errorMessage}`,
            tool_call_id: toolCall.id,
            name: toolName,
          });
        }
      }

      // Add assistant message with tool calls
      messages.push({
        role: 'assistant',
        content: response.content || '',
        tool_calls: toolCalls,
      });

      // Add tool responses
      messages.push(...toolResponses);
    }

    if (!finalResponse) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Tool calling loop exceeded maximum iterations',
      });
    }

    const result = {
      content: finalResponse.content,
      model: finalResponse.model,
      provider: finalResponse.provider,
      usage: finalResponse.usage,
      toolResults: toolResults.length > 0 ? toolResults : undefined,
      toolIterations: iterations,
    };

    // Log the chat activity
    try {
      const storage = await getDashboardStorage();
      await storage.logActivity({
        type: 'chat',
        title: 'Chat Message',
        description: body.messages?.[body.messages.length - 1]?.content?.slice(0, 100) || 'Chat',
        provider: finalResponse.provider,
        model: finalResponse.model,
        tokens: finalResponse.usage?.totalTokens,
        cost: finalResponse.usage?.totalCost,
        status: 'success',
        metadata: {
          toolIterations: iterations,
          toolCount: toolResults.length,
        },
      });
    } catch {
      // Ignore logging errors
    }

    return result;

  } catch (error) {
    // Log the failed chat activity
    try {
      const storage = await getDashboardStorage();
      await storage.logActivity({
        type: 'chat',
        title: 'Chat Failed',
        description: error instanceof Error ? error.message : 'Unknown error',
        provider: body.provider,
        model: body.model,
        status: 'error',
        metadata: { error: error instanceof Error ? error.message : String(error) },
      });
    } catch {
      // Ignore logging errors
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Chat failed',
    });
  }
});
