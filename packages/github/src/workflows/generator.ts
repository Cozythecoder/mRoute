/**
 * Workflow Generator
 *
 * Generates optimal GitHub Actions workflows based on codebase analysis.
 * Supports both standard and AI swarm-coordinated workflows.
 */

import { promises as fs } from 'fs';
import { join, resolve } from 'path';
import {
  Workflow,
  SwarmWorkflow,
  Job,
  Step,
  TriggerConfig,
  AgentTask,
  SwarmCoordinationConfig,
  WorkflowGenerationError,
} from '../types/index.js';
import { GitHubClient } from '../utils/github-client.js';

export interface WorkflowGeneratorConfig {
  outputDir: string;
  templatesDir?: string;
  githubClient: GitHubClient;
}

interface CodebaseAnalysis {
  languages: string[];
  frameworks: string[];
  packageManagers: string[];
  testFrameworks: string[];
  buildTools: string[];
  hasDocker: boolean;
  hasTests: boolean;
  hasLinting: boolean;
  hasTypeChecking: boolean;
  securityTools: string[];
}

const SWARM_AGENTS: AgentTask[] = [
  { id: 'linter', type: 'linter', name: 'Code Quality Agent', description: 'Lint code and check formatting', priority: 'high' },
  { id: 'security', type: 'security', name: 'Security Scanner', description: 'Run security scans and vulnerability checks', priority: 'critical' },
  { id: 'tester', type: 'tester', name: 'Test Executor', description: 'Execute test suites and generate coverage', priority: 'high' },
  { id: 'builder', type: 'builder', name: 'Build Orchestrator', description: 'Build and package artifacts', priority: 'high' },
  { id: 'reviewer', type: 'reviewer', name: 'Code Reviewer', description: 'Perform automated code review', priority: 'normal' },
  { id: 'analyzer', type: 'analyzer', name: 'Impact Analyzer', description: 'Analyze code changes and test impact', priority: 'normal' },
];

export class WorkflowGenerator {
  private config: WorkflowGeneratorConfig;
  private templates: Map<string, Workflow> = new Map();

  constructor(config: WorkflowGeneratorConfig) {
    this.config = config;
  }

  async initialize(): Promise<void> {
    await this.loadTemplates();
  }

  /**
   * Generate an optimal workflow based on codebase analysis
   */
  async generate(
    repositoryPath: string,
    options: {
      analyzeLanguages?: boolean;
      detectFrameworks?: boolean;
      enableSwarm?: boolean;
    } = {}
  ): Promise<Workflow | SwarmWorkflow> {
    const analysis = await this.analyzeCodebase(repositoryPath);

    if (options.enableSwarm) {
      return this.generateSwarmWorkflow(repositoryPath, {
        topology: 'hierarchical',
        maxAgents: 6,
        strategy: 'specialized',
      }, analysis);
    }

    return this.generateStandardWorkflow(analysis);
  }

  /**
   * Generate an AI swarm-coordinated workflow
   */
  async generateSwarmWorkflow(
    repositoryPath: string,
    swarmConfig: SwarmCoordinationConfig,
    analysis?: CodebaseAnalysis
  ): Promise<SwarmWorkflow> {
    const codebaseAnalysis = analysis || await this.analyzeCodebase(repositoryPath);

    const swarmWorkflow: SwarmWorkflow = {
      name: 'Intelligent CI/CD with Swarm Coordination',
      on: {
        push: {
          branches: ['main', 'develop'],
        },
        pull_request: {
          branches: ['main'],
        },
      },
      env: {
        NODE_VERSION: '20',
        SWARM_TOPOLOGY: swarmConfig.topology,
        MAX_AGENTS: String(swarmConfig.maxAgents),
        ENABLE_LEARNING: 'true',
      },
      jobs: this.generateSwarmJobs(swarmConfig, codebaseAnalysis),
      swarmConfig: {
        ...swarmConfig,
        consensus: swarmConfig.consensus || 'raft',
        taskTimeoutMs: swarmConfig.taskTimeoutMs || 300000,
        checkpointIntervalMs: swarmConfig.checkpointIntervalMs || 60000,
      },
      agentTasks: this.selectAgentsForRepo(codebaseAnalysis),
      coordinationStrategy: 'dependency-graph',
    };

    return swarmWorkflow;
  }

