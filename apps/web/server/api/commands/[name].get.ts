import { commandRegistry } from '@mroute/core';

export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name');

  if (!name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Command name is required'
    });
  }

  const command = commandRegistry.get(name);

  if (!command) {
    throw createError({
      statusCode: 404,
      statusMessage: `Unknown command: ${name}`
    });
  }

  return {
    name: command.name,
    description: command.description,
    type: command.type,
    category: command.category,
    aliases: command.aliases || [],
    arguments: command.arguments || [],
    examples: command.examples || [],
    systemPrompt: command.type === 'prompt' ? command.systemPrompt : undefined,
    handler: command.type === 'local' ? command.handler : undefined,
    component: command.type === 'local-jsx' ? command.component : undefined,
    requiresSession: command.requiresSession,
    terminalEnabled: command.terminalEnabled,
    webEnabled: command.webEnabled
  };
});
