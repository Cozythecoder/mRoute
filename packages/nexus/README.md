# @mroute/nexus

Flow Nexus - Cloud-based AI swarm deployment, E2B sandbox integration, and app deployment platform for mRoute.

## Features

- **Cloud-based AI Swarm Deployment**: Deploy and manage multi-agent AI swarms with various topologies (hierarchical, mesh, ring, star)
- **Event-driven Workflow Automation**: Create and execute complex workflows with dependency management
- **E2B Sandbox Integration**: Secure code execution environments for Node.js, Python, Next.js, and more
- **Authentication & User Management**: Complete auth system with registration, login, and profile management
- **Payments & Credits**: Credit-based system with auto-refill, subscriptions, and usage tracking
- **Challenge System**: Coding challenges with leaderboards, achievements, and rewards
- **App Deployment Platform**: Deploy applications from templates or custom code

## Installation

```bash
npm install @mroute/nexus
# or
pnpm add @mroute/nexus
```

## Quick Start

```typescript
import { FlowNexus } from "@mroute/nexus";

// Initialize
const nexus = new FlowNexus({
  apiKey: "your-api-key",
  baseUrl: "https://api.flow-nexus.ruv.io/v1",
});

// Or use environment variables
const nexus = FlowNexus.fromEnv();

// Connect to services
await nexus.connect();

// Check system health
const health = await nexus.checkHealth();
console.log(`System status: ${health.status}`);
```

## Authentication

```typescript
// Register new account
const user = await nexus.register("user@example.com", "password", "User Name");

// Login
const { user, token } = await nexus.login("user@example.com", "password");

// Get profile
const profile = await nexus.getProfile();
```

## Cloud Swarm Deployment

```typescript
// Initialize swarm with hierarchical topology
const swarm = await nexus.initSwarm({
  topology: "hierarchical",
  maxAgents: 8,
  strategy: "specialized",
  autoScaling: {
    enabled: true,
    minAgents: 3,
    maxAgents: 12,
    targetCpuUtilization: 0.7,
  },
});

// Scale swarm
await nexus.scaleSwarm(swarm.id, 12);

// Execute task across swarm
const task = await nexus.swarm.executeTask(swarm.id, "Analyze codebase", {
  strategy: "parallel",
  priority: "high",
});

// Get swarm status
const status = await nexus.getSwarmStatus(swarm.id);
```

## E2B Sandbox Integration

```typescript
// Create Node.js sandbox
const sandbox = await nexus.createSandbox({
  template: "node",
  name: "dev-environment",
  installPackages: ["express", "typescript"],
  envVars: { NODE_ENV: "development" },
});

// Execute code
const result = await nexus.executeInSandbox(sandbox.id, `
  const express = require('express');
  console.log('Express version:', express.version);
`);

console.log(result.stdout);

// Upload file
await nexus.sandbox.uploadFile(sandbox.id, "/app/config.json", JSON.stringify({ port: 3000 }));

// Run tests
const testResult = await nexus.sandbox.runTests(sandbox.id);
```

## Workflow Automation

```typescript
// Create CI/CD workflow
const { id: workflowId } = await nexus.workflow.createWorkflow({
  name: "Deployment Pipeline",
  steps: [
    {
      id: "test",
      action: "run_tests",
      agent: "tester",
      parallel: true,
    },
    {
      id: "build",
      action: "build_artifacts",
      agent: "builder",
      dependsOn: ["test"],
    },
    {
      id: "deploy",
      action: "deploy",
      agent: "deployer",
      dependsOn: ["build"],
    },
  ],
  triggers: ["github_push", "manual"],
  metadata: {
    priority: 10,
    autoRollback: true,
  },
});

// Execute workflow
const execution = await nexus.executeWorkflow(workflowId, {
  branch: "main",
  commit: "abc123",
});

// Stream logs
for await (const log of nexus.workflow.streamExecutionLogs(execution.id)) {
  console.log(`[${log.level}] ${log.message}`);
}
```

