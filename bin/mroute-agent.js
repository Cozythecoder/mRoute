#!/usr/bin/env node
/**
 * mRoute Agent CLI - Direct agent execution
 * Spawn specific agents for tasks
 */
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { MRoute } from 'mroute';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function loadAgentConfig(agentType) {
  const configPath = join(__dirname, '..', 'agents', `${agentType}.yaml`);
  const content = await readFile(configPath, 'utf8');
  return parse(content);
}

async function spawnAgent(agentType, task) {
  const config = await loadAgentConfig(agentType);

  console.log(`🤖 Spawning ${config.type} agent v${config.version}`);
  console.log(`   Task: ${task}`);
  console.log(`   Provider: ${config.providers.preferred}`);

  const client = new MRoute();
  await client.initialize();

  const response = await client.chat({
    provider: config.providers.preferred,
    model: config.providers.models[0],
    messages: [
      { role: 'system', content: config.systemPrompt },
      { role: 'user', content: task }
    ],
    temperature: config.parameters.temperature,
    maxTokens: config.parameters.maxTokens
  });

  console.log('\n📤 Output:');
  console.log(response.content);

  if (response.cost) {
    console.log(`\n💰 Cost: $${response.cost.totalCost.toFixed(6)} | Tokens: ${response.usage.totalTokens}`);
  }
}

const [,, agentType, ...taskParts] = process.argv;
const task = taskParts.join(' ');

if (!agentType || !task) {
  console.log(`Usage: mroute-agent <agent-type> "<task>"`);
  console.log(`
Available agents:
  architect          System design and architecture
  coder              Code implementation
  reviewer           Code review
  security-architect   Security review
  tester               Test generation
  devops               Infrastructure and deployment
`);
  process.exit(1);
}

spawnAgent(agentType, task).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
