/**
 * mRoute CLI - Commands Index
 * Central registry for all CLI commands
 */

import type { Command } from '../types.js';

// Command loaders for lazy loading
export const commandLoaders: Record<string, () => Promise<{ command: Command }>> = {
  init: () => import('./init.js').then(m => ({ command: m.initCommand })),
  agent: () => import('./agent.js').then(m => ({ command: m.agentCommand })),
  hooks: () => import('./hooks.js').then(m => ({ command: m.hooksCommand })),
  workflow: () => import('./workflow.js').then(m => ({ command: m.workflowCommand })),
  config: () => import('./config.js').then(m => ({ command: m.configCommand })),
  status: () => import('./status.js').then(m => ({ command: m.statusCommand })),
  memory: () => import('./memory.js').then(m => ({ command: m.memoryCommand })),
  providers: () => import('./providers.js').then(m => ({ command: m.providersCommand })),
  doctor: () => import('./doctor.js').then(m => ({ command: m.doctorCommand })),
  skills: () => import('./skills.js').then(m => ({ command: m.skillsCommand })),
  history: () => import('./history.js').then(m => ({ command: m.historyCommand })),
  tasks: () => import('./tasks.js').then(m => ({ command: m.tasksCommand })),
  compact: () => import('./compact.js').then(m => ({ command: m.compactCommand })),
  summary: () => import('./summary.js').then(m => ({ command: m.summaryCommand })),
  web: () => import('./web.js').then(m => ({ command: m.webCommand })),
  mcp: () => import('./mcp.js').then(m => ({ command: m.mcpCommand })),
  migrations: () => import('./migrations.js').then(m => ({ command: m.migrationsCommand })),
  // Auth commands
  login: () => import('./auth.js').then(m => ({ command: m.loginCommand })),
  logout: () => import('./auth.js').then(m => ({ command: m.logoutCommand })),
  account: () => import('./auth.js').then(m => ({ command: m.accountCommand })),
  apikey: () => import('./auth.js').then(m => ({ command: m.apiKeyCommand })),
  device: () => import('./auth.js').then(m => ({ command: m.deviceCommand })),
  // Slash command equivalents for CLI
  context: () => import('./context.js').then(m => ({ command: m.contextCommand })),
  branch: () => import('./branch.js').then(m => ({ command: m.branchCommand })),
  resume: () => import('./resume.js').then(m => ({ command: m.resumeCommand })),
  agents: () => import('./agents.js').then(m => ({ command: m.agentsCommand })),
  cost: () => import('./cost.js').then(m => ({ command: m.costCommand })),
  help: () => import('./help.js').then(m => ({ command: m.helpCommand })),
  clear: () => import('./clear.js').then(m => ({ command: m.clearCommand })),
  exit: () => import('./exit.js').then(m => ({ command: m.exitCommand })),
  permissions: () => import('./permissions.js').then(m => ({ command: m.permissionsCommand })),
  search: () => import('./search.js').then(m => ({ command: m.searchCommand })),
  file: () => import('./file.js').then(m => ({ command: m.fileCommand })),
  session: () => import("./session.js").then(m => ({ command: m.sessionCommand })),
  bridge: () => import('./bridge.js').then(m => ({ command: m.bridgeCommand })),
  tools: () => import('./tools.js').then(m => ({ command: m.toolsCommand })),
  review: () => import('./review.js').then(m => ({ command: m.reviewCommand })),
  ultrareview: () => import('./review.js').then(m => ({ command: m.ultrareviewCommand })),
  pr_comments: () => import('./pr.js').then(m => ({ command: m.prCommentsCommand })),
  subscribe_pr: () => import('./pr.js').then(m => ({ command: m.subscribePrCommand })),
  voice: () => import('./voice.js').then(m => ({ command: m.voiceCommand })),
  plugin: () => import('./plugin.js').then(m => ({ command: m.pluginCommand })),
  swarm: () => import('./swarm.js').then(m => ({ command: m.swarmCommand })),
  do: () => import('./do.js').then(m => ({ command: m.doCommand })),
};

// Cache for loaded commands
const loadedCommands = new Map<string, Command>();

// Load command lazily
export async function loadCommand(name: string): Promise<Command | undefined> {
  if (loadedCommands.has(name)) {
    return loadedCommands.get(name);
  }

  const loader = commandLoaders[name];
  if (!loader) return undefined;

  try {
    const { command } = await loader();
    loadedCommands.set(name, command);
    return command;
  } catch (error) {
    if (process.env.DEBUG) {
      console.error(`Failed to load command ${name}:`, error);
    }
    return undefined;
  }
}

export { initCommand } from './init.js';
export { hooksCommand } from './hooks.js';
export { workflowCommand } from './workflow.js';
export { configCommand } from './config.js';
export { statusCommand } from './status.js';
export { agentCommand } from './agent.js';
export { memoryCommand } from './memory.js';
export { providersCommand } from './providers.js';
export { doctorCommand } from './doctor.js';
export { skillsCommand } from './skills.js';
export { historyCommand } from './history.js';
export { tasksCommand } from './tasks.js';
export { compactCommand } from './compact.js';
export { summaryCommand } from './summary.js';
export { webCommand, webSearchCommand, webFetchCommand, citationsCommand } from './web.js';
export { mcpCommand } from './mcp.js';
// Slash command equivalents
export { contextCommand } from './context.js';
export { branchCommand } from './branch.js';
export { resumeCommand } from './resume.js';
export { agentsCommand } from './agents.js';
export { costCommand } from './cost.js';
export { helpCommand } from './help.js';
export { clearCommand } from './clear.js';
export { exitCommand } from './exit.js';
export { permissionsCommand } from './permissions.js';
export { searchCommand } from './search.js';
export { fileCommand } from './file.js';
export { sessionCommand } from "./session.js";
export { bridgeCommand } from './bridge.js';
export { toolsCommand } from './tools.js';
export { reviewCommand, ultrareviewCommand } from './review.js';
export { prCommentsCommand, subscribePrCommand } from './pr.js';
export { migrationsCommand } from './migrations.js';
export { voiceCommand } from './voice.js';
export { pluginCommand } from './plugin.js';
export { swarmCommand } from './swarm.js';
export { doCommand } from './do.js';
