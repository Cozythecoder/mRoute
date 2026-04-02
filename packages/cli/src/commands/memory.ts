/**
 * mRoute CLI - Memory Command
 * Manage persistent memory - enhanced with session, durable, and team memory support
 */

import { mkdir, writeFile, readFile, readdir, unlink, access } from 'node:fs/promises';
import { join, resolve, relative } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import type { Command, CommandContext, CommandResult } from '../types.js';
import { output } from '../output.js';
import { input, select, confirm } from '../prompt.js';
import { FileMemoryStorage, SessionMemory, DurableMemory, TeamMemory, type Memory, type MemoryType } from '@mroute/core';

// Helper functions
function getProjectPath(cwd: string): string {
  return resolve(cwd);
}

async function getStorage(projectPath: string): Promise<FileMemoryStorage> {
  const storage = new FileMemoryStorage(projectPath);
  await storage.initialize();
  return storage;
}

function truncate(str: string, len: number): string {
  return str.length > len ? str.slice(0, len - 3) + '...' : str;
}

function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Action: Remember - Create a memory
async function rememberAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);
  const storage = await getStorage(projectPath);

  let content: string;
  let type: MemoryType;
  let tags: string[];

  if (ctx.args.length === 0) {
    // Interactive mode
    if (!ctx.interactive) {
      output.printError('Content required (or use --interactive flag)');
      return { success: false, exitCode: 1 };
    }

    type = await select({
      message: 'Memory type:',
      options: [
        { value: 'user', label: 'User preference', hint: 'Personal preferences and choices' },
        { value: 'project', label: 'Project info', hint: 'Architecture, patterns, decisions' },
        { value: 'feedback', label: 'Feedback', hint: 'Corrections and suggestions' },
        { value: 'reference', label: 'Reference', hint: 'Links, docs, resources' },
        { value: 'manual', label: 'Manual', hint: 'Other important info' }
      ]
    }) as MemoryType;

    content = await input({
      message: 'What should I remember?',
      validate: (v) => v.length > 0 || 'Content is required'
    });

    const tagsInput = await input({
      message: 'Tags (comma-separated, optional):',
      default: ''
    });
    tags = tagsInput.split(',').map(t => t.trim()).filter(Boolean);
  } else {
    // Direct mode
    content = ctx.args.join(' ');
    type = (ctx.flags.type as MemoryType) || 'manual';
    const tagsFlag = ctx.flags.tags as string;
    tags = tagsFlag ? tagsFlag.split(',').map(t => t.trim()).filter(Boolean) : [];
  }

  // Create memory
  const memory: Memory = {
    id: randomUUID(),
    content,
    type,
    source: 'durable',
    status: 'active',
    projectPath,
    tags: [...tags, type, 'manual'],
    createdAt: new Date(),
    updatedAt: new Date(),
    metadata: { manuallyCreated: true }
  };

  await storage.save(memory);

  output.printSuccess(`Memory saved: ${truncate(content, 50)}`);
  output.printInfo(`Type: ${type}, ID: ${memory.id.slice(0, 8)}`);

  // Promote to Magic Doc if requested
  if (ctx.flags.promote || ctx.flags['magic-doc']) {
    const durableMemory = new DurableMemory(projectPath);
    await durableMemory.initialize();
    await durableMemory.promote(memory.id);
    await durableMemory.updateMagicDoc(projectPath);
    output.printSuccess('Added to CLAUDE.md');
  }

  return { success: true, data: memory };
}

// Action: List memories
async function listAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);
  const storage = await getStorage(projectPath);

  const source = ctx.flags.source as string || 'all';
  const type = ctx.flags.type as string;
  const limit = parseInt(ctx.flags.limit as string || '20', 10);

  const sources = source === 'all'
    ? ['session', 'durable', 'team']
    : source.split(',');

  const types = type ? type.split(',') : undefined;

  const memories = await storage.list({
    sources: sources as any[],
    types: types as any[],
    limit
  });

  if (memories.length === 0) {
    output.printInfo('No memories found');
    output.printInfo(`Use "mroute memory remember <content>" to create one`);
    return { success: true };
  }

  if (ctx.flags.json) {
    return { success: true, data: memories };
  }

  output.printTable({
    columns: [
      { key: 'id', header: 'ID', width: 10, format: (v) => String(v).slice(0, 8) },
      { key: 'type', header: 'Type', width: 12 },
      { key: 'source', header: 'Source', width: 10 },
      { key: 'content', header: 'Content', width: 40, format: (v) => truncate(String(v), 37) },
      { key: 'tags', header: 'Tags', width: 15, format: (v) => truncate(Array.isArray(v) ? v.join(', ') : '', 14) },
      { key: 'updated', header: 'Updated', width: 16, format: () => formatDate(new Date()) }
    ],
    data: memories.map(m => ({
      id: m.id,
      type: m.type,
      source: m.source,
      content: m.content,
      tags: m.tags,
      updated: formatDate(m.updatedAt)
    }))
  });

  output.printInfo(`\nTotal: ${memories.length} memories`);

  return { success: true };
}