## App Deployment

```typescript
// Deploy from template
const deployment = await nexus.deployApp({
  templateName: "express-api-starter",
  deploymentName: "my-api",
  variables: {
    database_url: "postgres://...",
  },
  envVars: {
    NODE_ENV: "production",
  },
  resources: {
    replicas: 3,
    cpu: 1,
    memory: 512,
  },
});

// Get deployment URL
console.log(`Deployed to: ${deployment.url}`);

// Scale deployment
await nexus.deployment.scaleDeployment(deployment.id, 5);

// Get metrics
const metrics = await nexus.deployment.getMetrics(deployment.id);
console.log(`Requests/sec: ${metrics.requests}`);
```

## Payments & Credits

```typescript
// Check balance
const balance = await nexus.getBalance();
console.log(`Credits: ${balance.credits}, rUv: ${balance.rUvTokens}`);

// Create payment link
const { url } = await nexus.createPaymentLink(50); // $50 worth of credits
console.log(`Pay here: ${url}`);

// Configure auto-refill
await nexus.configureAutoRefill({
  enabled: true,
  threshold: 100,
  amount: 50,
});

// Get transaction history
const transactions = await nexus.getTransactions({ limit: 10 });
```

## Challenge System

```typescript
// List challenges
const challenges = await nexus.listChallenges({
  difficulty: "intermediate",
  category: "algorithms",
});

// Get challenge details
const challenge = await nexus.getChallenge("two-sum");
console.log(`Reward: ${challenge.rewardCredits} credits`);

// Submit solution
const submission = await nexus.submitChallenge(
  "two-sum",
  `
  function twoSum(nums, target) {
    const map = new Map();
    for (let i = 0; i < nums.length; i++) {
      const complement = target - nums[i];
      if (map.has(complement)) {
        return [map.get(complement), i];
      }
      map.set(nums[i], i);
    }
  }
`,
  "javascript"
);

// Check leaderboard
const leaderboard = await nexus.getLeaderboard({ type: "global", limit: 10 });

// List achievements
const achievements = await nexus.challenges.listAchievements(userId);
```

## Real-time Events

```typescript
// Subscribe to database changes
const subscription = nexus.subscribeToEvents(
  "tasks",
  "INSERT",
  (payload) => {
    console.log("New task:", payload.record);
  },
  "status=eq.pending"
);

// Unsubscribe later
subscription.unsubscribe();
```

## Error Handling

```typescript
try {
  await nexus.createSandbox({ template: "node", name: "test" });
} catch (error) {
  if (error.message.includes("Authentication required")) {
    // Handle auth error
  } else if (error.message.includes("Insufficient credits")) {
    // Handle payment error
  } else {
    // Handle other errors
  }
}
```

## Advanced Usage

### Direct Manager Access

For advanced use cases, access managers directly:

```typescript
// Auth operations
await nexus.auth.requestPasswordReset("user@example.com");
await nexus.auth.verifyEmail("verification-token");
await nexus.auth.upgradeTier("pro");

// Swarm operations
await nexus.swarm.spawnAgent(swarmId, "coder", "Backend Dev", ["nodejs", "api"]);
await nexus.swarm.createFromTemplate("full-stack-dev", { maxAgents: 6 });

// Sandbox operations
await nexus.sandbox.installPackages(sandboxId, ["lodash", "axios"]);
await nexus.sandbox.buildProject(sandboxId);
const logs = await nexus.sandbox.getLogs(sandboxId, { lines: 100 });

// Workflow operations
await nexus.workflow.createCICDWorkflow("My Pipeline", {
  testCommand: "npm test",
  buildCommand: "npm run build",
  deployCommand: "npm run deploy",
});
const queueStatus = await nexus.workflow.getQueueStatus();

// Deployment operations
await nexus.deployment.updateEnvVars(deploymentId, { API_KEY: "new-key" });
const logs = await nexus.deployment.getLogs(deploymentId, { tail: 50 });

// Payment operations
const plans = await nexus.payments.getSubscriptionPlans();
await nexus.payments.subscribe("pro", "payment-method-id");
const estimate = await nexus.payments.estimateCost({
  type: "swarm",
  duration: 3600,
  resources: { cpu: 2, memory: 4096 },
});

// Challenge operations
const daily = await nexus.challenges.getDailyChallenge();
const hints = await nexus.challenges.getHints(challengeId);
const solution = await nexus.challenges.getSolution(challengeId, "javascript");
```