  /**
   * Generate a standard (non-swarm) workflow
   */
  async generateStandardWorkflow(analysis: CodebaseAnalysis): Promise<Workflow> {
    const jobs: Record<string, Job> = {
      'analyze-codebase': {
        name: 'Analyze Codebase',
        'runs-on': 'ubuntu-latest',
        outputs: {
          'cache-key': '${{ steps.cache.outputs.key }}',
        },
        steps: [
          {
            name: 'Checkout code',
            uses: 'actions/checkout@v4',
          },
          {
            name: 'Analyze repository structure',
            id: 'analyze',
            run: 'echo "languages=${{ join(analysis.languages, \",\") }}" >> $GITHUB_OUTPUT',
          },
        ],
      },
    };

    // Add jobs based on detected capabilities
    if (analysis.hasLinting) {
      jobs['lint-code'] = {
        name: 'Lint Code',
        'runs-on': 'ubuntu-latest',
        needs: 'analyze-codebase',
        steps: [
          {
            name: 'Checkout code',
            uses: 'actions/checkout@v4',
          },
          {
            name: 'Setup Node.js',
            uses: 'actions/setup-node@v4',
            with: {
              'node-version': '20',
              cache: analysis.packageManagers.includes('pnpm') ? 'pnpm' :
                     analysis.packageManagers.includes('yarn') ? 'yarn' : 'npm',
            },
          },
          {
            name: 'Install dependencies',
            run: this.getInstallCommand(analysis.packageManagers),
          },
          {
            name: 'Run linters',
            run: this.getLintCommand(analysis),
          },
        ],
      };
    }

    if (analysis.hasTests) {
      jobs['run-tests'] = {
        name: 'Run Tests',
        'runs-on': 'ubuntu-latest',
        needs: analysis.hasLinting ? ['analyze-codebase', 'lint-code'] : 'analyze-codebase',
        strategy: analysis.testFrameworks.length > 1 ? {
          failFast: false,
          matrix: {
            'test-framework': analysis.testFrameworks,
          },
        } : undefined,
        steps: [
          {
            name: 'Checkout code',
            uses: 'actions/checkout@v4',
          },
          {
            name: 'Setup environment',
            uses: 'actions/setup-node@v4',
            with: {
              'node-version': '20',
              cache: 'npm',
            },
          },
          {
            name: 'Install dependencies',
            run: 'npm ci',
          },
          {
            name: 'Run test suite',
            run: this.getTestCommand(analysis),
          },
        ],
      };
    }

    return {
      name: 'Generated CI/CD Workflow',
      on: {
        push: {
          branches: ['main', 'develop'],
        },
        pull_request: {
          branches: ['main'],
        },
      },
      jobs,
    };
  }

  /**
   * Save workflow to file
   */
  async saveWorkflow(
    workflow: Workflow | SwarmWorkflow,
    filename: string
  ): Promise<string> {
    const outputPath = join(this.config.outputDir, filename);
    const yaml = this.workflowToYaml(workflow);
    await fs.writeFile(outputPath, yaml, 'utf-8');
    return outputPath;
  }

  /**
   * Write workflow to file
   */
  async writeWorkflow(
    workflow: Workflow | SwarmWorkflow,
    filename?: string
  ): Promise<string> {
    const yaml = this.workflowToYaml(workflow);
    const name = filename || `${workflow.name.toLowerCase().replace(/\s+/g, '-')}.yml`;
    const outputPath = join(this.config.outputDir, name);

    await fs.mkdir(this.config.outputDir, { recursive: true });
    await fs.writeFile(outputPath, yaml, 'utf-8');
    return outputPath;
  }

  /**
   * Get available workflow templates
   */
  getAvailableTemplates(): { name: string; description: string; category: string }[] {
    return [
      { name: 'ci', description: 'Continuous Integration', category: 'core' },
      { name: 'cd', description: 'Continuous Deployment', category: 'core' },
      { name: 'security', description: 'Security Scanning', category: 'security' },
      { name: 'swarm', description: 'AI Swarm Coordination', category: 'advanced' },
    ];
  }