// Action: Search memories
async function searchAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);
  const storage = await getStorage(projectPath);

  const query = ctx.args[0];
  if (!query) {
    output.printError('Search query required');
    return { success: false, exitCode: 1 };
  }

  const limit = parseInt(ctx.flags.limit as string || '10', 10);
  const source = ctx.flags.source as string;

  const sources = source ? source.split(',') as any[] : undefined;

  const results = await storage.search(query, { sources, limit });

  if (results.length === 0) {
    output.printInfo(`No results for "${query}"`);
    return { success: true };
  }

  if (ctx.flags.json) {
    return { success: true, data: results };
  }

  output.printInfo(`Found ${results.length} result(s) for "${query}":\n`);

  for (const result of results) {
    const m = result.memory;
    output.writeln(output.highlight(m.content.slice(0, 100) + (m.content.length > 100 ? '...' : '')));
    output.writeln(`  ${output.dim('ID:')} ${m.id.slice(0, 8)} ${output.dim('Type:')} ${m.type} ${output.dim('Score:')} ${Math.round(result.score * 100)}%`);

    if (result.highlights && result.highlights.length > 0) {
      for (const highlight of result.highlights.slice(0, 2)) {
        output.writeln(`  ${output.dim('...')}${highlight}${output.dim('...')}`);
      }
    }
    output.writeln('');
  }

  return { success: true };
}

// Action: Browse memories interactively
async function browseAction(ctx: CommandContext): Promise<CommandResult> {
  if (!ctx.interactive) {
    output.printError('Browse requires interactive terminal');
    return { success: false, exitCode: 1 };
  }

  const projectPath = getProjectPath(ctx.cwd);
  const storage = await getStorage(projectPath);

  let filter = {};

  while (true) {
    const memories = await storage.list({ ...filter, limit: 50 });

    if (memories.length === 0) {
      output.printInfo('No memories found');
      const createNew = await confirm({
        message: 'Create a new memory?',
        default: false
      });
      if (createNew) {
        return rememberAction(ctx);
      }
      return { success: true };
    }

    // Show memories as options
    const options = memories.map(m => ({
      value: m.id,
      label: `${m.type} | ${truncate(m.content, 50)}`,
      hint: `${m.source} | ${m.tags.slice(0, 2).join(', ')}`
    }));

    options.push({ value: '__filter', label: '🔍 Filter memories...', hint: '' });
    options.push({ value: '__exit', label: 'Exit browse', hint: '' });

    const selected = await select({
      message: `Select a memory (${memories.length} total):`,
      options
    });

    if (selected === '__exit') {
      return { success: true };
    }

    if (selected === '__filter') {
      const typeFilter = await select({
        message: 'Filter by type:',
        options: [
          { value: 'all', label: 'All types' },
          { value: 'user', label: 'User' },
          { value: 'project', label: 'Project' },
          { value: 'feedback', label: 'Feedback' },
          { value: 'reference', label: 'Reference' }
        ]
      });

      if (typeFilter !== 'all') {
        filter = { types: [typeFilter] };
      } else {
        filter = {};
      }
      continue;
    }

    // Show memory detail
    const memory = memories.find(m => m.id === selected);
    if (!memory) continue;

    output.writeln('');
    output.writeln(output.bold('Memory Details:'));
    output.writeln(`  ID: ${memory.id}`);
    output.writeln(`  Type: ${output.highlight(memory.type)}`);
    output.writeln(`  Source: ${memory.source}`);
    output.writeln(`  Status: ${memory.status}`);
    output.writeln(`  Created: ${formatDate(memory.createdAt)}`);
    output.writeln(`  Updated: ${formatDate(memory.updatedAt)}`);
    output.writeln(`  Tags: ${memory.tags.join(', ')}`);
    output.writeln('');
    output.writeln(output.bold('Content:'));
    output.writeln(memory.content);
    output.writeln('');

    // Action menu
    const action = await select({
      message: 'Action:',
      options: [
        { value: 'back', label: 'Back to list' },
        { value: 'promote', label: 'Promote to durable/Magic Doc' },
        { value: 'delete', label: 'Delete' }
      ]
    });

    if (action === 'promote') {
      const durableMemory = new DurableMemory(projectPath);
      await durableMemory.initialize();
      await durableMemory.promote(memory.id);
      output.printSuccess('Memory promoted to durable');

      const updateDoc = await confirm({
        message: 'Update CLAUDE.md?',
        default: true
      });
      if (updateDoc) {
        await durableMemory.updateMagicDoc(projectPath);
        output.printSuccess('CLAUDE.md updated');
      }
    } else if (action === 'delete') {
      const confirmed = await confirm({
        message: 'Delete this memory?',
        default: false
      });
      if (confirmed) {
        await storage.delete(memory.id);
        output.printSuccess('Memory deleted');
      }
    }
  }
}

