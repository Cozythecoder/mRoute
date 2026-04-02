/**
 * Test Pipeline
 *
 * Manages testing configurations, test execution strategies,
 * and quality gates for CI/CD workflows.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import {
  TestPipelineConfig,
  TestFramework,
  CoverageConfig,
  PerformanceTestConfig,
  SecurityTestConfig,
  Workflow,
  Job,
  Step,
} from '../types/index.js';

export interface TestPipelineOptions extends Partial<TestPipelineConfig> {
  outputDir?: string;
}

interface DetectedConfiguration {
  testFrameworks: TestFramework[];
  hasCoverage: boolean;
  hasE2E: boolean;
  hasPerformanceTests: boolean;
  hasSecurityScans: boolean;
  languages: string[];
}

export class TestPipeline {
  private config: TestPipelineOptions;

  constructor(config: TestPipelineOptions = {}) {
    this.config = {
      parallelization: 'file',
      outputDir: '.github/workflows',
      ...config,
    };
  }

  /**
   * Detect test configuration from codebase
   */
  async detectConfig(repositoryPath: string): Promise<TestPipelineConfig> {
    const detected = await this.analyzeCodebase(repositoryPath);

    return {
      frameworks: detected.testFrameworks,
      parallelization: this.inferParallelization(detected),
      coverage: this.generateCoverageConfig(detected),
      performance: this.generatePerformanceConfig(detected),
      security: this.generateSecurityConfig(detected),
      visual: await this.detectVisualTesting(repositoryPath),
      e2e: await this.detectE2EConfig(repositoryPath, detected),
    };
  }

  /**
   * Generate test workflow job
   */
  generateTestJob(config: TestPipelineConfig, options: {
    os?: string[];
    continueOnError?: boolean;
  } = {}): Job {
    const steps: Step[] = [];

    // Checkout
    steps.push({
      name: 'Checkout code',
      uses: 'actions/checkout@v4',
    });

    // Setup based on detected frameworks
    for (const framework of config.frameworks) {
      steps.push(...this.getFrameworkSetupSteps(framework));
    }

    // Install dependencies
    steps.push({
      name: 'Install dependencies',
      run: this.getInstallCommand(config),
    });

    // Lint step (if available)
    if (this.hasLintCommand(config)) {
      steps.push({
        name: 'Lint',
        run: 'npm run lint || echo "Linting issues found"',
        continueOnError: true,
      });
    }

    // Type check (if TypeScript)
    if (config.frameworks.some(f => ['jest', 'vitest'].includes(f))) {
      steps.push({
        name: 'Type check',
        run: 'npm run typecheck || npx tsc --noEmit || echo "Type issues found"',
        continueOnError: true,
      });
    }

    // Run tests with coverage
    if (config.coverage.enabled) {
      steps.push({
        name: 'Run tests with coverage',
        run: this.getTestCommandWithCoverage(config),
        continueOnError: options.continueOnError ?? true,
      });
    } else {
      steps.push({
        name: 'Run tests',
        run: this.getTestCommand(config),
        continueOnError: options.continueOnError ?? true,
      });
    }

    // Security scans
    if (config.security.enabled) {
      steps.push(...this.getSecuritySteps(config));
    }

    // Performance tests
    if (config.performance.enabled && config.performance.scenarios.length > 0) {
      steps.push(...this.getPerformanceSteps(config));
    }

    // Upload coverage
    if (config.coverage.enabled) {
      steps.push({
        name: 'Upload coverage',
        uses: 'actions/upload-artifact@v4',
        if: 'always()',
        with: {
          name: 'coverage-${{ matrix.os }}',
          path: 'coverage/',
        },
      });
    }

    // Upload test results
    steps.push({
      name: 'Upload test results',
      uses: 'actions/upload-artifact@v4',
      if: 'always()',
      with: {
        name: 'test-results-${{ matrix.os }}',
        path: 'test-results/',
      },
    });

    return {
      name: 'Test Suite',
      'runs-on': '${{ matrix.os }}',
      strategy: {
        matrix: {
          os: options.os || ['ubuntu-latest'],
        },
      },
      steps,
    };
  }

  /**
   * Generate test matrix based on detected frameworks
   */
  generateTestMatrix(config: TestPipelineConfig): { include: { framework: string; command: string }[] } {
    const include: { framework: string; command: string }[] = [];

    for (const framework of config.frameworks) {
      include.push({
        framework,
        command: this.getTestCommandForFramework(framework, config),
      });
    }

    return { include };
  }

  /**
   * Generate coverage report job
   */
  generateCoverageJob(config: TestPipelineConfig): Job {
    return {
      name: 'Coverage Report',
      'runs-on': 'ubuntu-latest',
      needs: ['test'],
      steps: [
        {
          name: 'Download coverage artifacts',
          uses: 'actions/download-artifact@v4',
        },
        {
          name: 'Merge coverage reports',
          run: `npx nyc merge coverage/ .nyc_output/coverage.json || true
npx nyc report --reporter=lcov --reporter=text || true`,
        },
        {
          name: 'Check coverage threshold',
          run: `COVERAGE=\$(npx nyc report --reporter=text-summary | grep 'Lines' | awk '{print \$3}' | tr -d '%')
echo "Coverage: \${COVERAGE}%"
if (( \$(echo "\${COVERAGE} < \${config.coverage.threshold}" | bc -l) )); then
  echo "Coverage below threshold (\${config.coverage.threshold}%)"
  exit \${config.coverage.failOnThreshold ? 1 : 0}
fi`,
        },
        {
          name: 'Upload merged coverage',
          uses: 'actions/upload-artifact@v4',
          with: {
            name: 'merged-coverage',
            path: 'coverage/',
          },
        },
      ],
    };
  }

  /**
   * Generate smart test selection command
   */
  generateSmartTestCommand(changedFiles: string[], config: TestPipelineConfig): string {
    const baseCommand = this.getTestCommand(config);

    if (config.parallelization === 'file' || config.parallelization === 'test') {
      return `${baseCommand} --findRelatedTests ${changedFiles.join(' ')}`;
    }

    return baseCommand;
  }

  /**
   * Analyze codebase for test configuration
   */
  private async analyzeCodebase(repositoryPath: string): Promise<DetectedConfiguration> {
    const files = await fs.readdir(repositoryPath);

    const testFrameworks: TestFramework[] = [];
    let hasCoverage = false;
    let hasE2E = false;
    let hasPerformanceTests = false;
    let hasSecurityScans = false;
    const languages: string[] = [];

    // Check package.json for test frameworks
    try {
      const packagePath = join(repositoryPath, 'package.json');
      const content = await fs.readFile(packagePath, 'utf-8');
      const pkg = JSON.parse(content);
      const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };

      if (deps.jest) testFrameworks.push('jest');
      if (deps.vitest) testFrameworks.push('vitest');
      if (deps.mocha || deps['mocha']) testFrameworks.push('mocha');
      if (deps.cypress) testFrameworks.push('cypress');
      if (deps['@playwright/test']) testFrameworks.push('playwright');

      if (deps['@testing-library/jest-dom'] || deps['@testing-library/react']) {
        hasCoverage = true;
      }

      if (deps.cypress || deps['@playwright/test']) {
        hasE2E = true;
      }

      if (deps['lighthouse'] || deps['k6'] || deps['artillery']) {
        hasPerformanceTests = true;
      }

      languages.push('javascript', 'typescript');
    } catch {
      // No package.json
    }

    // Check for Python
    if (files.includes('requirements.txt') || files.includes('setup.py') || files.includes('pyproject.toml')) {
      languages.push('python');
      testFrameworks.push('pytest');
    }

    // Check for Go
    if (files.includes('go.mod')) {
      languages.push('go');
      testFrameworks.push('go-test');
    }

    // Check for Rust
    if (files.includes('Cargo.toml')) {
      languages.push('rust');
      testFrameworks.push('cargo-test');
    }

    // Check for security scan configs
    if (files.includes('.snyk') || files.includes('.trivyignore') || files.includes('security-scan.yml')) {
      hasSecurityScans = true;
    }

    return {
      testFrameworks: [...new Set(testFrameworks)],
      hasCoverage,
      hasE2E,
      hasPerformanceTests,
      hasSecurityScans,
      languages,
    };
  }

  /**
   * Infer optimal parallelization strategy
   */
  private inferParallelization(detected: DetectedConfiguration): 'none' | 'file' | 'suite' | 'test' {
    if (detected.testFrameworks.includes('jest') || detected.testFrameworks.includes('vitest')) {
      return 'file';
    }
    if (detected.testFrameworks.includes('playwright') || detected.testFrameworks.includes('cypress')) {
      return 'suite';
    }
    return 'none';
  }

  /**
   * Generate coverage configuration
   */
  private generateCoverageConfig(detected: DetectedConfiguration): CoverageConfig {
    return {
      enabled: detected.hasCoverage || detected.testFrameworks.some(f => ['jest', 'vitest'].includes(f)),
      threshold: 80,
      paths: detected.languages.includes('javascript') || detected.languages.includes('typescript')
        ? ['src/', 'lib/', 'packages/*/src/']
        : detected.languages.includes('python')
          ? ['src/', 'app/', '*/']
          : ['.'],
      exclude: ['**/*.test.*', '**/*.spec.*', 'tests/', '__tests__/', 'dist/', 'node_modules/'],
      reporters: ['text', 'html', 'lcov'],
      failOnThreshold: false,
    };
  }

  /**
   * Generate performance test configuration
   */
  private generatePerformanceConfig(detected: DetectedConfiguration): PerformanceTestConfig {
    return {
      enabled: detected.hasPerformanceTests,
      baselineBranch: 'main',
      thresholdPercent: 10,
      scenarios: detected.hasPerformanceTests
        ? [
            {
              name: 'Load Test',
              command: 'npm run test:perf',
              thresholds: {
                loadTime: 2000,
                tti: 3500,
              },
            },
          ]
        : [],
    };
  }

  /**
   * Generate security test configuration
   */
  private generateSecurityConfig(detected: DetectedConfiguration): SecurityTestConfig {
    return {
      enabled: detected.hasSecurityScans || true,
      scanners: detected.hasSecurityScans
        ? ['snyk', 'trivy', 'codeql']
        : ['snyk', 'codeql'],
      failOn: 'high',
      ignoreFiles: ['.snyk', '.trivyignore'],
    };
  }

  /**
   * Detect visual testing configuration
   */
  private async detectVisualTesting(repositoryPath: string) {
    const files = await fs.readdir(repositoryPath);

    if (files.includes('.chromatic') || files.includes('chromatic.config.json')) {
      return {
        enabled: true,
        tool: 'chromatic' as const,
        baselineBranch: 'main',
        threshold: 0,
      };
    }

    if (files.includes('.percy.yml') || files.includes('percy.config.js')) {
      return {
        enabled: true,
        tool: 'percy' as const,
        baselineBranch: 'main',
        threshold: 0,
      };
    }

    return undefined;
  }

  /**
   * Detect E2E testing configuration
   */
  private async detectE2EConfig(repositoryPath: string, detected: DetectedConfiguration) {
    if (!detected.hasE2E) return undefined;

    let tool: 'cypress' | 'playwright' | 'selenium' | 'puppeteer' = 'cypress';

    if (detected.testFrameworks.includes('playwright')) {
      tool = 'playwright';
    }

    return {
      enabled: true,
      tool,
      environments: ['staging', 'production'],
      parallel: 4,
    };
  }

  /**
   * Get framework-specific setup steps
   */
  private getFrameworkSetupSteps(framework: TestFramework): Step[] {
    const steps: Step[] = [];

    switch (framework) {
      case 'jest':
      case 'vitest':
        steps.push({
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v4',
          with: {
            'node-version': '20',
            cache: 'npm',
          },
        });
        break;

      case 'cypress':
        steps.push({
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v4',
          with: {
            'node-version': '20',
            cache: 'npm',
          },
        });
        steps.push({
          name: 'Cypress install',
          uses: 'cypress-io/github-action@v6',
          with: {
            runTests: false,
          },
        });
        break;

      case 'playwright':
        steps.push({
          name: 'Setup Node.js',
          uses: 'actions/setup-node@v4',
          with: {
            'node-version': '20',
            cache: 'npm',
          },
        });
        steps.push({
          name: 'Install Playwright',
          run: 'npx playwright install --with-deps',
        });
        break;

      case 'pytest':
        steps.push({
          name: 'Setup Python',
          uses: 'actions/setup-python@v5',
          with: {
            'python-version': '3.11',
          },
        });
        steps.push({
          name: 'Install dependencies',
          run: 'pip install -r requirements.txt || pip install pytest pytest-cov',
        });
        break;

      case 'go-test':
        steps.push({
          name: 'Setup Go',
          uses: 'actions/setup-go@v5',
          with: {
            'go-version': '1.21',
          },
        });
        break;

      case 'cargo-test':
        steps.push({
          name: 'Setup Rust',
          uses: 'dtolnay/rust-action@stable',
        });
        break;
    }

    return steps;
  }

  /**
   * Get install command based on configuration
   */
  private getInstallCommand(config: TestPipelineConfig): string {
    // Default to npm
    return 'npm ci --legacy-peer-deps';
  }

  /**
   * Check if lint command exists
   */
  private hasLintCommand(config: TestPipelineConfig): boolean {
    return true; // Assume standard setup
  }

  /**
   * Get test command for framework
   */
  private getTestCommandForFramework(framework: TestFramework, config: TestPipelineConfig): string {
    const coverageFlag = config.coverage.enabled ? ' --coverage' : '';

    switch (framework) {
      case 'jest':
        return `npx jest${coverageFlag}`;
      case 'vitest':
        return `npx vitest run${coverageFlag}`;
      case 'mocha':
        return 'npx mocha';
      case 'cypress':
        return 'npx cypress run';
      case 'playwright':
        return 'npx playwright test';
      case 'pytest':
        return 'pytest' + (config.coverage.enabled ? ' --cov=.' : '');
      case 'go-test':
        return 'go test ./...';
      case 'cargo-test':
        return 'cargo test';
      default:
        return 'npm test';
    }
  }

  /**
   * Get test command
   */
  private getTestCommand(config: TestPipelineConfig): string {
    if (config.frameworks.length === 0) {
      return 'npm test';
    }

    // Use first framework as primary
    const framework = config.frameworks[0];
    if (!framework) {
      return 'npm test';
    }
    return this.getTestCommandForFramework(framework, config);
  }

  /**
   * Get test command with coverage
   */
  private getTestCommandWithCoverage(config: TestPipelineConfig): string {
    const baseCommand = this.getTestCommand(config);

    if (config.frameworks.includes('jest')) {
      return baseCommand + ' --coverage --coverageReporters=text-summary --coverageReporters=lcov';
    }

    if (config.frameworks.includes('vitest')) {
      return baseCommand + ' --coverage';
    }

    return baseCommand;
  }

  /**
   * Get security scan steps
   */
  private getSecuritySteps(config: TestPipelineConfig): Step[] {
    const steps: Step[] = [];

    for (const scanner of config.security.scanners) {
      switch (scanner) {
        case 'snyk':
          steps.push({
            name: 'Snyk Security Scan',
            uses: 'snyk/actions/node@master',
            env: {
              SNYK_TOKEN: '${{ secrets.SNYK_TOKEN }}',
            },
            continueOnError: true,
          });
          break;

        case 'trivy':
          steps.push({
            name: 'Trivy Security Scan',
            uses: 'aquasecurity/trivy-action@master',
            with: {
              scanType: 'fs',
              format: 'sarif',
              output: 'trivy-results.sarif',
            },
          });
          break;

        case 'codeql':
          steps.push({
            name: 'Initialize CodeQL',
            uses: 'github/codeql-action/init@v3',
            with: {
              languages: 'javascript',
            },
          });
          steps.push({
            name: 'Autobuild',
            uses: 'github/codeql-action/autobuild@v3',
          });
          steps.push({
            name: 'Analyze',
            uses: 'github/codeql-action/analyze@v3',
          });
          break;
      }
    }

    return steps;
  }

  /**
   * Get performance test steps
   */
  private getPerformanceSteps(config: TestPipelineConfig): Step[] {
    const steps: Step[] = [];

    for (const scenario of config.performance.scenarios) {
      steps.push({
        name: `Performance: ${scenario.name}`,
        run: scenario.command || 'npm run test:perf',
        env: {
          PERF_BASELINE_BRANCH: config.performance.baselineBranch,
          PERF_THRESHOLD: String(config.performance.thresholdPercent),
        },
      });
    }

    return steps;
  }
}