  /**
   * Create automation rule
   */
  async createAutomationRule(
    rule: Omit<import('../types/index.js').AutomationRule, 'id'>
  ): Promise<import('../types/index.js').AutomationRule> {
    const id = `rule-${Date.now()}`;
    return {
      ...rule,
      id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // ============================================================================
  // Private Methods
  // ============================================================================

  private async loadTemplates(): Promise<void> {
    if (!this.config.templatesDir) return;

    try {
      const files = await fs.readdir(this.config.templatesDir);
      for (const file of files) {
        if (file.endsWith('.yml') || file.endsWith('.yaml')) {
          const content = await fs.readFile(join(this.config.templatesDir, file), 'utf-8');
          this.templates.set(file, this.parseYaml(content));
        }
      }
    } catch {
      // Templates directory doesn't exist or is empty
    }
  }

  private async analyzeCodebase(repositoryPath: string): Promise<CodebaseAnalysis> {
    const analysis: CodebaseAnalysis = {
      languages: [],
      frameworks: [],
      packageManagers: [],
      testFrameworks: [],
      buildTools: [],
      hasDocker: false,
      hasTests: false,
      hasLinting: false,
      hasTypeChecking: false,
      securityTools: [],
    };

    try {
      const files = await fs.readdir(repositoryPath);

      // Detect package managers and languages
      if (files.includes('package.json')) {
        analysis.languages.push('javascript', 'typescript');
        analysis.packageManagers.push('npm');

        const packageJson = JSON.parse(await fs.readFile(join(repositoryPath, 'package.json'), 'utf-8'));

        // Detect test frameworks
        const allDeps = {
          ...packageJson.dependencies,
          ...packageJson.devDependencies,
        };

        if (allDeps.jest) analysis.testFrameworks.push('jest');
        if (allDeps.vitest) analysis.testFrameworks.push('vitest');
        if (allDeps.mocha) analysis.testFrameworks.push('mocha');
        if (allDeps.cypress) analysis.testFrameworks.push('cypress');
        if (allDeps['@playwright/test']) analysis.testFrameworks.push('playwright');

        // Detect linting
        if (allDeps.eslint || allDeps['@typescript-eslint/parser']) {
          analysis.hasLinting = true;
        }
        if (allDeps.prettier) {
          analysis.hasLinting = true;
        }

        // Detect type checking
        if (allDeps.typescript || files.includes('tsconfig.json')) {
          analysis.hasTypeChecking = true;
        }

        // Detect frameworks
        if (allDeps.react || allDeps['react-dom']) analysis.frameworks.push('react');
        if (allDeps.vue) analysis.frameworks.push('vue');
        if (allDeps.svelte) analysis.frameworks.push('svelte');
        if (allDeps.next) analysis.frameworks.push('nextjs');
        if (allDeps.nuxt) analysis.frameworks.push('nuxt');
        if (allDeps.express) analysis.frameworks.push('express');
        if (allDeps['@nestjs/core']) analysis.frameworks.push('nestjs');
      }

      if (files.includes('Cargo.toml')) {
        analysis.languages.push('rust');
        analysis.hasTests = true;
      }

      if (files.includes('go.mod')) {
        analysis.languages.push('go');
        analysis.hasTests = true;
      }

      if (files.includes('requirements.txt') || files.includes('pyproject.toml') || files.includes('setup.py')) {
        analysis.languages.push('python');
        analysis.packageManagers.push('pip');
      }

      if (files.includes('Gemfile')) {
        analysis.languages.push('ruby');
        analysis.packageManagers.push('bundler');
      }

      // Detect build tools
      if (files.includes('Dockerfile') || files.includes('docker-compose.yml')) {
        analysis.hasDocker = true;
      }

      if (files.includes('vite.config.ts') || files.includes('vite.config.js')) {
        analysis.buildTools.push('vite');
      }

      if (files.includes('webpack.config.js')) {
        analysis.buildTools.push('webpack');
      }

      if (files.includes('rollup.config.js')) {
        analysis.buildTools.push('rollup');
      }

      if (files.includes('turbo.json')) {
        analysis.buildTools.push('turbo');
      }

      // Check for test files
      const testPatterns = ['test', 'tests', '__tests__', 'spec', '*.test.*', '*.spec.*'];
      for (const pattern of testPatterns) {
        if (files.some(f => f.includes(pattern))) {
          analysis.hasTests = true;
          break;
        }
      }

      // Detect security tools
      if (files.includes('.snyk')) analysis.securityTools.push('snyk');
      if (files.includes('sonar-project.properties')) analysis.securityTools.push('sonarqube');

    } catch (error) {
      throw new WorkflowGenerationError('Failed to analyze codebase', { error });
    }

    return analysis;
  }

  private generateSwarmJobs(
    swarmConfig: SwarmCoordinationConfig,
    analysis: CodebaseAnalysis
  ): Record<string, Job> {
    const jobs: Record<string, Job> = {};

    // Initialize job - swarm orchestration setup
    jobs['initialize'] = {
      name: 'Initialize Swarm Coordination',
      'runs-on': 'ubuntu-latest',
      outputs: {
        'swarm-id': '${{ steps.init.outputs.swarm-id }}',
        'topology': '${{ steps.init.outputs.topology }}',
      },
      steps: [
        {
          name: 'Checkout code',
          uses: 'actions/checkout@v4',
        },
        {
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v4',
          with: {
            'node-version': '${{ env.NODE_VERSION }}',
            cache: 'npm',
          },
        },
        {
          name: 'Install dependencies',
          run: 'npm ci --legacy-peer-deps',
        },
        {
          name: 'Initialize Swarm',
          id: 'init',
          run: [
            'SWARM_ID=$(npx ruv-swarm init \\',
            '  --topology ${{ env.SWARM_TOPOLOGY || \'${{ github.event.inputs.swarm_topology }}\' }} \\',
            '  --max-agents ${{ env.MAX_AGENTS || \'${{ github.event.inputs.max_agents }}\' }} \\',
            '  --output json | jq -r \'.id\')',
            'echo "swarm-id=$SWARM_ID" >> $GITHUB_OUTPUT',
            'echo "topology=${{ env.SWARM_TOPOLOGY }}" >> $GITHUB_OUTPUT',
          ].join('\n'),
        },
        {
          name: 'Store Swarm Context',
          run: 'npx ruv-swarm memory store \\',
        },
      ],
    };

    // Parallel agent jobs
    const agentTypes = ['linter', 'security', 'tester', 'builder'];

    agentTypes.forEach((agentType, index) => {
      const needs: string[] = ['initialize'];

      jobs[agentType] = {
        name: `${agentType.charAt(0).toUpperCase() + agentType.slice(1)} Agent`,
        'runs-on': 'ubuntu-latest',
        needs,
        strategy: {
          failFast: false,
          matrix: {
            include: [{ agent_id: index + 1 }],
          },
        },
        steps: [
          {
            name: 'Checkout code',
            uses: 'actions/checkout@v4',
          },
          {
            name: 'Setup environment',
            uses: 'actions/setup-node@v4',
            with: {
              'node-version': '${{ env.NODE_VERSION }}',
              cache: 'npm',
            },
          },
          {
            name: 'Install dependencies',
            run: 'npm ci --legacy-peer-deps',
          },
          {
            name: `Run ${agentType} agent`,
            run: [
              `npx ruv-swarm agents spawn \\\\,`,
              `  --type ${agentType} \\\\,`,
              `  --task "Execute ${agentType} workflow" \\\\,`,
              `  --swarm-id \${{ needs.initialize.outputs.swarm-id }} \\\\,`,
              `  --priority high`,
            ].join('\n'),
          },
          {
            name: 'Upload agent results',
            if: 'always()',
            uses: 'actions/upload-artifact@v4',
            with: {
              name: `${agentType}-results`,
              path: `.swarm/${agentType}-results/`,
            },
          },
        ],
      };
    });

    // Coordination and reporting job
    jobs.coordinate = {
      name: 'Swarm Coordination',
      'runs-on': 'ubuntu-latest',
      needs: agentTypes,
      if: 'always()',
      steps: [
        {
          name: 'Download all artifacts',
          uses: 'actions/download-artifact@v4',
        },
        {
          name: 'Aggregate results',
          run: [
            'npx ruv-swarm actions aggregate \\\\,',
            '  --swarm-id ${{ needs.initialize.outputs.swarm-id }} \\\\,',
            '  --format markdown > swarm-report.md',
          ].join('\n'),
        },
        {
          name: 'Comment on PR',
          if: "github.event_name == 'pull_request'",
          run: [
            'gh pr comment ${{ github.event.pull_request.number }} \\\\,',
            '  --body-file swarm-report.md || true',
          ].join('\n'),
          env: {
            GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}',
          },
        },
        {
          name: 'Checkpoint swarm state',
          run: [
            'npx ruv-swarm actions checkpoint \\\\,',
            '  --swarm-id ${{ needs.initialize.outputs.swarm-id }} \\\\,',
            '  --persist-memory',
          ].join('\n'),
        },
      ],
    };

    // Deploy job (conditional on main branch)
    jobs.deploy = {
      name: 'Smart Deployment',
      'runs-on': 'ubuntu-latest',
      needs: ['coordinate'],
      if: "github.ref == 'refs/heads/main' && github.event_name == 'push'",
      environment: 'production',
      steps: [
        {
          name: 'Checkout code',
          uses: 'actions/checkout@v4',
        },
        {
          name: 'Download build artifacts',
          uses: 'actions/download-artifact@v4',
          with: {
            name: 'build-output',
            path: './dist',
          },
        },
        {
          name: 'Deploy with swarm verification',
          run: [
            'npx ruv-swarm actions deploy-verify \\\\,',
            '  --environment production \\\\,',
            '  --require-consensus \\\\,',
            '  --auto-rollback-on-failure',
          ].join('\n'),
        },
      ],
    };

    return jobs;
  }

  private selectAgentsForRepo(analysis: CodebaseAnalysis): AgentTask[] {
    const selectedAgents: AgentTask[] = [];

    // Always add coordinator
    selectedAgents.push(SWARM_AGENTS.find(a => a.id === 'coordinator')!);

    if (analysis.hasLinting) {
      selectedAgents.push(SWARM_AGENTS.find(a => a.id === 'linter')!);
    }

    if (analysis.hasTests) {
      selectedAgents.push(SWARM_AGENTS.find(a => a.id === 'tester')!);
    }

    selectedAgents.push(SWARM_AGENTS.find(a => a.id === 'security')!);
    selectedAgents.push(SWARM_AGENTS.find(a => a.id === 'builder')!);

    if (analysis.frameworks.length > 0) {
      selectedAgents.push(SWARM_AGENTS.find(a => a.id === 'reviewer')!);
    }

    return selectedAgents;
  }

  private getInstallCommand(packageManagers: string[]): string {
    if (packageManagers.includes('pnpm')) return 'pnpm install --frozen-lockfile';
    if (packageManagers.includes('yarn')) return 'yarn install --frozen-lockfile';
    return 'npm ci';
  }

  private getLintCommand(analysis: CodebaseAnalysis): string {
    const commands: string[] = [];

    if (analysis.hasTypeChecking) {
      commands.push('npx tsc --noEmit');
    }

    commands.push('npm run lint');

    return commands.join(' && ');
  }

  private getTestCommand(analysis: CodebaseAnalysis): string {
    if (analysis.testFrameworks.includes('jest')) {
      return 'npm run test:ci -- --coverage';
    }
    if (analysis.testFrameworks.includes('vitest')) {
      return 'npm run test:ci -- --coverage';
    }
    return 'npm test';
  }

  private workflowToYaml(workflow: Workflow | SwarmWorkflow): string {
    const lines: string[] = [];
    lines.push(`name: ${workflow.name}`);
    lines.push('');

    // Handle 'on' trigger
    lines.push('on:');
    if (Array.isArray(workflow.on)) {
      workflow.on.forEach(trigger => {
        lines.push(`  ${trigger}:`);
      });
    } else if (typeof workflow.on === 'object') {
      Object.entries(workflow.on).forEach(([key, value]) => {
        if (key === 'workflow_run' && typeof value === 'object') {
          lines.push(`  ${key}:`);
          lines.push(`    workflows:`);
          (value as TriggerConfig).workflows?.forEach((w: string) => {
            lines.push(`      - ${w}`);
          });
          lines.push(`    types:`);
          (value as TriggerConfig).types?.forEach((t: string) => {
            lines.push(`      - ${t}`);
          });
        } else if (typeof value === 'object' && value !== null) {
          lines.push(`  ${key}:`);
          Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
            if (Array.isArray(v)) {
              lines.push(`    ${k}:`);
              v.forEach(item => {
                lines.push(`      - ${item}`);
              });
            }
          });
        } else {
          lines.push(`  ${key}:`);
        }
      });
    }