// Action: Promote memory
async function promoteAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);
  const storage = await getStorage(projectPath);

  const memoryId = ctx.args[0];
  if (!memoryId) {
    output.printError('Memory ID required');
    return { success: false, exitCode: 1 };
  }

  const memory = await storage.get(memoryId);
  if (!memory) {
    output.printError(`Memory not found: ${memoryId}`);
    return { success: false, exitCode: 1 };
  }

  const durableMemory = new DurableMemory(projectPath);
  await durableMemory.initialize();

  const promoted = await durableMemory.promote(memory.id);
  if (!promoted) {
    output.printError('Failed to promote memory');
    return { success: false, exitCode: 1 };
  }

  output.printSuccess(`Promoted: ${truncate(memory.content, 40)}`);

  // Update Magic Doc if requested
  if (ctx.flags['magic-doc'] !== false) {
    const updates = await durableMemory.updateMagicDoc(projectPath);
    if (updates.length > 0) {
      output.printSuccess(`Updated CLAUDE.md (${updates.length} section${updates.length === 1 ? '' : 's'})`);
    }
  }

  return { success: true, data: promoted };
}

// Action: Delete memory
async function deleteAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);
  const storage = await getStorage(projectPath);

  const memoryId = ctx.args[0];
  if (!memoryId) {
    output.printError('Memory ID required');
    return { success: false, exitCode: 1 };
  }

  const memory = await storage.get(memoryId);
  if (!memory) {
    output.printError(`Memory not found: ${memoryId}`);
    return { success: false, exitCode: 1 };
  }

  // Confirm unless --force
  if (!ctx.flags.force) {
    if (ctx.interactive) {
      const confirmed = await confirm({
        message: `Delete: ${truncate(memory.content, 50)}?`,
        default: false
      });
      if (!confirmed) {
        output.printInfo('Cancelled');
        return { success: true };
      }
    } else {
      output.printError('Use --force to delete without confirmation');
      return { success: false, exitCode: 1 };
    }
  }

  await storage.delete(memoryId);
  output.printSuccess('Memory deleted');

  return { success: true };
}

// Action: Team sync
async function teamAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);

  const subcommand = ctx.args[0] || 'status';
  const remoteUrl = ctx.flags.remote as string || process.env.MROUTE_TEAM_MEMORY_URL;

  const teamMemory = new TeamMemory(projectPath, {
    remoteUrl,
    autoSync: false
  });
  await teamMemory.initialize();

  switch (subcommand) {
    case 'status': {
      const status = teamMemory.getSyncStatus();
      output.writeln(output.bold('Team Memory Status:'));
      output.writeln(`  Sync status: ${status.syncStatus}`);
      output.writeln(`  Last sync: ${status.lastSyncAt.getTime() > 0 ? formatDate(status.lastSyncAt) : 'never'}`);
      output.writeln(`  Pending pulls: ${status.pendingPulls}`);
      output.writeln(`  Pending pushes: ${status.pendingPushes}`);
      output.writeln(`  Conflicts: ${status.conflicts}`);

      if (remoteUrl) {
        output.writeln(`  Remote URL: ${remoteUrl}`);
      }

      const memories = await teamMemory.getTeamMemories();
      output.writeln(`\nTeam memories: ${memories.length}`);
      return { success: true, data: status };
    }

    case 'sync': {
      if (!remoteUrl) {
        output.printError('No remote URL configured. Set MROUTE_TEAM_MEMORY_URL or use --remote flag');
        return { success: false, exitCode: 1 };
      }

      output.printInfo('Syncing team memories...');
      const result = await teamMemory.sync();
      output.printSuccess(`Pulled ${result.pulled}, pushed ${result.pushed}`);
      if (result.conflicts > 0) {
        output.printWarning(`${result.conflicts} conflict(s), ${result.resolved} resolved`);
      }
      return { success: true, data: result };
    }

    case 'pull': {
      if (!remoteUrl) {
        output.printError('No remote URL configured');
        return { success: false, exitCode: 1 };
      }

      output.printInfo('Pulling from team...');
      const result = await teamMemory.pull();
      output.printSuccess(`Pulled ${result.pulled} memory(s)`);
      if (result.conflicts > 0) {
        output.printWarning(`${result.conflicts} conflict(s) need resolution`);
      }
      return { success: true, data: result };
    }

    case 'push': {
      if (!remoteUrl) {
        output.printError('No remote URL configured');
        return { success: false, exitCode: 1 };
      }

      output.printInfo('Pushing to team...');
      const result = await teamMemory.push();
      output.printSuccess(`Pushed ${result.pushed} memory(s)`);
      return { success: true, data: result };
    }

    case 'share': {
      // Share current durable memories
      const content = ctx.args[1];
      if (!content) {
        output.printError('Content to share required');
        return { success: false, exitCode: 1 };
      }

      const type = (ctx.flags.type as MemoryType) || 'project';
      const tags = (ctx.flags.tags as string)?.split(',').map(t => t.trim()).filter(Boolean) || [];

      const shared = await teamMemory.share(content, type, projectPath, [...tags, 'shared']);
      output.printSuccess(`Shared: ${truncate(content, 40)}`);
      return { success: true, data: shared };
    }

    default:
      output.printError(`Unknown team subcommand: ${subcommand}`);
      output.printInfo('Usage: mroute memory team [status|sync|pull|push|share]');
      return { success: false, exitCode: 1 };
  }
}

