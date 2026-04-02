import { commandRegistry, commandDefinitions, type CommandDefinition } from '@mroute/core';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const category = query.category as string | undefined;
  const search = query.search as string | undefined;
  const platform = query.platform as 'web' | 'terminal' | undefined;

  let commands: CommandDefinition[];

  if (search) {
    commands = commandRegistry.search(search);
  } else if (category) {
    commands = commandRegistry.list(category as 'context' | 'session' | 'agent' | 'skill' | 'task' | 'config' | 'utility' | 'system');
  } else {
    commands = commandDefinitions;
  }

  // Filter by platform if specified
  if (platform === 'web') {
    commands = commands.filter(cmd => cmd.webEnabled);
  } else if (platform === 'terminal') {
    commands = commands.filter(cmd => cmd.terminalEnabled);
  }

  return {
    object: 'list',
    data: commands.map(cmd => ({
      name: cmd.name,
      description: cmd.description,
      type: cmd.type,
      category: cmd.category,
      aliases: cmd.aliases || [],
      arguments: cmd.arguments || [],
      examples: cmd.examples || [],
      requiresSession: cmd.requiresSession,
      terminalEnabled: cmd.terminalEnabled,
      webEnabled: cmd.webEnabled
    }))
  };
});
