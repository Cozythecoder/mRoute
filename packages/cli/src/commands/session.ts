/**
 * mRoute CLI - Session Command
 * Manage chat sessions: list, create, resume, fork, export, import
 */

import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { select, input, confirm } from '../prompt.js';

// Session storage path
function getSessionsDir(): string {
  return join(homedir(), '.mroute', 'sessions');
}

// API base URL
function getApiBaseUrl(): string {
  return process.env.MROUTE_API_URL || 'http://127.0.0.1:8787';
}

// API client
async function apiFetch(path: string, options: RequestInit = {}): Promise<unknown> {
  const url = `${getApiBaseUrl()}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// List sessions action
async function listSessionsAction(ctx: CommandContext): Promise<CommandResult> {
  const filters: Record<string, string> = {};

  if (ctx.flags.archived) filters.archived = 'true';
  if (ctx.flags.provider) filters.provider = ctx.flags.provider as string;
  if (ctx.flags.model) filters.model = ctx.flags.model as string;
  if (ctx.flags.search) filters.search = ctx.flags.search as string;
  if (ctx.flags.sortBy) filters.sortBy = ctx.flags.sortBy as string;
  if (ctx.flags.sortOrder) filters.sortOrder = ctx.flags.sortOrder as string;

  const queryParams = new URLSearchParams(filters).toString();
  const query = queryParams ? `?${queryParams}` : '';

  try {
    const data = await apiFetch(`/api/sessions${query}`) as {
      sessions: Array<{
        id: string;
        title: string;
        description?: string;
        updatedAt: string;
        messageCount: number;
        totalCost: number;
        provider?: string;
        model?: string;
        isFork: boolean;
        parentId?: string;
        tags: string[];
        isArchived: boolean;
      }>;
      total: number;
    };

    if (ctx.flags.json) {
      return { success: true, data };
    }

    if (data.sessions.length === 0) {
      output.printInfo('No sessions found');
      output.printInfo('Create one with: mroute session create');
      return { success: true };
    }

    output.writeln(output.bold(`Sessions (${data.total} total)`));
    output.writeln();

    for (const session of data.sessions) {
      const forkIcon = session.isFork ? output.dim('[fork] ') : '';
      const archivedIcon = session.isArchived ? output.dim('[archived] ') : '';
      const title = output.highlight(session.title);
      const meta: string[] = [];

      if (session.messageCount > 0) {
        meta.push(`${session.messageCount} messages`);
      }
      if (session.totalCost > 0) {
        meta.push(`$${session.totalCost.toFixed(4)}`);
      }
      if (session.provider) {
        meta.push(session.provider);
      }

      const metaStr = meta.length > 0 ? output.dim(` (${meta.join(', ')})`) : '';
      const date = output.dim(new Date(session.updatedAt).toLocaleString());

      output.writeln(`  ${forkIcon}${archivedIcon}${title}${metaStr}`);
      output.writeln(`    ${output.dim(session.id)} - ${date}`);

      if (session.description) {
        output.writeln(`    ${output.dim(session.description)}`);
      }

      if (session.tags.length > 0) {
        output.writeln(`    Tags: ${output.dim(session.tags.join(', '))}`);
      }

      output.writeln();
    }

    return { success: true, data };
  } catch (err) {
    output.printError(`Failed to list sessions: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Create session action
async function createSessionAction(ctx: CommandContext): Promise<CommandResult> {
  let title = ctx.args[0] as string | undefined;
  const provider = ctx.flags.provider as string | undefined;
  const model = ctx.flags.model as string | undefined;

  // Interactive mode if no title provided
  if (!title && ctx.interactive) {
    title = await input({
      message: 'Session title:',
      placeholder: 'My Chat Session',
    });
  }

  if (!title) {
    output.printError('Title is required (provide as argument or use interactive mode)');
    return { success: false, exitCode: 1 };
  }

  try {
    const request: Record<string, unknown> = { title };
    if (provider) request.provider = provider;
    if (model) request.model = model;
    if (ctx.flags.temperature) request.temperature = parseFloat(ctx.flags.temperature as string);
    if (ctx.flags.maxTokens) request.max_tokens = parseInt(ctx.flags.maxTokens as string, 10);
    if (ctx.flags.tags) request.tags = (ctx.flags.tags as string).split(',').map(t => t.trim());

    const session = await apiFetch('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(request),
    }) as { id: string; title: string };

    if (ctx.flags.json) {
      return { success: true, data: session };
    }

    output.printSuccess(`Created session: ${output.highlight(session.title)}`);
    output.printInfo(`ID: ${session.id}`);
    output.printInfo(`Resume with: mroute session resume ${session.id}`);

    return { success: true, data: session };
  } catch (err) {
    output.printError(`Failed to create session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Resume session action
async function resumeSessionAction(ctx: CommandContext): Promise<CommandResult> {
  let sessionId = ctx.args[0] as string | undefined;

  // If no ID provided, list sessions and let user select
  if (!sessionId && ctx.interactive) {
    try {
      const data = await apiFetch('/api/sessions?sortBy=updated&sortOrder=desc') as {
        sessions: Array<{ id: string; title: string; messageCount: number }>;
      };

      if (data.sessions.length === 0) {
        output.printInfo('No sessions found. Create one with: mroute session create');
        return { success: true };
      }

      const options = data.sessions.map(s => ({
        value: s.id,
        label: `${s.title} (${s.messageCount} messages)`,
      }));

      sessionId = await select({
        message: 'Select session to resume:',
        options,
      });
    } catch (err) {
      output.printError(`Failed to list sessions: ${err instanceof Error ? err.message : String(err)}`);
      return { success: false, exitCode: 1 };
    }
  }

  if (!sessionId) {
    output.printError('Session ID is required (provide as argument or use interactive mode)');
    return { success: false, exitCode: 1 };
  }

  try {
    // Call resume API
    await apiFetch(`/api/sessions/${sessionId}/resume`, {
      method: 'POST',
    });

    const session = await apiFetch(`/api/sessions/${sessionId}`) as {
      id: string;
      title: string;
      messages: Array<{ role: string; content: string }>;
      isArchived: boolean;
    };

    if (ctx.flags.json) {
      return { success: true, data: session };
    }

    output.printSuccess(`Resumed session: ${output.highlight(session.title)}`);

    if (session.isArchived) {
      output.printInfo('Session was archived and has been unarchived');
    }

    // Show recent messages
    if (session.messages.length > 0 && !ctx.flags.quiet) {
      output.writeln();
      output.writeln(output.bold('Recent messages:'));
      const recent = session.messages.slice(-5);
      for (const msg of recent) {
        const role = msg.role.charAt(0).toUpperCase() + msg.role.slice(1);
        const content = msg.content.substring(0, 100) + (msg.content.length > 100 ? '...' : '');
        output.writeln(`${output.dim(role)}: ${content}`);
      }
    }

    output.writeln();
    output.printInfo('Use `mroute chat` to send messages to this session');

    // Store active session in environment/file for other commands
    await mkdir(getSessionsDir(), { recursive: true });
    await writeFile(
      join(getSessionsDir(), '.active'),
      sessionId,
      'utf-8'
    );

    return { success: true, data: session };
  } catch (err) {
    output.printError(`Failed to resume session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Fork session action
async function forkSessionAction(ctx: CommandContext): Promise<CommandResult> {
  let sourceId = ctx.args[0] as string | undefined;

  // If no ID provided, list sessions and let user select
  if (!sourceId && ctx.interactive) {
    try {
      const data = await apiFetch('/api/sessions?sortBy=updated&sortOrder=desc') as {
        sessions: Array<{ id: string; title: string; messageCount: number }>;
      };

      if (data.sessions.length === 0) {
        output.printInfo('No sessions found. Create one with: mroute session create');
        return { success: true };
      }

      const options = data.sessions.map(s => ({
        value: s.id,
        label: `${s.title} (${s.messageCount} messages)`,
      }));

      sourceId = await select({
        message: 'Select session to fork:',
        options,
      });
    } catch (err) {
      output.printError(`Failed to list sessions: ${err instanceof Error ? err.message : String(err)}`);
      return { success: false, exitCode: 1 };
    }
  }

  if (!sourceId) {
    output.printError('Source session ID is required (provide as argument or use interactive mode)');
    return { success: false, exitCode: 1 };
  }

  try {
    // Get source session details
    const source = await apiFetch(`/api/sessions/${sourceId}`) as {
      id: string;
      title: string;
      messages: unknown[];
    };

    let title = ctx.flags.title as string | undefined;
    if (!title && ctx.interactive) {
      title = await input({
        message: 'Title for forked session:',
        default: `${source.title} (Fork)`,
      });
    }

    const includeMessages = ctx.flags.includeMessages
      ? parseInt(ctx.flags.includeMessages as string, 10)
      : -1; // All messages by default

    const request: Record<string, unknown> = {
      title: title ?? `${source.title} (Fork)`,
    };

    if (ctx.flags.description) request.description = ctx.flags.description;
    if (includeMessages !== -1) request.includeMessages = includeMessages;
    if (ctx.flags.provider) request.newProvider = ctx.flags.provider;
    if (ctx.flags.model) request.newModel = ctx.flags.model;

    const forked = await apiFetch(`/api/sessions/${sourceId}/fork`, {
      method: 'POST',
      body: JSON.stringify(request),
    }) as { id: string; title: string; parentId: string };

    if (ctx.flags.json) {
      return { success: true, data: forked };
    }

    output.printSuccess(`Created fork: ${output.highlight(forked.title)}`);
    output.printInfo(`ID: ${forked.id}`);
    output.printInfo(`Parent: ${forked.parentId}`);
    output.printInfo(`Resume with: mroute session resume ${forked.id}`);

    return { success: true, data: forked };
  } catch (err) {
    output.printError(`Failed to fork session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Delete session action
async function deleteSessionAction(ctx: CommandContext): Promise<CommandResult> {
  let sessionId = ctx.args[0] as string | undefined;

  // If no ID provided, list sessions and let user select
  if (!sessionId && ctx.interactive) {
    try {
      const data = await apiFetch('/api/sessions?sortBy=updated&sortOrder=desc') as {
        sessions: Array<{ id: string; title: string }>;
      };

      if (data.sessions.length === 0) {
        output.printInfo('No sessions to delete');
        return { success: true };
      }

      const options = data.sessions.map(s => ({
        value: s.id,
        label: s.title,
      }));

      sessionId = await select({
        message: 'Select session to delete:',
        options,
      });
    } catch (err) {
      output.printError(`Failed to list sessions: ${err instanceof Error ? err.message : String(err)}`);
      return { success: false, exitCode: 1 };
    }
  }

  if (!sessionId) {
    output.printError('Session ID is required (provide as argument or use interactive mode)');
    return { success: false, exitCode: 1 };
  }

  // Confirm deletion unless --force flag
  if (!ctx.flags.force && ctx.interactive) {
    const confirmed = await confirm({
      message: `Are you sure you want to delete session ${sessionId}? This cannot be undone.`,
      default: false,
    });

    if (!confirmed) {
      output.printInfo('Deletion cancelled');
      return { success: true };
    }
  }

  try {
    await apiFetch(`/api/sessions/${sessionId}`, {
      method: 'DELETE',
    });

    output.printSuccess(`Deleted session ${sessionId}`);
    return { success: true };
  } catch (err) {
    output.printError(`Failed to delete session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Export session action
async function exportSessionAction(ctx: CommandContext): Promise<CommandResult> {
  let sessionId = ctx.args[0] as string | undefined;
  const format = (ctx.flags.format as 'json' | 'markdown' | 'txt' | 'html') ?? 'json';
  const outputPath = ctx.flags.output as string | undefined;

  // If no ID provided, list sessions and let user select
  if (!sessionId && ctx.interactive) {
    try {
      const data = await apiFetch('/api/sessions?sortBy=updated&sortOrder=desc') as {
        sessions: Array<{ id: string; title: string }>;
      };

      if (data.sessions.length === 0) {
        output.printInfo('No sessions to export');
        return { success: true };
      }

      const options = data.sessions.map(s => ({
        value: s.id,
        label: s.title,
      }));

      sessionId = await select({
        message: 'Select session to export:',
        options,
      });
    } catch (err) {
      output.printError(`Failed to list sessions: ${err instanceof Error ? err.message : String(err)}`);
      return { success: false, exitCode: 1 };
    }
  }

  if (!sessionId) {
    output.printError('Session ID is required (provide as argument or use interactive mode)');
    return { success: false, exitCode: 1 };
  }

  try {
    const params = new URLSearchParams();
    params.set('format', format);
    if (ctx.flags.includeMetadata) params.set('includeMetadata', 'true');
    if (ctx.flags.includeCosts) params.set('includeCosts', 'true');

    const response = await fetch(`${getApiBaseUrl()}/api/sessions/${sessionId}/export?${params}`);

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    const content = await response.text();
    const contentDisposition = response.headers.get('content-disposition');
    const filename = contentDisposition?.match(/filename="([^"]+)"/)?.[1] ?? `session-${sessionId}.${format}`;

    // Write to file or stdout
    if (outputPath) {
      await writeFile(outputPath, content, 'utf-8');
      output.printSuccess(`Exported to: ${output.highlight(outputPath)}`);
    } else if (ctx.flags.stdout) {
      process.stdout.write(content);
    } else {
      // Write to current directory with suggested filename
      await writeFile(filename, content, 'utf-8');
      output.printSuccess(`Exported to: ${output.highlight(filename)}`);
    }

    return { success: true };
  } catch (err) {
    output.printError(`Failed to export session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Import session action
async function importSessionAction(ctx: CommandContext): Promise<CommandResult> {
  const filePath = ctx.args[0] as string | undefined;

  if (!filePath) {
    output.printError('File path is required');
    return { success: false, exitCode: 1 };
  }

  try {
    const content = await readFile(filePath, 'utf-8');

    // Detect format from file extension
    const ext = filePath.split('.').pop()?.toLowerCase();
    const format = ext === 'json' ? 'json' : ext === 'md' ? 'markdown' : 'txt';

    const session = await apiFetch('/api/sessions/import', {
      method: 'POST',
      body: JSON.stringify({ data: content, format }),
    }) as { id: string; title: string };

    if (ctx.flags.json) {
      return { success: true, data: session };
    }

    output.printSuccess(`Imported session: ${output.highlight(session.title)}`);
    output.printInfo(`ID: ${session.id}`);

    return { success: true, data: session };
  } catch (err) {
    output.printError(`Failed to import session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Show session info action
async function showSessionAction(ctx: CommandContext): Promise<CommandResult> {
  const sessionId = ctx.args[0] as string | undefined;

  if (!sessionId) {
    output.printError('Session ID is required');
    return { success: false, exitCode: 1 };
  }

  try {
    const session = await apiFetch(`/api/sessions/${sessionId}`) as {
      id: string;
      title: string;
      description?: string;
      createdAt: string;
      updatedAt: string;
      messages: Array<{
        id: string;
        role: string;
        content: string;
        timestamp: string;
      }>;
      metadata: {
        provider?: string;
        model?: string;
        totalCost: number;
        totalTokens: number;
        messageCount: number;
      };
      parentId?: string;
      forkCount: number;
      isArchived: boolean;
      tags: string[];
    };

    if (ctx.flags.json) {
      return { success: true, data: session };
    }

    output.writeln(output.bold(session.title));
    if (session.description) {
      output.writeln(session.description);
    }
    output.writeln();

    output.printBox([
      `ID: ${session.id}`,
      `Created: ${new Date(session.createdAt).toLocaleString()}`,
      `Updated: ${new Date(session.updatedAt).toLocaleString()}`,
      `Status: ${session.isArchived ? 'Archived' : 'Active'}`,
      ...(session.parentId ? [`Parent: ${session.parentId}`] : []),
      ...(session.forkCount > 0 ? [`Forks: ${session.forkCount}`] : []),
    ].join('\n'), 'Session Info');

    output.writeln();

    output.printBox([
      `Messages: ${session.metadata.messageCount}`,
      ...(session.metadata.provider ? [`Provider: ${session.metadata.provider}`] : []),
      ...(session.metadata.model ? [`Model: ${session.metadata.model}`] : []),
      ...(session.metadata.totalCost > 0 ? [`Total Cost: $${session.metadata.totalCost.toFixed(4)}`] : []),
      ...(session.metadata.totalTokens > 0 ? [`Total Tokens: ${session.metadata.totalTokens.toLocaleString()}`] : []),
    ].join('\n'), 'Metadata');

    output.writeln();

    if (session.tags.length > 0) {
      output.writeln(`${output.bold('Tags:')} ${session.tags.join(', ')}`);
      output.writeln();
    }

    if (ctx.flags.messages) {
      output.writeln(output.bold('Messages:'));
      for (const msg of session.messages) {
        const role = msg.role.charAt(0).toUpperCase() + msg.role.slice(1);
        const content = msg.content.substring(0, 100) + (msg.content.length > 100 ? '...' : '');
        output.writeln(`${output.dim(role)}: ${content}`);
      }
    }

    return { success: true, data: session };
  } catch (err) {
    output.printError(`Failed to get session: ${err instanceof Error ? err.message : String(err)}`);
    return { success: false, exitCode: 1 };
  }
}

// Main session command
export const sessionCommand: Command = {
  name: 'session',
  description: 'Manage chat sessions',
  category: 'core',
  aliases: ['sessions', 's'],
  subcommands: [
    {
      name: 'list',
      description: 'List all sessions',
      aliases: ['ls'],
      options: [
        { name: 'archived', description: 'Include archived sessions', type: 'boolean' },
        { name: 'provider', description: 'Filter by provider', type: 'string' },
        { name: 'model', description: 'Filter by model', type: 'string' },
        { name: 'search', description: 'Search in title/content', type: 'string' },
        { name: 'sortBy', description: 'Sort by: created, updated, title, cost', type: 'string' },
        { name: 'sortOrder', description: 'Sort order: asc, desc', type: 'string' },
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session list', description: 'List all sessions' },
        { command: 'mroute session list --archived', description: 'List archived sessions' },
        { command: 'mroute session list --provider anthropic', description: 'Filter by provider' },
      ],
      action: listSessionsAction,
    },
    {
      name: 'create',
      description: 'Create a new session',
      aliases: ['new', 'c'],
      options: [
        { name: 'provider', description: 'Provider to use', type: 'string' },
        { name: 'model', description: 'Model to use', type: 'string' },
        { name: 'temperature', description: 'Temperature setting', type: 'number' },
        { name: 'maxTokens', description: 'Max tokens setting', type: 'number' },
        { name: 'tags', description: 'Comma-separated tags', type: 'string' },
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session create "My Session"', description: 'Create with title' },
        { command: 'mroute session create "Coding" --provider anthropic --model claude-3-opus', description: 'Create with specific model' },
      ],
      action: createSessionAction,
    },
    {
      name: 'resume',
      description: 'Resume a session',
      aliases: ['open', 'r'],
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
        { name: 'quiet', short: 'q', description: 'Minimal output', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session resume <id>', description: 'Resume session by ID' },
        { command: 'mroute session resume', description: 'Interactive session selection' },
      ],
      action: resumeSessionAction,
    },
    {
      name: 'fork',
      description: 'Fork a session (create a branch)',
      aliases: ['branch', 'f'],
      options: [
        { name: 'title', short: 't', description: 'Title for forked session', type: 'string' },
        { name: 'description', short: 'd', description: 'Description for fork', type: 'string' },
        { name: 'includeMessages', description: 'Number of messages to include (-1 for all)', type: 'number' },
        { name: 'provider', description: 'New provider for fork', type: 'string' },
        { name: 'model', description: 'New model for fork', type: 'string' },
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session fork <id>', description: 'Fork session' },
        { command: 'mroute session fork <id> -t "Experiment B"', description: 'Fork with custom title' },
        { command: 'mroute session fork <id> --provider openai', description: 'Fork with different provider' },
      ],
      action: forkSessionAction,
    },
    {
      name: 'delete',
      description: 'Delete a session',
      aliases: ['rm', 'remove'],
      options: [
        { name: 'force', short: 'f', description: 'Skip confirmation', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session delete <id>', description: 'Delete session' },
        { command: 'mroute session delete <id> --force', description: 'Delete without confirmation' },
      ],
      action: deleteSessionAction,
    },
    {
      name: 'export',
      description: 'Export a session to file',
      aliases: ['save'],
      options: [
        { name: 'format', short: 'f', description: 'Export format: json, markdown, txt, html', type: 'string' },
        { name: 'output', short: 'o', description: 'Output file path', type: 'string' },
        { name: 'stdout', description: 'Output to stdout', type: 'boolean' },
        { name: 'includeMetadata', description: 'Include metadata in export', type: 'boolean' },
        { name: 'includeCosts', description: 'Include cost information', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session export <id>', description: 'Export as JSON' },
        { command: 'mroute session export <id> -f markdown', description: 'Export as Markdown' },
        { command: 'mroute session export <id> -o backup.md', description: 'Export to specific file' },
      ],
      action: exportSessionAction,
    },
    {
      name: 'import',
      description: 'Import a session from file',
      aliases: ['load'],
      options: [
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session import backup.json', description: 'Import from JSON file' },
      ],
      action: importSessionAction,
    },
    {
      name: 'info',
      description: 'Show session details',
      aliases: ['show', 'view'],
      options: [
        { name: 'messages', short: 'm', description: 'Show messages', type: 'boolean' },
        { name: 'json', description: 'Output in JSON format', type: 'boolean' },
      ],
      examples: [
        { command: 'mroute session info <id>', description: 'Show session details' },
        { command: 'mroute session info <id> --messages', description: 'Show with messages' },
      ],
      action: showSessionAction,
    },
  ],
  examples: [
    { command: 'mroute session list', description: 'List all sessions' },
    { command: 'mroute session create "My Chat"', description: 'Create new session' },
    { command: 'mroute session resume', description: 'Resume a session (interactive)' },
    { command: 'mroute session fork <id>', description: 'Fork a session' },
  ],
};