// Action: Extract from session
async function extractAction(ctx: CommandContext): Promise<CommandResult> {
  const projectPath = getProjectPath(ctx.cwd);
  const sessionId = ctx.flags.session as string || 'cli-session';

  // Read from stdin if available
  let input = ctx.args.join(' ');
  if (!input && !process.stdin.isTTY) {
    // Read from stdin
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    input = Buffer.concat(chunks).toString('utf-8');
  }

  if (!input.trim()) {
    output.printError('Conversation input required');
    return { success: false, exitCode: 1 };
  }

  // Parse conversation (simple line-based)
  const lines = input.split('\n').filter(l => l.trim());
  const messages = lines.map(line => {
    if (line.startsWith('User:') || line.startsWith('user:')) {
      return { role: 'user' as const, content: line.slice(5).trim(), timestamp: new Date() };
    }
    if (line.startsWith('Assistant:') || line.startsWith('assistant:')) {
      return { role: 'assistant' as const, content: line.slice(10).trim(), timestamp: new Date() };
    }
    return { role: 'user' as const, content: line, timestamp: new Date() };
  });

  const sessionMemory = new SessionMemory(projectPath, {
    autoExtract: true,
    extractThreshold: parseFloat(ctx.flags.threshold as string || '0.7')
  });

  await sessionMemory.initialize();

  const extracted = await sessionMemory.processSession({
    sessionId,
    projectPath,
    messages
  });

  if (extracted.length === 0) {
    output.printInfo('No memories extracted');
    return { success: true };
  }

  output.printSuccess(`Extracted ${extracted.length} memory(s):`);

  for (const memory of extracted) {
    output.writeln(`  [${memory.type}] ${truncate(memory.content, 50)}`);
    if (memory.metadata?.confidence) {
      output.writeln(`    Confidence: ${Math.round((memory.metadata.confidence as number) * 100)}%`);
    }
  }

  return { success: true, data: extracted };
}

// Action: Show help
async function memoryAction(ctx: CommandContext): Promise<CommandResult> {
  output.printInfo('Memory commands:');
  output.printList([
    'mroute memory remember <content>     - Create a memory',
    'mroute memory list                   - List all memories',
    'mroute memory search <query>         - Search memories',
    'mroute memory browse                 - Interactive browser (TTY only)',
    'mroute memory promote <id>           - Promote to durable/Magic Doc',
    'mroute memory delete <id>            - Delete a memory',
    'mroute memory extract <input>        - Extract from conversation',
    'mroute memory team status            - Team sync status',
    'mroute memory team sync              - Sync with team',
    'mroute memory team share <content>   - Share with team'
  ]);
  return { success: true };
}

