#!/usr/bin/env node
/**
 * mRoute Swarm CLI - Multi-agent coordination
 * Spawn multiple agents working together
 */
import { readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { MRoute } from 'mroute';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function loadAllAgents() {
  const agentsDir = join(__dirname, '..', 'agents');
  const files = await readdir(agentsDir);
  const yamlFiles = files.filter(f => f.endsWith('.yaml'));

  const agents = {};
  for (const file of yamlFiles) {
    const content = await readFile(join(agentsDir, file), 'utf8');
    const config = parse(content);
    agents[config.type] = config;
  }

  return agents;
}

async function runSwarm(task, agentTypes) {
  const agents = await loadAllAgents();
  const client = new MRoute();
  await client.initialize();

  console.log(`🐝 Starting swarm with ${agentTypes.length} agents`);
  console.log(`   Task: ${task}\n`);

  // Phase 1: Architect designs the solution
  if (agentTypes.includes('architect')) {
    const agent = agents['architect'];
    console.log('📐 Architect analyzing...');
    const design = await client.chat({
      provider: agent.providers.preferred,
      model: agent.providers.models[0],
      messages: [
        { role: 'system', content: agent.systemPrompt },
        { role: 'user', content: `Design a solution for: ${task}\n\nProvide high-level architecture and implementation plan.` }
      ],
      temperature: agent.parameters.temperature,
      maxTokens: agent.parameters.maxTokens
    });
    console.log(design.content);
    console.log('\n' + '─'.repeat(60) + '\n');
  }

  // Phase 2: Coder implements
  if (agentTypes.includes('coder')) {
    const agent = agents['coder'];
    console.log('💻 Coder implementing...');
    const code = await client.chat({
      provider: agent.providers.preferred,
      model: agent.providers.models[0],
      messages: [
        { role: 'system', content: agent.systemPrompt },
        { role: 'user', content: `Implement the following: ${task}` }
      ],
      temperature: agent.parameters.temperature,
      maxTokens: agent.parameters.maxTokens
    });
    console.log(code.content);
    console.log('\n' + '─'.repeat(60) + '\n');
  }

  // Phase 3: Reviewer reviews
  if (agentTypes.includes('reviewer')) {
    const agent = agents['reviewer'];
    console.log('🔍 Reviewer analyzing...');
    const review = await client.chat({
      provider: agent.providers.preferred,
      model: agent.providers.models[0],
      messages: [
        { role: 'system', content: agent.systemPrompt },
        { role: 'user', content: `Review the implementation for: ${task}` }
      ],
      temperature: agent.parameters.temperature,
      maxTokens: agent.parameters.maxTokens
    });
    console.log(review.content);
    console.log('\n' + '─'.repeat(60) + '\n');
  }

  // Phase 4: Tester generates tests
  if (agentTypes.includes('tester')) {
    const agent = agents['tester'];
    console.log('🧪 Tester generating tests...');
    const tests = await client.chat({
      provider: agent.providers.preferred,
      model: agent.providers.models[0],
      messages: [
        { role: 'system', content: agent.systemPrompt },
        { role: 'user', content: `Generate comprehensive tests for: ${task}` }
      ],
      temperature: agent.parameters.temperature,
      maxTokens: agent.parameters.maxTokens
    });
    console.log(tests.content);
  }

  console.log('\n✅ Swarm complete!');
}

const [,, task, ...agentsArg] = process.argv;

if (!task) {
  console.log(`Usage: mroute-swarm "<task>" [agent-types...]`);
  console.log(`
Examples:
  mroute-swarm "Create a REST API" architect coder reviewer tester
  mroute-swarm "Fix auth bug" coder reviewer
  mroute-swarm "Design database" architect

Available agents: architect, coder, reviewer, security-architect, tester, devops
Default: architect coder reviewer
`);
  process.exit(1);
}

const agentTypes = agentsArg.length > 0 ? agentsArg : ['architect', 'coder', 'reviewer'];
runSwarm(task, agentTypes).catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