    // Handle env
    if (workflow.env) {
      lines.push('');
      lines.push('env:');
      Object.entries(workflow.env).forEach(([key, value]) => {
        lines.push(`  ${key}: ${value}`);
      });
    }

    // Handle jobs
    lines.push('');
    lines.push('jobs:');
    Object.entries(workflow.jobs).forEach(([jobId, job]) => {
      lines.push(`  ${jobId}:`);
      if (job.name) {
        lines.push(`    name: ${job.name}`);
      }
      lines.push(`    runs-on: ${typeof job['runs-on'] === 'string' ? job['runs-on'] : 'ubuntu-latest'}`);

      if (job.needs) {
        const needs = Array.isArray(job.needs) ? job.needs : [job.needs];
        lines.push(`    needs: [${needs.join(', ')}]`);
      }

      if (job.if) {
        lines.push(`    if: ${job.if}`);
      }

      if (job.strategy) {
        lines.push('    strategy:');
        if (job.strategy.failFast !== undefined) {
          lines.push(`      fail-fast: ${job.strategy.failFast}`);
        }
        if (typeof job.strategy.matrix === 'object' && job.strategy.matrix.include) {
          lines.push('      matrix:');
          lines.push('        include:');
          job.strategy.matrix.include.forEach((item: Record<string, unknown>) => {
            lines.push('          - ' + Object.entries(item).map(([k, v]) => `${k}: ${v}`).join(', '));
          });
        }
      }

      if (job.environment) {
        lines.push(`    environment: ${job.environment}`);
      }

      if (job.outputs) {
        lines.push('    outputs:');
        Object.entries(job.outputs).forEach(([key, value]) => {
          lines.push(`      ${key}: ${value}`);
        });
      }

      lines.push('    steps:');
      job.steps.forEach(step => {
        this.renderStep(lines, step, '      ');
      });
    });