## Configuration

### Environment Variables

```bash
# Required
FLOW_NEXUS_API_KEY=your-api-key

# Optional
FLOW_NEXUS_BASE_URL=https://api.flow-nexus.ruv.io/v1
FLOW_NEXUS_WS_URL=wss://ws.flow-nexus.ruv.io/v1
FLOW_NEXUS_ENV=production  # or staging, development
```

### Constructor Options

```typescript
const nexus = new FlowNexus({
  apiKey: "your-api-key",
  baseUrl: "https://api.flow-nexus.ruv.io/v1",
  websocketUrl: "wss://ws.flow-nexus.ruv.io/v1",
  timeout: 30000,     // Request timeout in ms
  retries: 3,         // Number of retry attempts
  environment: "production",
});
```

## API Reference

### FlowNexus Class

The main class that orchestrates all operations. Provides high-level methods and access to sub-managers.

### Sub-managers

- **AuthManager** (`nexus.auth`): Authentication and user management
- **CloudSwarmManager** (`nexus.swarm`): AI swarm deployment and orchestration
- **E2BSandboxManager** (`nexus.sandbox`): Secure sandbox environments
- **WorkflowEngine** (`nexus.workflow`): Event-driven workflow automation
- **DeploymentManager** (`nexus.deployment`): App deployment and management
- **PaymentManager** (`nexus.payments`): Credits, payments, and subscriptions
- **ChallengeManager** (`nexus.challenges`): Coding challenges and achievements

## TypeScript Support

Full TypeScript support with exported types:

```typescript
import type {
  SwarmConfig,
  SandboxInstance,
  WorkflowDefinition,
  Challenge,
  CreditBalance,
  // ... and more
} from "@mroute/nexus";
```

## Examples

### Full-Stack Development Workflow

```typescript
// 1. Create development sandbox
const sandbox = await nexus.createNodeSandbox("dev", {
  packages: ["express", "prisma", "@prisma/client"],
});

// 2. Initialize swarm for development
const swarm = await nexus.initSwarm({
  topology: "hierarchical",
  maxAgents: 6,
  strategy: "specialized",
});

// 3. Create CI/CD workflow
const { id: workflowId } = await nexus.workflow.createCICDWorkflow("Dev Pipeline", {
  testCommand: "npm test",
  buildCommand: "npm run build",
});

// 4. Deploy to staging
const deployment = await nexus.deployApp({
  templateName: "nextjs-starter",
  deploymentName: "staging-app",
  variables: { database_url: process.env.DATABASE_URL },
});
```

### Machine Learning Pipeline

```typescript
// Create Python sandbox for ML
const sandbox = await nexus.createPythonSandbox("ml-training", {
  packages: ["tensorflow", "numpy", "pandas", "scikit-learn"],
  envVars: { CUDA_VISIBLE_DEVICES: "0" },
});

// Execute training script
const result = await nexus.executeInSandbox(sandbox.id, `
  import tensorflow as tf
  print("TensorFlow version:", tf.__version__)
  # Training code...
`);

// Deploy model as API
const deployment = await nexus.deployApp({
  appId: "ml-model-api",
  deploymentName: "model-api",
  variables: { model_path: "/models/trained" },
});
```

## License

MIT

## Support

- Documentation: https://docs.flow-nexus.ruv.io
- API Reference: https://api.flow-nexus.ruv.io/docs
- Issues: https://github.com/ruvnet/mroute/issues