// Main command definition
export const memoryCommand: Command = {
  name: 'memory',
  description: 'Manage persistent memory (session, durable, team)',
  category: 'memory',
  aliases: ['mem', 'remember'],
  options: [
    { name: 'type', short: 't', description: 'Memory type (user/project/feedback/reference)', type: 'string' },
    { name: 'tags', description: 'Comma-separated tags', type: 'string' },
    { name: 'source', short: 's', description: 'Filter by source', type: 'string' },
    { name: 'limit', short: 'l', description: 'Max results', type: 'number' },
    { name: 'promote', short: 'p', description: 'Promote to Magic Doc', type: 'boolean' },
    { name: 'magic-doc', description: 'Update CLAUDE.md on promote', type: 'boolean' },
    { name: 'remote', short: 'r', description: 'Team memory remote URL', type: 'string' },
    { name: 'session', description: 'Session ID for extraction', type: 'string' },
    { name: 'threshold', description: 'Extraction confidence threshold', type: 'number' },
    { name: 'force', short: 'f', description: 'Force without confirmation', type: 'boolean' },
    { name: 'json', description: 'Output in JSON', type: 'boolean' }
  ],
  subcommands: [
    {
      name: 'remember',
      description: 'Create a memory (interactive or direct)',
      aliases: ['add', 'create', 'note'],
      options: [
        { name: 'type', short: 't', description: 'Memory type', type: 'string' },
        { name: 'tags', description: 'Comma-separated tags', type: 'string' },
        { name: 'promote', short: 'p', description: 'Promote to Magic Doc', type: 'boolean' }
      ],
      action: rememberAction
    },
    {
      name: 'list',
      description: 'List memories',
      aliases: ['ls', 'show'],
      options: [
        { name: 'source', short: 's', description: 'Filter by source (session/durable/team/all)', type: 'string' },
        { name: 'type', short: 't', description: 'Filter by type', type: 'string' },
        { name: 'limit', short: 'l', description: 'Max results', type: 'number' },
        { name: 'json', description: 'Output in JSON', type: 'boolean' }
      ],
      action: listAction
    },
    {
      name: 'search',
      description: 'Search memories',
      aliases: ['find', 'query'],
      options: [
        { name: 'source', short: 's', description: 'Filter by source', type: 'string' },
        { name: 'limit', short: 'l', description: 'Max results', type: 'number' },
        { name: 'json', description: 'Output in JSON', type: 'boolean' }
      ],
      action: searchAction
    },
    {
      name: 'browse',
      description: 'Interactive memory browser (TTY only)',
      aliases: ['ui', 'interactive'],
      action: browseAction
    },
    {
      name: 'promote',
      description: 'Promote session memory to durable/Magic Doc',
      aliases: ['upgrade', 'pin'],
      options: [
        { name: 'magic-doc', description: 'Update CLAUDE.md', type: 'boolean' }
      ],
      action: promoteAction
    },
    {
      name: 'delete',
      description: 'Delete a memory',
      aliases: ['rm', 'remove'],
      options: [
        { name: 'force', short: 'f', description: 'Force without confirmation', type: 'boolean' }
      ],
      action: deleteAction
    },
    {
      name: 'extract',
      description: 'Extract memories from conversation',
      aliases: ['auto', 'parse'],
      options: [
        { name: 'session', description: 'Session ID', type: 'string' },
        { name: 'threshold', description: 'Confidence threshold', type: 'number' }
      ],
      action: extractAction
    },
    {
      name: 'team',
      description: 'Team memory sync',
      options: [
        { name: 'remote', short: 'r', description: 'Remote URL', type: 'string' }
      ],
      subcommands: [
        {
          name: 'status',
          description: 'Show sync status',
          action: teamAction
        },
        {
          name: 'sync',
          description: 'Full sync (pull + push)',
          action: teamAction
        },
        {
          name: 'pull',
          description: 'Pull from remote',
          action: teamAction
        },
        {
          name: 'push',
          description: 'Push to remote',
          action: teamAction
        },
        {
          name: 'share',
          description: 'Share content with team',
          options: [
            { name: 'type', short: 't', description: 'Content type', type: 'string' },
            { name: 'tags', description: 'Tags', type: 'string' }
          ],
          action: teamAction
        }
      ],
      action: teamAction
    }
  ],
  examples: [
    { command: 'mroute memory remember "User prefers dark mode"', description: 'Create a user preference' },
    { command: 'mroute memory remember --type=project "Uses Vue 3 with TypeScript"', description: 'Create project memory' },
    { command: 'mroute memory list --source=durable', description: 'List durable memories' },
    { command: 'mroute memory search "dark mode"', description: 'Search memories' },
    { command: 'mroute memory browse', description: 'Interactive browser' },
    { command: 'mroute memory team sync', description: 'Sync team memories' }
  ],
  action: memoryAction
};