    return lines.join('\n');
  }

  private renderStep(lines: string[], step: Step, indent: string): void {
    lines.push(`${indent}- name: ${step.name || 'Unnamed step'}`);

    if (step.id) {
      lines.push(`${indent}  id: ${step.id}`);
    }

    if (step.if) {
      lines.push(`${indent}  if: ${step.if}`);
    }

    if (step.uses) {
      lines.push(`${indent}  uses: ${step.uses}`);
    }

    if (step.run) {
      lines.push(`${indent}  run: |`);
      step.run.split('\n').forEach(line => {
        lines.push(`${indent}    ${line}`);
      });
    }

    if (step.with) {
      lines.push(`${indent}  with:`);
      Object.entries(step.with).forEach(([key, value]) => {
        if (typeof value === 'string') {
          lines.push(`${indent}    ${key}: ${value}`);
        } else {
          lines.push(`${indent}    ${key}: ${JSON.stringify(value)}`);
        }
      });
    }

    if (step.env) {
      lines.push(`${indent}  env:`);
      Object.entries(step.env).forEach(([key, value]) => {
        lines.push(`${indent}    ${key}: ${value}`);
      });
    }

    if (step.continueOnError) {
      lines.push(`${indent}  continue-on-error: true`);
    }
  }

  private parseYaml(content: string): Workflow {
    // Simple YAML parser for basic workflow files
    const lines = content.split('\n');
    const workflow: Partial<Workflow> = { jobs: {} };

    let currentJob: string | null = null;
    let currentStep: Partial<Step> | null = null;
    let inSteps = false;
    let indentLevel = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const match = line.match(/^(\s*)/);
      if (match) {
        indentLevel = match[1]?.length ?? 0;
      } else {
        continue;
      }

      if (trimmed.startsWith('name:')) {
        workflow.name = trimmed.substring(5).trim();
      } else if (trimmed === 'on:') {
        // Handle trigger - simplified
        workflow.on = ['push'];
      } else if (trimmed.startsWith('jobs:')) {
        inSteps = false;
      } else if (trimmed.startsWith('steps:')) {
        inSteps = true;
      } else if (indentLevel === 2 && trimmed.endsWith(':') && !trimmed.includes(' ')) {
        // Job definition
        currentJob = trimmed.slice(0, -1);
        workflow.jobs![currentJob] = {
          'runs-on': 'ubuntu-latest',
          steps: [],
        };
        inSteps = false;
      } else if (inSteps && indentLevel === 4 && trimmed.startsWith('- name:')) {
        // New step
        currentStep = {
          name: trimmed.substring(7).trim(),
        };
        if (currentJob) {
          const job = workflow.jobs![currentJob];
          if (job) {
            job.steps.push(currentStep as Step);
          }
        }
      } else if (currentStep && indentLevel === 6) {
        // Step property
        if (trimmed.startsWith('uses:')) {
          currentStep.uses = trimmed.substring(5).trim();
        } else if (trimmed.startsWith('run:')) {
          currentStep.run = trimmed.substring(4).trim();
        } else if (trimmed.startsWith('if:')) {
          currentStep.if = trimmed.substring(3).trim();
        }
      }
    }

    return workflow as Workflow;
  }
}

export default WorkflowGenerator;
