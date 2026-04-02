# @mroute/github - GitHub Workflow Automation

AI swarm-coordinated GitHub Actions automation for CI/CD, multi-repo coordination, and release orchestration.

## Features

- **GitHub Actions Workflow Generation** - Auto-generate optimal workflows based on codebase analysis
- **AI Swarm Coordination** - Hierarchical mesh topologies with specialized agents
- **Automated Versioning** - Conventional commits, changelog generation, semantic releases
- **Testing Pipelines** - Smart test selection, coverage tracking, security scanning
- **Multi-Repository Coordination** - Cross-repo synchronization and dependency management
- **Release Orchestration** - Staged deployments, approvals, rollbacks

## Installation

```bash
npm install @mroute/github
```

## Quick Start

```typescript
import { createGitHubAutomation } from '@mroute/github';

const automation = createGitHubAutomation({
  github: {
    token: process.env.GITHUB_TOKEN,
  },
});

await automation.initialize();

// Generate swarm-coordinated workflow
const workflow = await automation.createSwarmWorkflow('./', {
  topology: 'hierarchical',
  maxAgents: 8,
});

// Write workflow to file
const path = await automation.writeWorkflow(workflow, 'swarm-ci.yml');
console.log(`Workflow created at ${path}`);
```

## Swarm Coordination

Deploy AI agents for parallel CI/CD execution:

```typescript
const { swarmId, agents } = await automation.initializeSwarm({
  topology: 'hierarchical',
  maxAgents: 6,
  strategy: 'specialized',
});

// Deploy to workflow
await automation.deploySwarmToWorkflow('owner/repo', swarmId, {
  autoOptimize: true,
  enableSelfHealing: true,
});
```

## Automated Releases

Plan and execute releases with swarm coordination:

```typescript
const result = await automation.planAndExecuteRelease({
  type: 'auto',
  environments: ['staging', 'production'],
  orchestrateSwarm: true,
});

console.log(`Released v${result.release.tagName}`);
```

## Multi-Repo Coordination

Coordinate workflows across multiple repositories:

```typescript
const result = await automation.coordinateMultiRepo(
  {
    repositories: [
      { owner: 'org', name: 'repo-a', defaultBranch: 'main' },
      { owner: 'org', name: 'repo-b', defaultBranch: 'main' },
    ],
    coordination: 'dependency-graph',
  },
  { event: 'push', branch: 'main' }
);
```

## API Reference

### Workflow Generation

- `createSwarmWorkflow(repositoryPath, config)` - Generate swarm-coordinated workflow
- `generateOptimalWorkflow(repositoryPath, options)` - Analyze and generate optimal workflow
- `analyzeWorkflows(repositoryPath)` - Analyze existing workflows for optimization

### Swarm Coordination

- `initializeSwarm(config)` - Initialize AI swarm for workflow coordination
- `deploySwarmToWorkflow(path, swarmId, options)` - Deploy swarm to GitHub Actions
- `getSwarmMetrics(swarmId)` - Get swarm performance metrics

### Release Management

- `planAndExecuteRelease(options)` - Comprehensive release with swarm coordination
- `bumpVersion(repositoryPath, options)` - Automated versioning
- `rollbackRelease(releaseId, options)` - Rollback failed releases

### Issue & PR Management

- `createIssue(title, body, options)` - Create issue with swarm triage
- `createPullRequest(title, head, base, options)` - PR with auto-review
- `automateCodeReview(prNumber, config)` - AI swarm code review
- `autoTriageIssues(options)` - Auto-triage open issues

## Configuration

```typescript
const automation = createGitHubAutomation({
  github: {
    token: process.env.GITHUB_TOKEN,
    apiUrl: 'https://api.github.com',
  },
  workflows: {
    outputDir: '.github/workflows',
    templatesDir: './templates',
  },
  swarm: {
    topology: 'hierarchical',
    maxAgents: 8,
    strategy: 'specialized',
    consensus: 'raft',
  },
  versioning: {
    scheme: 'semver',
    bumpStrategy: 'conventional-commits',
  },
  release: {
    strategy: 'semantic',
    environments: [
      { name: 'staging', deploymentStrategy: 'blue-green' },
      { name: 'production', deploymentStrategy: 'canary', requiresApproval: true },
    ],
  },
});
```

## Architecture

Based on ruflo's swarm coordination patterns:

- **Hierarchical Mesh Topology** - Central coordinator with specialized agents
- **RAFT Consensus** - Fault-tolerant leader election for coordination
- **Agent Types**: coordinator, linter, tester, security, builder, reviewer, analyzer, optimizer
- **Dependency Graph Execution** - Tasks scheduled based on dependencies

## License

MIT
